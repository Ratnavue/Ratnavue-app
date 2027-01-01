// Split out from lib/sales-referrals.ts (which imports Prisma) so
// src/proxy.ts can read these two constants without pulling the Prisma
// client into the edge middleware bundle — same "edge-safe constants in
// their own file" convention as lib/market-shared.ts.

export const SALES_REF_COOKIE = "sales_ref";
export const SALES_REF_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24; // 1 day

/** The same page with a promoter's referral code on it: a visit through
 * this link credits them with the sale (proxy.ts sets the cookie from
 * ?ref= on any storefront page). */
export function withReferral(url: string, token: string): string {
  const u = new URL(url);
  u.searchParams.set("ref", token);
  return u.toString();
}
