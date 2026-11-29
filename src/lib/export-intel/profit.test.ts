import { describe, expect, it } from "vitest";
import { computeExportProfit, ngjaExportFeeLkr, type ProfitInputs } from "./profit";

const zero = { amount: 0, currency: "USD" as const };

// A 2 ct sapphire bought for Rs 300,000, sold to a US buyer for $2,000 by courier.
const base: ProfitInputs = {
  purchase: { amount: 300000, currency: "LKR" },
  cutting: { amount: 15000, currency: "LKR" },
  certificate: { amount: 60, currency: "USD" },
  packing: zero,
  otherLocal: zero,
  ngjaFeeMode: "auto",
  mode: "COURIER",
  freightUsd: 80,
  insurancePct: 1,
  trip: { airfareUsd: 0, hotelUsd: 0, otherUsd: 0, itemsCarried: 1 },
  importPaidBy: "BUYER",
  dutyBase: "FOB",
  dutyPct: 0,
  extraDutyPct: 10,
  vatPct: 0,
  vatRecoverable: false,
  brokerUsd: 0,
  salePrice: 2000,
  saleCurrencyPerUsd: 1,
  paymentFeePct: 2,
  commissionPct: 0,
  lkrPerUsd: 300,
};

describe("ngjaExportFeeLkr", () => {
  it("follows the 2021 gazette bands", () => {
    expect(ngjaExportFeeLkr(999, 300)).toBe(0);
    expect(ngjaExportFeeLkr(2000, 300)).toBe(3000);
    expect(ngjaExportFeeLkr(10000, 300)).toBe(7500); // 0.25% of $10,000 = $25 = Rs 7,500
  });
});

describe("computeExportProfit", () => {
  it("adds every cost to the seller and leaves the buyer's import tax to the buyer", () => {
    const r = computeExportProfit(base);
    // 1000 + 50 + 60 + NGJA Rs3000 (=10) + 80 freight + 20 insurance + 40 fees
    expect(r.totalCostUsd).toBe(1260);
    expect(r.marginUsd).toBe(740);
    expect(r.marginPct).toBe(37);
    expect(r.verdict).toBe("PROFIT");
    expect(r.costs.map((c) => c.label)).not.toContain("Import duty");
    // The buyer pays the 10% US surcharge on the $2,000 (FOB duty base).
    expect(r.dutyUsd).toBe(200);
    expect(r.buyerLandedUsd).toBe(2200);
  });

  it("charges import duty, VAT and the agent to the seller on a hand-carry sale", () => {
    const r = computeExportProfit({
      ...base,
      mode: "HAND_CARRY",
      trip: { airfareUsd: 900, hotelUsd: 600, otherUsd: 0, itemsCarried: 10 },
      importPaidBy: "SELLER",
      dutyBase: "CIF",
      dutyPct: 5,
      extraDutyPct: 0,
      vatPct: 5,
      brokerUsd: 50,
    });
    const labels = r.costs.map((c) => c.label);
    expect(labels).toContain("Trip share (1 of 10)");
    expect(r.costs.find((c) => c.label === "Trip share (1 of 10)")?.usd).toBe(150);
    // CIF = 2000 + 150 + 20 = 2170; duty 5% = 108.5; VAT 5% of 2278.5 = 113.93
    expect(r.customsValueUsd).toBe(2170);
    expect(r.dutyUsd).toBe(108.5);
    expect(r.vatUsd).toBe(113.93);
    expect(labels).toEqual(expect.arrayContaining(["Import duty", "Import VAT", "Customs agent"]));
    expect(r.buyerLandedUsd).toBe(2000);
  });

  it("doesn't count reclaimed VAT as a cost", () => {
    const r = computeExportProfit({ ...base, importPaidBy: "SELLER", vatPct: 20, vatRecoverable: true });
    expect(r.costs.find((c) => c.label.startsWith("Import VAT"))).toBeUndefined();
  });

  it("finds the break-even price and flags a loss below it", () => {
    const r = computeExportProfit({ ...base, salePrice: 1100 });
    expect(r.verdict).toBe("LOSS");
    expect(r.breakEvenSaleUsd).toBeGreaterThan(1100);
    const atBreakEven = computeExportProfit({ ...base, salePrice: r.breakEvenSaleUsd });
    expect(atBreakEven.marginUsd).toBeGreaterThanOrEqual(0);
    expect(atBreakEven.marginUsd).toBeLessThan(1);
  });

  it("flags a thin margin under 10%", () => {
    expect(computeExportProfit({ ...base, salePrice: 1350 }).verdict).toBe("THIN");
  });

  it("converts a sale priced in another currency", () => {
    // AED 7,345 at 3.6725 AED per USD = $2,000.
    expect(computeExportProfit({ ...base, salePrice: 7345, saleCurrencyPerUsd: 3.6725 }).saleUsd).toBe(2000);
  });

  it("shows how a 5% rupee move changes the margin", () => {
    const r = computeExportProfit(base);
    expect(r.sensitivity.rupeeStronger5).toBeLessThan(r.marginUsd);
    expect(r.sensitivity.rupeeWeaker5).toBeGreaterThan(r.marginUsd);
  });
});
