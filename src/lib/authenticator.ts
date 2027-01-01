import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

// Sign-in with an authenticator app (Google Authenticator, Microsoft
// Authenticator, 1Password and the like): the standard time-based codes of
// RFC 6238 (SHA-1, 6 digits, 30 seconds), as every such app makes them.
//
// Turned on from the account's security page (actions/authenticator.ts):
// the app scans a secret, a code from it confirms the setup, and 10 one-time
// backup codes are shown once. From then on a right password stops at a code
// step (/account/authenticator-code) instead of signing in; the app's code
// or a backup code finishes it (the "authenticator" provider in lib/auth.ts).
// A signed, short-lived cookie remembers whose code this browser is waiting
// for, as for emailed codes (lib/email-codes.ts).
//
// The secret is stored encrypted (AES-256-GCM, a key derived from
// AUTH_SECRET), so a copy of the database alone can't make codes. Changing
// AUTH_SECRET makes stored secrets unreadable: those accounts would then
// sign in with a backup code, or an admin turns the authenticator off.

const STEP_SECONDS = 30;
const DIGITS = 6;
/** Codes one step either side still count, for a phone clock a little off. */
const DRIFT_STEPS = 1;
export const ISSUER = "Ratnavue";
export const BACKUP_CODE_COUNT = 10;

function authSecret(): string {
  return process.env.AUTH_SECRET ?? "authenticator-dev-secret";
}

// ---------- Base32 (RFC 4648), the form authenticator apps take secrets in ----------

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(text: string): Buffer {
  const clean = text.replace(/[\s=-]/g, "").toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const index = BASE32.indexOf(char);
    if (index < 0) throw new Error("Not base32");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

// ---------- The codes (RFC 6238 / 4226) ----------

/** A new secret: 20 random bytes, in base32. */
export function newSecret(): string {
  return base32Encode(randomBytes(20));
}

export const timeStep = (at: number = Date.now()) => Math.floor(at / 1000 / STEP_SECONDS);

/** The code for one time step. */
export function codeAt(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 15;
  const binary = (hmac.readUInt32BE(offset) & 0x7fffffff) % 10 ** DIGITS;
  return String(binary).padStart(DIGITS, "0");
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** The time step a code belongs to, if it's right now (give or take a step) and newer than `after`. */
export function matchCode(secret: string, code: string, at: number = Date.now(), after: number | null = null): number | null {
  const clean = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(clean)) return null;
  const now = timeStep(at);
  for (let step = now - DRIFT_STEPS; step <= now + DRIFT_STEPS; step++) {
    if (after != null && step <= after) continue;
    if (safeEqual(codeAt(secret, step), clean)) return step;
  }
  return null;
}

/** What the QR code holds: the account, the issuer and the secret. */
export function otpauthUrl(secret: string, account: string): string {
  const label = encodeURIComponent(`${ISSUER}:${account}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(ISSUER)}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`;
}

/** "ABCD EFGH …", easier to type by hand. */
export const groupSecret = (secret: string) => secret.replace(/(.{4})/g, "$1 ").trim();

// ---------- The secret at rest ----------

const key = () => createHash("sha256").update(`totp-secret:${authSecret()}`).digest();

export function encryptSecret(secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
}

export function decryptSecret(stored: string): string | null {
  try {
    const [iv, tag, data] = stored.split(".").map((p) => Buffer.from(p, "base64url"));
    const decipher = createDecipheriv("aes-256-gcm", key(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

// ---------- Backup codes ----------

// No 0/o, 1/l/i: nothing to misread off paper.
const BACKUP_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

/** "abcd-efgh": 8 characters from 31, about 40 bits each. */
export function newBackupCodes(count = BACKUP_CODE_COUNT): string[] {
  return Array.from({ length: count }, () => {
    const chars = Array.from({ length: 8 }, () => BACKUP_ALPHABET[randomInt(BACKUP_ALPHABET.length)]).join("");
    return `${chars.slice(0, 4)}-${chars.slice(4)}`;
  });
}

const normalizeBackup = (code: string) => code.toLowerCase().replace(/[^a-z0-9]/g, "");

export function hashBackupCode(userId: string, code: string): string {
  return createHmac("sha256", authSecret()).update(`backup:${userId}:${normalizeBackup(code)}`).digest("base64url");
}

export const looksLikeBackupCode = (code: string) => normalizeBackup(code).length === 8;

// ---------- Checking a code for an account ----------

export type AuthenticatorCheck = "ok" | "backup" | "wrong" | "off";

/**
 * Checks the app's code, or a backup code, for an account with the
 * authenticator on, and uses it up: an app code by moving totpLastStep past
 * it, a backup code by taking it off the list. Both are conditional writes,
 * so the same code sent twice at once works only once. "backup" is a right
 * backup code (the caller can say how many are left).
 */
export async function consumeAuthenticatorCode(userId: string, code: string, at: number = Date.now()): Promise<AuthenticatorCheck> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { totpSecret: true, totpEnabledAt: true, totpLastStep: true, totpBackupCodes: true },
  });
  if (!user?.totpEnabledAt || !user.totpSecret) return "off";

  if (looksLikeBackupCode(code)) {
    const hash = hashBackupCode(userId, code);
    if (!user.totpBackupCodes.includes(hash)) return "wrong";
    // array_remove in the database, so two different backup codes used at
    // once can't each write back a list that still holds the other.
    const claimed = await prisma.$executeRaw`
      UPDATE "User" SET "totpBackupCodes" = array_remove("totpBackupCodes", ${hash})
      WHERE id = ${userId} AND ${hash} = ANY("totpBackupCodes")`;
    return claimed === 1 ? "backup" : "wrong";
  }

  const secret = decryptSecret(user.totpSecret);
  if (!secret) return "wrong";
  const step = matchCode(secret, code, at, user.totpLastStep);
  if (step == null) return "wrong";
  const claimed = await prisma.user.updateMany({
    where: { id: userId, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] },
    data: { totpLastStep: step },
  });
  return claimed.count === 1 ? "ok" : "wrong";
}

// ---------- The sign-in step's cookie ----------

export const TOTP_PENDING_COOKIE = "rv_pending_totp";
const PENDING_MINUTES = 10;

const sign = (value: string) => createHmac("sha256", authSecret()).update(`totp-pending:${value}`).digest("base64url");

/** Who this browser is entering a code for, until when, signed. Pure. */
export function totpPendingValue(userId: string, expiresAt: number): string {
  return `${userId}.${expiresAt}.${sign(`${userId}.${expiresAt}`)}`;
}

export function parseTotpPending(value: string | undefined, now: number = Date.now()): { userId: string } | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [userId, expires, signature] = parts;
  if (!safeEqual(signature, sign(`${userId}.${expires}`))) return null;
  if (!(Number(expires) > now)) return null;
  return { userId };
}

export async function startTotpSignin(userId: string): Promise<void> {
  (await cookies()).set(TOTP_PENDING_COOKIE, totpPendingValue(userId, Date.now() + PENDING_MINUTES * 60_000), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: PENDING_MINUTES * 60,
  });
}

export async function readTotpPending() {
  return parseTotpPending((await cookies()).get(TOTP_PENDING_COOKIE)?.value);
}

export async function clearTotpPending() {
  (await cookies()).delete(TOTP_PENDING_COOKIE);
}
