import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { secretMatches } from "@/lib/secure-compare";

// Public links to an external buyer's request (/shared/<token>; model
// ExternalRequestShare). The link alone shows nothing: the buyer types the
// code, which counts one "open" and gives that browser a signed pass for a
// while, so reloading or coming back that day doesn't use up another open.
// The pass names the code, so changing the code shuts out every pass from
// before; deleting the link, or it expiring, shuts out everyone at once.

export const SHARE_PASS_HOURS = 12;
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function newShareToken(): string {
  return randomBytes(18).toString("base64url");
}

/** Six letters and digits, leaving out the ones easy to misread (0/O, 1/I/L). */
export function newShareCode(): string {
  return Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

/** Codes are typed by people: case and spaces don't matter. */
export function normalizeShareCode(code: string): string {
  return code.replace(/\s+/g, "").toUpperCase();
}

export type ShareState = "open" | "expired" | "used-up";

export function shareState(share: { maxOpens: number | null; opens: number; expiresAt: Date | null }, now = new Date()): ShareState {
  if (share.expiresAt && share.expiresAt <= now) return "expired";
  if (share.maxOpens != null && share.opens >= share.maxOpens) return "used-up";
  return "open";
}

const passCookie = (shareId: string) => `rv_share_${shareId}`;
const secret = () => process.env.AUTH_SECRET ?? "share-pass-dev-secret";
const sign = (body: string) => createHmac("sha256", secret()).update(`share:${body}`).digest("base64url");

export function sharePassValue(share: { id: string; code: string }, expiresAt: number): string {
  return `${expiresAt}.${sign(`${share.id}.${share.code}.${expiresAt}`)}`;
}

/** True when `value` is an unexpired pass for this link with its current code. */
export function sharePassAllows(value: string | undefined, share: { id: string; code: string }, now = Date.now()): boolean {
  if (!value) return false;
  const [expires, signature, ...rest] = value.split(".");
  if (!expires || !signature || rest.length > 0 || !(Number(expires) > now)) return false;
  const expected = Buffer.from(sign(`${share.id}.${share.code}.${expires}`));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Whether this browser already opened the link with the code. */
export async function hasSharePass(share: { id: string; code: string }): Promise<boolean> {
  return sharePassAllows((await cookies()).get(passCookie(share.id))?.value, share);
}

/** Errors are keys under sharedRequest.errors in messages/*.json: the page shows them in the buyer's language. */
export type ShareError = "enterCode" | "wrongCode" | "expired" | "usedUp" | "gone" | "tooManyTries";
export type OpenShareResult = { ok: true } | { ok: false; error: ShareError };

/** Checks a code typed on /shared/<token>; when right, counts an open and gives the pass. */
export async function openShareWithCode(token: string, code: string): Promise<OpenShareResult> {
  const ip = await getClientIp();
  const limit = await checkRateLimit(`share-code:${ip}:${token.slice(0, 40)}`, { limit: 10, windowSeconds: 15 * 60 });
  if (!limit.allowed) return { ok: false, error: "tooManyTries" };

  const share = await prisma.externalRequestShare.findUnique({ where: { token }, select: { id: true, code: true, maxOpens: true, opens: true, expiresAt: true } });
  if (!share) return { ok: false, error: "gone" };
  if (!secretMatches(normalizeShareCode(code), share.code)) return { ok: false, error: "wrongCode" };

  const state = shareState(share);
  if (state === "expired") return { ok: false, error: "expired" };
  if (state === "used-up") return { ok: false, error: "usedUp" };

  // Counted in one statement, so two people typing the code at once can't
  // both take the last open.
  const counted = await prisma.$executeRaw`
    UPDATE "ExternalRequestShare"
    SET "opens" = "opens" + 1, "lastOpenedAt" = NOW()
    WHERE "id" = ${share.id}
      AND ("maxOpens" IS NULL OR "opens" < "maxOpens")
      AND ("expiresAt" IS NULL OR "expiresAt" > NOW())`;
  if (counted === 0) return { ok: false, error: "usedUp" };

  const expiresAt = Date.now() + SHARE_PASS_HOURS * 60 * 60 * 1000;
  (await cookies()).set(passCookie(share.id), sharePassValue(share, expiresAt), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SHARE_PASS_HOURS * 60 * 60,
  });
  return { ok: true };
}
