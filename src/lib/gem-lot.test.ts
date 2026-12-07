import { describe, it, expect } from "vitest";
import { drawnCarats, formatPerCarat, lotPriceBefore, lotRegularPrice } from "./gem-lot";
import { gemstoneSchema } from "./validation/catalog";

const base = { name: "Blue sapphires", mineralId: "m", cutId: "c", caratWeight: "6.2", colorHue: "220", clarityGradeId: "cl", treatmentId: "t", originId: "o", market: "lk" };
const perCarat = { ...base, isLot: "true", lotPricing: "CARAT", pricePerCarat: "5000" };

describe("a lot's price on save", () => {
  it("is the per-carat price times the full weight", () => {
    expect(gemstoneSchema.parse({ ...perCarat, stoneCount: "6" })).toMatchObject({ isLot: true, stoneCount: 6, pricePerCarat: 5000, lkrRetailPrice: 31000 });
    expect(gemstoneSchema.parse({ ...perCarat, market: "intl", pricePerCarat: "12.5" })).toMatchObject({ retailPrice: 78, pricePerCarat: 12.5 });
  });

  it("is the special price when the whole lot has one, whatever total was sent", () => {
    expect(gemstoneSchema.parse({ ...perCarat, lotSpecialPrice: "28000", lkrRetailPrice: "1" }).lkrRetailPrice).toBe(28000);
  });

  it("is one price for the lot, with or without a number of stones", () => {
    const lot = { ...base, isLot: "true", lotPricing: "LOT", lkrRetailPrice: "25000", pricePerCarat: "9" };
    expect(gemstoneSchema.parse({ ...lot, stoneCount: "6" })).toMatchObject({ isLot: true, stoneCount: 6, pricePerCarat: undefined, lkrRetailPrice: 25000 });
    expect(gemstoneSchema.parse({ ...lot, stoneCount: "" }).stoneCount).toBeUndefined();
  });

  it("leaves a single stone as it was", () => {
    expect(gemstoneSchema.parse({ ...base, lkrRetailPrice: "25000", stoneCount: "6", pricePerCarat: "9" })).toMatchObject({ isLot: false, stoneCount: undefined, pricePerCarat: undefined, lkrRetailPrice: 25000 });
  });

  it.each([
    ["no per-carat price", { ...perCarat, pricePerCarat: "" }],
    ["a special price that isn't lower", { ...perCarat, lotSpecialPrice: "31000" }],
    ["a free special price", { ...perCarat, lotSpecialPrice: "0" }],
    ["a lot of one", { ...perCarat, stoneCount: "1" }],
    ["a Sri Lanka lot with no price", { ...base, isLot: "true", lotPricing: "LOT" }],
    ["a 600 ct single stone", { ...base, caratWeight: "600", lkrRetailPrice: "1000" }],
  ])("refuses %s", (_what, input) => {
    expect(gemstoneSchema.safeParse(input).success).toBe(false);
  });

  it("allows a heavy lot", () => {
    expect(gemstoneSchema.parse({ ...perCarat, caratWeight: "1200" }).lkrRetailPrice).toBe(6_000_000);
  });
});

describe("showing a lot", () => {
  const gem = { isLot: true, pricePerCarat: 5000, caratWeight: 6.2, stoneCount: 6 };

  it("crosses out the full price only when the lot really costs less", () => {
    expect(lotPriceBefore(gem, 28000)).toBe(31000);
    expect(lotPriceBefore(gem, 31000)).toBeNull();
    expect(lotPriceBefore(gem, null)).toBeNull();
    expect(lotPriceBefore({ ...gem, isLot: false }, 100)).toBeNull();
    expect(lotRegularPrice({ ...gem, pricePerCarat: null })).toBeNull();
  });

  it("draws one stone of the lot, not its total weight", () => {
    expect(drawnCarats({ ...gem, caratWeight: 12 })).toBe(2);
    expect(drawnCarats({ ...gem, stoneCount: null })).toBe(1);
    expect(drawnCarats({ caratWeight: 3 })).toBe(3);
  });

  it("keeps the cents of a per-carat price", () => {
    expect(formatPerCarat(12.5, "USD")).toBe("$12.50");
    expect(formatPerCarat(5000, "LKR")).toBe("Rs 5,000");
  });
});
