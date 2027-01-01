import { createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { sendEmail, SUPPORT_EMAIL } from "@/lib/email";
import { emailCodeEmail } from "@/lib/email-templates";
import { emailTranslator, requestLocale } from "@/lib/email-i18n";

// One-time codes sent by email. Three share one sign-in step:
//  - "verify": a new account proves its address before it can be used,
//  - "login": the second step of sign-in for accounts with two-step
//    sign-in on (User.twoFactorEmail), and
//  - "signin": signing in with only a code, no password ("Email me a
//    sign-in code" on the sign-in page). Not for two-step accounts.
// For "verify" and "login" the password is checked first (lib/auth.ts); a
// right password then stops at a code instead of signing in. A signed,
// short-lived cookie remembers whose code this browser is waiting for, so
// a code can only be used in the browser that asked for it.
//  - "secondary" is apart from sign-in: a signed-in account confirming a
//    second address (User.pendingSecondaryEmail) before emails go to it.

export type PendingPurpose = "verify" | "login" | "signin";
export type CodePurpose = PendingPurpose | "secondary";
export const CODE_MINUTES = 10;
const MAX_ATTEMPTS = 5;
export const PENDING_COOKIE = "rv_pending_signin";
const PENDING_MINUTES = 30;

function secret(): string {
  return process.env.AUTH_SECRET ?? "email-codes-dev-secret";
}

const sign = (value: string) => createHmac("sha256", secret()).update(value).digest("base64url");

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export const hashCode = (userId: string, code: string) => sign(`code:${userId}:${code}`);

/** The pending cookie's value: who, why and until when, signed. Pure. */
export function pendingValue(userId: string, purpose: PendingPurpose, expiresAt: number): string {
  const body = `${userId}.${purpose}.${expiresAt}`;
  return `${body}.${sign(`pending:${body}`)}`;
}

export function parsePendingValue(value: string | undefined, now: number = Date.now()): { userId: string; purpose: PendingPurpose } | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 4) return null;
  const [userId, purpose, expires, signature] = parts;
  if (purpose !== "verify" && purpose !== "login" && purpose !== "signin") return null;
  if (!safeEqual(signature, sign(`pending:${userId}.${purpose}.${expires}`))) return null;
  if (!(Number(expires) > now)) return null;
  return { userId, purpose };
}

export async function readPendingSignin() {
  return parsePendingValue((await cookies()).get(PENDING_COOKIE)?.value);
}

export async function clearPendingSignin() {
  (await cookies()).delete(PENDING_COOKIE);
}

/** Makes a fresh code for this account and purpose (replacing any earlier
 * one) and emails it to `to`: the account's own address, or for
 * "secondary" the address being confirmed. */
export async function sendEmailCode(userId: string, to: string, purpose: CodePurpose): Promise<{ ok: boolean; error?: string }> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const now = new Date();
  await prisma.$transaction([
    prisma.emailCode.updateMany({ where: { userId, purpose, consumedAt: null }, data: { consumedAt: now } }),
    prisma.emailCode.create({
      data: { userId, purpose, codeHash: hashCode(userId, code), expiresAt: new Date(now.getTime() + CODE_MINUTES * 60_000) },
    }),
  ]);
  const result = await sendEmail({ to, ...emailCodeEmail({ code, purpose, minutes: CODE_MINUTES }, await emailTranslator(await requestLocale())), replyTo: SUPPORT_EMAIL });
  if (!result.ok) {
    console.warn(`Code email not sent: ${result.error}`);
    // Lets the flow be tried locally without email set up.
    if (process.env.NODE_ENV !== "production") console.info(`[dev] ${purpose} code for ${to}: ${code}`);
  }
  return result;
}

async function setPendingCookie(userId: string, purpose: PendingPurpose): Promise<void> {
  (await cookies()).set(PENDING_COOKIE, pendingValue(userId, purpose, Date.now() + PENDING_MINUTES * 60_000), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: PENDING_MINUTES * 60,
  });
}

/** Emails a sign-in code to the account's own address and marks this
 * browser as waiting for it. */
export async function startEmailCode(user: { id: string; email: string }, purpose: PendingPurpose): Promise<{ ok: boolean; error?: string }> {
  await setPendingCookie(user.id, purpose);
  return sendEmailCode(user.id, user.email, purpose);
}

/** The id a decoy sign-in waits on: matches no account, so no code ever fits. */
export const DECOY_PREFIX = "none-";

/** For "Email me a sign-in code" with an address that gets no code (no
 * such account, two-step on, or disabled): the browser waits on the code
 * page exactly as if one had been sent, so the page never tells anyone
 * whether an address has an account. */
export async function startDecoySignin(): Promise<void> {
  await setPendingCookie(DECOY_PREFIX + randomUUID().replace(/-/g, ""), "signin");
}

export type CodeCheck = "ok" | "wrong" | "expired" | "locked";

/** Checks a code against the newest one for this account and purpose. A
 * right code is used up; a verify code also marks the address verified. */
export async function checkEmailCode(userId: string, purpose: CodePurpose, code: string, now: Date = new Date()): Promise<CodeCheck> {
  const latest = await prisma.emailCode.findFirst({
    where: { userId, purpose, consumedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!latest || latest.expiresAt <= now) return "expired";
  if (latest.attempts >= MAX_ATTEMPTS) return "locked";
  const cleaned = code.replace(/\D/g, "");
  if (cleaned.length !== 6 || !safeEqual(latest.codeHash, hashCode(userId, cleaned))) {
    await prisma.emailCode.update({ where: { id: latest.id }, data: { attempts: { increment: 1 } } });
    return latest.attempts + 1 >= MAX_ATTEMPTS ? "locked" : "wrong";
  }
  // Conditional, so the same code can't be used twice at once.
  const claimed = await prisma.emailCode.updateMany({ where: { id: latest.id, consumedAt: null }, data: { consumedAt: now } });
  if (claimed.count === 0) return "expired";
  if (purpose === "verify") await prisma.user.update({ where: { id: userId }, data: { emailVerified: now } });
  // A code that reached the inbox proves the address too.
  if (purpose === "signin") await prisma.user.updateMany({ where: { id: userId, emailVerified: null }, data: { emailVerified: now } });
  return "ok";
}
