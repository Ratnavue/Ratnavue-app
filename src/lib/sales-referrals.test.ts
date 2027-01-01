import { describe, it, expect, vi, type Mock } from "vitest";
import { Prisma } from "@prisma/client";
import { prismaMock } from "@/test/prisma-mock";
vi.mock("@/lib/email", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/email")>()), sendEmail: vi.fn().mockResolvedValue({ ok: true }), SUPPORT_EMAIL: "support@ratnavue.com" }));
vi.mock("@/lib/translations", () => ({ getTranslationOverrides: async () => ({}), applyOverrides: (m: unknown) => m }));
import { sendEmail } from "@/lib/email";
import {
  computeSalesReferralCommission,
  settleSalesReferralCommission,
  getActivePromoterIdByToken,
  designatePromoter,
  setPromoterActive,
  getEligibleUnpaidCommissions,
  requestSalesReferralPayout,
  resolveSalesReferralPayout,
  payPromoterNow,
  summarizePromoterCommissions,
} from "@/lib/sales-referrals";

describe("computeSalesReferralCommission", () => {
  it("takes the promoter's rate as a percent of the profit, 50% by default", () => {
    const order = { total: 200, taxAmount: 0, handlingFeeAmount: 0 };
    const items = [{ quantity: 1, lineTotal: 200, gemstone: { costPrice: 100 }, jewelry: null, jewelryVariant: null }];
    expect(computeSalesReferralCommission(order, items).commissionAmount).toBe(50);
    expect(computeSalesReferralCommission(order, items, 30).commissionAmount).toBe(30);
    expect(computeSalesReferralCommission(order, items, 0).commissionAmount).toBe(0);
  });

  it("is 50% of (total - item cost - VAT - handling)", () => {
    // total 150, cost 50 (2 units @ 25 each), tax 18, handling 6.3
    const result = computeSalesReferralCommission(
      { total: 150, taxAmount: 18, handlingFeeAmount: 6.3 },
      [{ quantity: 2, lineTotal: 150, gemstone: { costPrice: 25 }, jewelry: null, jewelryVariant: null }],
    );
    // profit = 150 - 50 - 18 - 6.3 = 75.7
    expect(result.profit).toBeCloseTo(75.7, 5);
    expect(result.commissionAmount).toBeCloseTo(37.85, 5);
  });

  it("treats an item with no recorded cost as $0 cost, never inflating profit by guessing", () => {
    const result = computeSalesReferralCommission(
      { total: 100, taxAmount: 0, handlingFeeAmount: 0 },
      [{ quantity: 1, lineTotal: 100, gemstone: null, jewelry: null, jewelryVariant: null }],
    );
    expect(result.profit).toBe(100);
    expect(result.commissionAmount).toBe(50);
  });

  it("prefers jewelryVariant cost, then gemstone, then jewelry", () => {
    const result = computeSalesReferralCommission(
      { total: 100, taxAmount: 0, handlingFeeAmount: 0 },
      [{ quantity: 1, lineTotal: 100, gemstone: { costPrice: 999 }, jewelry: { costPrice: 999 }, jewelryVariant: { costPrice: 40 } }],
    );
    expect(result.profit).toBe(60);
  });

  it("floors profit at 0 instead of going negative", () => {
    const result = computeSalesReferralCommission(
      { total: 50, taxAmount: 10, handlingFeeAmount: 5 },
      [{ quantity: 1, lineTotal: 50, gemstone: { costPrice: 100 }, jewelry: null, jewelryVariant: null }],
    );
    expect(result.profit).toBe(0);
    expect(result.commissionAmount).toBe(0);
  });

  it("sums cost across multiple items and quantities", () => {
    const result = computeSalesReferralCommission(
      { total: 1000, taxAmount: 0, handlingFeeAmount: 0 },
      [
        { quantity: 3, lineTotal: 300, gemstone: { costPrice: 50 }, jewelry: null, jewelryVariant: null },
        { quantity: 1, lineTotal: 700, gemstone: null, jewelry: { costPrice: 200 }, jewelryVariant: null },
      ],
    );
    // cost = 3*50 + 200 = 350; profit = 1000 - 350 = 650
    expect(result.profit).toBe(650);
    expect(result.commissionAmount).toBe(325);
  });
});

describe("getActivePromoterIdByToken", () => {
  it("returns the promoter id when active", async () => {
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue({ id: "promo-1", active: true } as never);
    expect(await getActivePromoterIdByToken("tok")).toBe("promo-1");
  });

  it("returns null when inactive", async () => {
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue({ id: "promo-1", active: false } as never);
    expect(await getActivePromoterIdByToken("tok")).toBeNull();
  });

  it("returns null when the token doesn't match any promoter", async () => {
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue(null);
    expect(await getActivePromoterIdByToken("bogus")).toBeNull();
  });
});

describe("settleSalesReferralCommission", () => {
  it("does nothing when the order has no attribution", async () => {
    await settleSalesReferralCommission({ id: "o1", referredByPromoterId: null, currency: "USD", total: 100, taxAmount: 0, handlingFeeAmount: 0, paidAt: new Date() });
    expect(prismaMock.salesReferralCommission.create).not.toHaveBeenCalled();
  });

  it("does nothing when the promoter has since been deactivated", async () => {
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue({ active: false } as never);
    await settleSalesReferralCommission({ id: "o1", referredByPromoterId: "promo-1", currency: "USD", total: 100, taxAmount: 0, handlingFeeAmount: 0, paidAt: new Date() });
    expect(prismaMock.salesReferralCommission.create).not.toHaveBeenCalled();
  });

  it("creates a commission row with the computed amount and a 30-day eligibility date", async () => {
    const paidAt = new Date("2026-01-01T00:00:00Z");
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue({ active: true, commissionRate: 50 } as never);
    prismaMock.order.findUnique.mockResolvedValue({
      items: [{ quantity: 1, lineTotal: 100, gemstone: { costPrice: 20 }, jewelry: null, jewelryVariant: null }],
    } as never);
    prismaMock.salesReferralCommission.create.mockResolvedValue({} as never);

    await settleSalesReferralCommission({ id: "o1", referredByPromoterId: "promo-1", currency: "USD", total: 100, taxAmount: 10, handlingFeeAmount: 5, paidAt });

    expect(prismaMock.salesReferralCommission.create).toHaveBeenCalledWith({
      data: {
        promoterId: "promo-1",
        orderId: "o1",
        currency: "USD",
        orderTotal: 100,
        profit: 65, // 100 - 20 - 10 - 5
        rate: 50,
        commissionAmount: 32.5,
        eligibleAt: new Date("2026-01-31T00:00:00Z"),
      },
    });
  });

  it("uses the promoter's own profit share, and records it on the commission", async () => {
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue({ active: true, commissionRate: 30 } as never);
    prismaMock.order.findUnique.mockResolvedValue({
      items: [{ quantity: 1, lineTotal: 100, gemstone: { costPrice: 20 }, jewelry: null, jewelryVariant: null }],
    } as never);
    prismaMock.salesReferralCommission.create.mockResolvedValue({} as never);

    await settleSalesReferralCommission({ id: "o1", referredByPromoterId: "promo-1", currency: "USD", total: 100, taxAmount: 10, handlingFeeAmount: 5, paidAt: new Date() });

    expect(prismaMock.salesReferralCommission.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ profit: 65, rate: 30, commissionAmount: 19.5 }),
    });
  });

  it("skips creating a row when the computed commission is zero", async () => {
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue({ active: true } as never);
    prismaMock.order.findUnique.mockResolvedValue({
      items: [{ quantity: 1, lineTotal: 10, gemstone: { costPrice: 50 }, jewelry: null, jewelryVariant: null }],
    } as never);

    await settleSalesReferralCommission({ id: "o1", referredByPromoterId: "promo-1", currency: "USD", total: 10, taxAmount: 0, handlingFeeAmount: 0, paidAt: new Date() });

    expect(prismaMock.salesReferralCommission.create).not.toHaveBeenCalled();
  });
});

