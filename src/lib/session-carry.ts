import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

// Changing the password raises the account's sessionVersion, which signs
// out every session from before (lib/auth.ts). The browser that made the
// change gets this short-lived, server-signed pass so it moves onto the new
// version and stays signed in. A session stolen onto another device never
// receives it, so it is signed out. The pass is an httpOnly cookie set by
// the server action itself: nothing a client sends can produce one.

export const CARRY_COOKIE = "rv_session_carry";
const CARRY_SECONDS = 120;

function secret(): string {
  return process.env.AUTH_SECRET ?? "session-carry-dev-secret";
}

const sign = (body: string) => createHmac("sha256", secret()).update(`carry:${body}`).digest("base64url");

export function carryValue(userId: string, version: number, expiresAt: number): string {
  const body = `${userId}.${version}.${expiresAt}`;
  return `${body}.${sign(body)}`;
}

/** True when `value` is a valid, unexpired pass for this account and version. */
export function carryAllows(value: string | undefined, userId: string, version: number, now: number = Date.now()): boolean {
  if (!value) return false;
  const parts = value.split(".");
  if (parts.length !== 4) return false;
  const [id, v, expires, signature] = parts;
  const expected = Buffer.from(sign(`${id}.${v}.${expires}`));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return false;
  return id === userId && Number(v) === version && Number(expires) > now;
}

/** Gives this browser the pass for the account's new session version. */
export async function grantSessionCarry(userId: string, version: number): Promise<void> {
  (await cookies()).set(CARRY_COOKIE, carryValue(userId, version, Date.now() + CARRY_SECONDS * 1000), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: CARRY_SECONDS,
  });
}

/** This browser's pass, if it has one. Null outside a request. */
export async function readSessionCarry(): Promise<string | undefined> {
  try {
    return (await cookies()).get(CARRY_COOKIE)?.value;
  } catch {
    return undefined;
  }
}
