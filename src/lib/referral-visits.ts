import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { visitDay } from "@/lib/visits-shared";

// Visits to a promoter's ?ref= link (SalesReferralVisitDay), counted by
// /api/referral-visit from a browser beacon (components/analytics/
// ReferralVisitBeacon.tsx). Only a per-day count is stored. To count each
// visitor once a day without keeping anything about them, a salted hash of
// their IP and browser claims a 24-hour RateLimitBucket key; a second visit
// that day finds the key already used.

const TOKEN = /^[a-z0-9]{10,40}$/i;

export function isReferralToken(value: unknown): value is string {
  return typeof value === "string" && TOKEN.test(value);
}

function visitorHash(ip: string, userAgent: string): string {
  return createHash("sha256").update(`${process.env.AUTH_SECRET ?? ""}|${ip}|${userAgent}`).digest("hex").slice(0, 32);
}

export type ReferralVisitResult = "counted" | "unknown" | "own" | "repeat" | "limited";

export async function recordReferralVisit(
  token: string,
  visitor: { ip: string; userAgent: string; userId?: string | null },
  now = new Date(),
): Promise<ReferralVisitResult> {
  const promoter = await prisma.salesReferralPromoter.findUnique({ where: { token }, select: { id: true, userId: true, active: true } });
  if (!promoter || !promoter.active) return "unknown";
  if (visitor.userId && visitor.userId === promoter.userId) return "own";

  const hash = visitorHash(visitor.ip, visitor.userAgent);
  // A script cycling its browser string still comes from one address.
  const perAddress = await checkRateLimit(`refvisit-ip:${visitorHash(visitor.ip, "")}`, { limit: 30, windowSeconds: 3600 });
  if (!perAddress.allowed) return "limited";
  const once = await checkRateLimit(`refvisit:${promoter.id}:${hash}`, { limit: 1, windowSeconds: 24 * 3600 });
  if (!once.allowed) return "repeat";

  const day = visitDay(now);
  await prisma.salesReferralVisitDay.upsert({
    where: { promoterId_day: { promoterId: promoter.id, day } },
    create: { promoterId: promoter.id, day, visits: 1 },
    update: { visits: { increment: 1 } },
  });
  return "counted";
}