describe("designatePromoter", () => {
  it("creates the promoter row", async () => {
    prismaMock.salesReferralPromoter.create.mockResolvedValue({} as never);
    const result = await designatePromoter("user-1");
    expect(result).toEqual({ ok: true });
    expect(prismaMock.salesReferralPromoter.create).toHaveBeenCalledWith({ data: { userId: "user-1" } });
  });

  it("returns a friendly error instead of throwing on a duplicate", async () => {
    prismaMock.salesReferralPromoter.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", { code: "P2002", clientVersion: "6.19.3" }),
    );
    const result = await designatePromoter("user-1");
    expect(result).toEqual({ ok: false, error: "This user is already a sales referral promoter." });
  });
});

describe("setPromoterActive", () => {
  it("updates the active flag", async () => {
    prismaMock.salesReferralPromoter.update.mockResolvedValue({} as never);
    await setPromoterActive("promo-1", false);
    expect(prismaMock.salesReferralPromoter.update).toHaveBeenCalledWith({ where: { id: "promo-1" }, data: { active: false } });
  });
});

describe("getEligibleUnpaidCommissions", () => {
  it("groups by currency", async () => {
    (prismaMock.salesReferralCommission.groupBy as unknown as Mock).mockResolvedValue([
      { currency: "USD", _sum: { commissionAmount: 150 }, _count: { _all: 3 } },
      { currency: "LKR", _sum: { commissionAmount: 5000 }, _count: { _all: 1 } },
    ] as never);
    const result = await getEligibleUnpaidCommissions("promo-1");
    expect(result).toEqual([
      { currency: "USD", amount: 150, count: 3 },
      { currency: "LKR", amount: 5000, count: 1 },
    ]);
  });
});

