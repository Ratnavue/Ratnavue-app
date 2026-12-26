import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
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
/** Wrong codes in a row, from anyone anywhere, before the link locks. */
export const SHARE_LOCK_AFTER = 20;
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

export type ShareState = "open" | "paused" | "locked" | "expired" | "used-up";

/**
 * Where a link stands. Paused: no one gets in. Locked: too many wrong
 * codes, so no new code is taken, but a pass from before still works.
 */
export function shareState(
  share: { maxOpens: number | null; opens: number; expiresAt: Date | null; pausedAt?: Date | null; lockedAt?: Date | null },
  now = new Date(),
): ShareState {
  if (share.pausedAt) return "paused";
  if (share.expiresAt && share.expiresAt <= now) return "expired";
  if (share.lockedAt) return "locked";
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

/** Whether this browser already opened the link with the code (a paused link lets no one in). */
export async function hasSharePass(share: { id: string; code: string; pausedAt?: Date | null }): Promise<boolean> {
  if (share.pausedAt) return false;
  return sharePassAllows((await cookies()).get(passCookie(share.id))?.value, share);
}

/** Errors are keys under sharedRequest.errors in messages/*.json: the page shows them in the buyer's language. */
export type ShareError = "enterCode" | "wrongCode" | "expired" | "usedUp" | "gone" | "tooManyTries" | "paused" | "locked";

/** An IP with its last part blanked: enough to tell places apart, not to point at one home. */
export function maskIp(ip: string): string | null {
  if (!ip || ip === "unknown") return null;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(ip)) return ip.replace(/\.\d+$/, ".x");
  if (ip.includes(":")) return `${ip.split(":").slice(0, 3).join(":")}::`;
  return null;
}

/** "iPhone · Safari", "Windows · Chrome"... from a user agent; null when it can't tell. */
export function deviceFrom(userAgent: string | null): string | null {
  if (!userAgent) return null;
  const os = /iPhone/.test(userAgent) ? "iPhone" : /iPad/.test(userAgent) ? "iPad" : /Android/.test(userAgent) ? "Android" : /Windows/.test(userAgent) ? "Windows" : /Mac OS X|Macintosh/.test(userAgent) ? "Mac" : /Linux/.test(userAgent) ? "Linux" : null;
  const browser = /Edg\//.test(userAgent) ? "Edge" : /OPR\/|Opera/.test(userAgent) ? "Opera" : /Firefox\//.test(userAgent) ? "Firefox" : /Chrome\/|CriOS\//.test(userAgent) ? "Chrome" : /Safari\//.test(userAgent) ? "Safari" : null;
  const parts = [os, browser].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

/** Notes one code typed on a link. Never fails the visit itself. */
async function logVisit(shareId: string, ok: boolean, ip: string) {
  try {
    const h = await headers();
    const decode = (v: string | null) => {
      if (!v) return null;
      try {
        return decodeURIComponent(v).slice(0, 80);
      } catch {
        return v.slice(0, 80);
      }
    };
    await prisma.externalShareVisit.create({
      data: { shareId, ok, ip: maskIp(ip), country: decode(h.get("x-vercel-ip-country")), city: decode(h.get("x-vercel-ip-city")), device: deviceFrom(h.get("user-agent")) },
    });
  } catch (error) {
    console.error("Could not log a share link visit:", error);
  }
}
export type OpenShareResult = { ok: true } | { ok: false; error: ShareError };

/** Checks a code typed on /shared/<token>; when right, counts an open and gives the pass. */
export async function openShareWithCode(token: string, code: string): Promise<OpenShareResult> {
  const ip = await getClientIp();
  const limit = await checkRateLimit(`share-code:${ip}:${token.slice(0, 40)}`, { limit: 10, windowSeconds: 15 * 60 });
  if (!limit.allowed) return { ok: false, error: "tooManyTries" };

  const share = await prisma.externalRequestShare.findUnique({ where: { token }, select: { id: true, code: true, maxOpens: true, opens: true, expiresAt: true, pausedAt: true, lockedAt: true } });
  if (!share) return { ok: false, error: "gone" };
  // Paused or locked: no code is even checked, so guessing gets nowhere.
  if (share.pausedAt) return { ok: false, error: "paused" };
  if (share.lockedAt) return { ok: false, error: "locked" };

  if (!secretMatches(normalizeShareCode(code), share.code)) {
    // Counted in the database, so tries from many places add up; the one
    // that reaches the limit locks the link.
    const [row] = await prisma.$queryRaw<{ failedTries: number }[]>`
      UPDATE "ExternalRequestShare"
      SET "failedTries" = "failedTries" + 1,
          "lockedAt" = CASE WHEN "failedTries" + 1 >= ${SHARE_LOCK_AFTER} THEN NOW() ELSE "lockedAt" END
      WHERE "id" = ${share.id}
      RETURNING "failedTries"`;
    await logVisit(share.id, false, ip);
    return { ok: false, error: row && row.failedTries >= SHARE_LOCK_AFTER ? "locked" : "wrongCode" };
  }

  const state = shareState(share);
  if (state === "expired") return { ok: false, error: "expired" };
  if (state === "used-up") return { ok: false, error: "usedUp" };

  // Counted in one statement, so two people typing the code at once can't
  // both take the last open.
  const counted = await prisma.$executeRaw`
    UPDATE "ExternalRequestShare"
    SET "opens" = "opens" + 1, "lastOpenedAt" = NOW(), "failedTries" = 0
    WHERE "id" = ${share.id}
      AND ("maxOpens" IS NULL OR "opens" < "maxOpens")
      AND ("expiresAt" IS NULL OR "expiresAt" > NOW())`;
  if (counted === 0) return { ok: false, error: "usedUp" };
  await logVisit(share.id, true, ip);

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

// ---- The buyer acting on the page (actions/external-share.ts) -------------

export const COMMENT_MAX = 2000;

const SHARE_FIELDS = { id: true, token: true, code: true, requestId: true, maxOpens: true, opens: true, expiresAt: true, pausedAt: true, lockedAt: true, showSubmissions: true, showRejected: true } as const;

/** The link, when this browser may act on it: a pass, and not paused or expired. */
export async function openedShare(token: string) {
  if (typeof token !== "string" || token.length > 64) return null;
  const share = await prisma.externalRequestShare.findUnique({ where: { token }, select: SHARE_FIELDS });
  if (!share) return null;
  const state = shareState(share);
  if (state === "paused" || state === "expired") return null;
  return (await hasSharePass(share)) ? share : null;
}

/** An offer the link shows, or null. */
export async function shownSubmission(share: { requestId: string; showSubmissions: boolean; showRejected: boolean }, submissionId: string) {
  if (!share.showSubmissions || typeof submissionId !== "string" || submissionId.length > 64) return null;
  const submission = await prisma.externalSubmission.findUnique({ where: { id: submissionId }, select: { id: true, requestId: true, status: true, description: true } });
  if (!submission || submission.requestId !== share.requestId) return null;
  if (!share.showRejected && submission.status === "REJECTED") return null;
  return submission;
}
