import { createHash, timingSafeEqual } from "node:crypto";

/** Compares a secret someone sent against the real one in constant time,
 * so response timing can't reveal how much of a guess was right. Both are
 * hashed first, which also makes their lengths equal. */
export function secretMatches(given: string | null | undefined, secret: string | undefined): boolean {
  if (!secret || typeof given !== "string") return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(secret).digest();
  return timingSafeEqual(a, b);
}
