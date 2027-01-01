import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/test/prisma-mock";

const checkRateLimit = vi.fn();
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: (...args: unknown[]) => checkRateLimit(...args) }));

import { isReferralToken, recordReferralVisit } from "./referral-visits";

const visitor = { ip: "203.0.113.7", userAgent: "Mozilla/5.0" };
const now = new Date("2027-01-31T19:00:00Z"); // 1 Feb 00:30 in Colombo

beforeEach(() => {
  checkRateLimit.mockReset().mockResolvedValue({ allowed: true, remaining: 0 });
  prismaMock.salesReferralPromoter.findUnique.mockResolvedValue({ id: "p1", userId: "u-promoter", active: true } as never);
});

describe("recordReferralVisit", () => {
  it("adds one to the promoter's count for the Sri Lanka day", async () => {
    expect(await recordReferralVisit("cmtoken0000000000000000001", visitor, now)).toBe("counted");
    expect(prismaMock.salesReferralVisitDay.upsert).toHaveBeenCalledWith({
      where: { promoterId_day: { promoterId: "p1", day: new Date("2027-02-01T00:00:00Z") } },
      create: { promoterId: "p1", day: new Date("2027-02-01T00:00:00Z"), visits: 1 },
      update: { visits: { increment: 1 } },
    });
  });

  it("keys the once-a-day check on a hash, never the raw address", async () => {
    await recordReferralVisit("cmtoken0000000000000000001", visitor, now);
    const keys = checkRateLimit.mock.calls.map((c) => c[0] as string);
    expect(keys).toHaveLength(2);
    for (const key of keys) expect(key).not.toContain(visitor.ip);
    expect(checkRateLimit).toHaveBeenCalledWith(expect.stringMatching(/^refvisit:p1:[0-9a-f]{32}$/), { limit: 1, windowSeconds: 86400 });
  });

  it("doesn't count the same visitor twice in a day", async () => {
    checkRateLimit.mockResolvedValueOnce({ allowed: true, remaining: 29 }).mockResolvedValueOnce({ allowed: false, remaining: 0 });
    expect(await recordReferralVisit("cmtoken0000000000000000001", visitor, now)).toBe("repeat");
    expect(prismaMock.salesReferralVisitDay.upsert).not.toHaveBeenCalled();
  });

  it("stops one address sending many visits", async () => {
    checkRateLimit.mockResolvedValueOnce({ allowed: false, remaining: 0 });
    expect(await recordReferralVisit("cmtoken0000000000000000001", visitor, now)).toBe("limited");
    expect(prismaMock.salesReferralVisitDay.upsert).not.toHaveBeenCalled();
  });

  it("ignores the promoter's own clicks, unknown tokens and stopped promoters", async () => {
    expect(await recordReferralVisit("cmtoken0000000000000000001", { ...visitor, userId: "u-promoter" }, now)).toBe("own");
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValueOnce(null);
    expect(await recordReferralVisit("cmtoken0000000000000000001", visitor, now)).toBe("unknown");
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValueOnce({ id: "p1", userId: "u-promoter", active: false } as never);
    expect(await recordReferralVisit("cmtoken0000000000000000001", visitor, now)).toBe("unknown");
    expect(checkRateLimit).not.toHaveBeenCalled();
    expect(prismaMock.salesReferralVisitDay.upsert).not.toHaveBeenCalled();
  });
});

describe("isReferralToken", () => {
  it("takes a promoter token and nothing else", () => {
    expect(isReferralToken("cmyd3hju20002jz07k484xzoa")).toBe(true);
    expect(isReferralToken("x")).toBe(false);
    expect(isReferralToken("abc'; drop table")).toBe(false);
    expect(isReferralToken(42)).toBe(false);
  });
});