describe("requestSalesReferralPayout", () => {
  it("rejects when nothing is eligible", async () => {
    prismaMock.salesReferralCommission.findMany.mockResolvedValue([]);
    const result = await requestSalesReferralPayout("promo-1", "USD");
    expect(result).toEqual({ ok: false, error: "Nothing is eligible for payout yet." });
    expect(prismaMock.salesReferralPayoutRequest.create).not.toHaveBeenCalled();
  });

  it("bundles eligible commissions into one payout request and links them", async () => {
    prismaMock.salesReferralCommission.findMany.mockResolvedValue([
      { id: "c1", commissionAmount: 20 },
      { id: "c2", commissionAmount: 30 },
    ] as never);
    prismaMock.salesReferralPayoutRequest.create.mockResolvedValue({ id: "payout-1" } as never);
    prismaMock.salesReferralCommission.updateMany.mockResolvedValue({ count: 2 } as never);

    const result = await requestSalesReferralPayout("promo-1", "USD");

    expect(result).toEqual({ ok: true });
    expect(prismaMock.salesReferralPayoutRequest.create).toHaveBeenCalledWith({ data: { promoterId: "promo-1", currency: "USD", amount: 50 } });
    expect(prismaMock.salesReferralCommission.updateMany).toHaveBeenCalledWith({ where: { id: { in: ["c1", "c2"] } }, data: { payoutRequestId: "payout-1" } });
  });
});

describe("resolveSalesReferralPayout", () => {
  const paidPayout = { amount: 50, currency: "USD", paymentReference: "TXN-1", promoter: { user: { email: "ishan@example.com", secondaryEmail: null, locale: "de" } } };

  it("marks a waiting request PAID, leaves its commissions linked and emails the promoter", async () => {
    prismaMock.salesReferralPayoutRequest.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.salesReferralPayoutRequest.findUniqueOrThrow.mockResolvedValue(paidPayout as never);
    vi.mocked(sendEmail).mockClear();

    expect(await resolveSalesReferralPayout("payout-1", "PAID", { paymentReference: "TXN-1" })).toEqual({ ok: true });
    expect(prismaMock.salesReferralPayoutRequest.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "payout-1", status: "REQUESTED" }, data: expect.objectContaining({ status: "PAID", paymentReference: "TXN-1" }) }),
    );
    expect(prismaMock.salesReferralCommission.updateMany).not.toHaveBeenCalled();
    const mail = vi.mocked(sendEmail).mock.calls[0][0];
    expect(mail.to).toEqual(["ishan@example.com"]);
    expect(mail.subject).toContain("USD 50.00");
    expect(mail.text).toContain("TXN-1");
    expect(mail.subject).toContain("Auszahlung");
  });

  it("marks DENIED and unlinks its commissions so they're eligible again, with no email", async () => {
    prismaMock.salesReferralPayoutRequest.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.salesReferralCommission.updateMany.mockResolvedValue({ count: 2 } as never);
    vi.mocked(sendEmail).mockClear();
    await resolveSalesReferralPayout("payout-1", "DENIED", { adminNotes: "Fraud suspected" });
    expect(prismaMock.salesReferralCommission.updateMany).toHaveBeenCalledWith({ where: { payoutRequestId: "payout-1" }, data: { payoutRequestId: null } });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("leaves a request that was already dealt with alone", async () => {
    prismaMock.salesReferralPayoutRequest.updateMany.mockResolvedValue({ count: 0 });
    expect(await resolveSalesReferralPayout("payout-1", "DENIED")).toEqual({ ok: false, error: "notWaiting" });
    expect(prismaMock.salesReferralCommission.updateMany).not.toHaveBeenCalled();
  });
});

describe("payPromoterNow", () => {
  it("pays everything eligible in one currency as a paid payout and emails the promoter", async () => {
    prismaMock.salesReferralCommission.findMany.mockResolvedValue([{ id: "c1", commissionAmount: 20 }, { id: "c2", commissionAmount: 30 }] as never);
    prismaMock.salesReferralPayoutRequest.create.mockResolvedValue({ id: "payout-9" } as never);
    prismaMock.salesReferralCommission.updateMany.mockResolvedValue({ count: 2 } as never);
    prismaMock.salesReferralPayoutRequest.findUniqueOrThrow.mockResolvedValue({ amount: 50, currency: "LKR", paymentReference: null, promoter: { user: { email: "ishan@example.com", secondaryEmail: null, locale: "en" } } } as never);
    vi.mocked(sendEmail).mockClear();

    expect(await payPromoterNow("promo-1", "LKR", { paymentReference: "BOC-77" })).toEqual({ ok: true, payoutId: "payout-9" });
    expect(prismaMock.salesReferralPayoutRequest.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ promoterId: "promo-1", currency: "LKR", amount: 50, status: "PAID", paymentReference: "BOC-77" }),
    });
    expect(prismaMock.salesReferralCommission.updateMany).toHaveBeenCalledWith({ where: { id: { in: ["c1", "c2"] }, payoutRequestId: null }, data: { payoutRequestId: "payout-9" } });
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it("says so when nothing is ready, or a commission was claimed meanwhile", async () => {
    prismaMock.salesReferralCommission.findMany.mockResolvedValue([]);
    expect(await payPromoterNow("promo-1", "LKR")).toEqual({ ok: false, error: "nothingEligible" });
    prismaMock.salesReferralCommission.findMany.mockResolvedValue([{ id: "c1", commissionAmount: 20 }] as never);
    prismaMock.salesReferralPayoutRequest.create.mockResolvedValue({ id: "payout-9" } as never);
    prismaMock.salesReferralCommission.updateMany.mockResolvedValue({ count: 0 } as never);
    expect(await payPromoterNow("promo-1", "LKR")).toEqual({ ok: false, error: "nothingEligible" });
  });
});

describe("summarizePromoterCommissions", () => {
  const now = new Date("2026-12-27T12:00:00Z");
  const past = new Date("2026-12-01T00:00:00Z");
  const future = new Date("2027-01-15T00:00:00Z");
  const row = (amount: number, opts: { currency?: string; eligibleAt?: Date; payout?: "REQUESTED" | "PAID" } = {}) => ({
    currency: opts.currency ?? "USD",
    commissionAmount: amount,
    eligibleAt: opts.eligibleAt ?? past,
    payoutRequestId: opts.payout ? "pr1" : null,
    payoutRequest: opts.payout ? { status: opts.payout } : null,
  });

  it("counts commissions whose payout request is PAID as paid out", () => {
    const [usd] = summarizePromoterCommissions([row(10, { payout: "PAID" }), row(5.5, { payout: "PAID" })], now);
    expect(usd.paid).toBeCloseTo(15.5);
    expect(usd.earned).toBeCloseTo(15.5);
    expect(usd.eligible).toBe(0);
    expect(usd.pending).toBe(0);
  });

  it("counts an open payout request as requested, not paid", () => {
    const [usd] = summarizePromoterCommissions([row(10, { payout: "REQUESTED" }), row(3, { payout: "PAID" })], now);
    expect(usd).toEqual({ currency: "USD", earned: 13, eligible: 0, pending: 0, requested: 10, paid: 3 });
  });

  it("splits unrequested commissions into eligible and pending", () => {
    const [usd] = summarizePromoterCommissions([row(4), row(6, { eligibleAt: future })], now);
    expect(usd).toEqual({ currency: "USD", earned: 10, eligible: 4, pending: 6, requested: 0, paid: 0 });
  });

  it("keeps a separate total per currency", () => {
    const totals = summarizePromoterCommissions([row(10, { payout: "PAID" }), row(2000, { currency: "LKR", payout: "PAID" }), row(5)], now);
    expect(totals).toEqual([
      { currency: "USD", earned: 15, eligible: 5, pending: 0, requested: 0, paid: 10 },
      { currency: "LKR", earned: 2000, eligible: 0, pending: 0, requested: 0, paid: 2000 },
    ]);
  });
});
