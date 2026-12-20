import { describe, it, expect } from "vitest";
import {
  hasSaleEnded,
  parseSaleSettings,
  percentOffPrice,
  promotionalUnitPrice,
  referenceSalePrice,
  saleEndsAt,
  savingsOf,
  suggestedEndsOn,
} from "@/lib/promotion-sale";

describe("saleEndsAt", () => {
  it("ends at the last moment of the day, Sri Lanka time", () => {
    expect(saleEndsAt("2026-12-31")?.toISOString()).toBe("2026-12-31T18:29:59.999Z");
  });

  it("is null for no date or a malformed one", () => {
    expect(saleEndsAt(null)).toBeNull();
    expect(saleEndsAt("31/12/2026")).toBeNull();
    expect(saleEndsAt("2026-13-45")).toBeNull();
  });
});

describe("hasSaleEnded", () => {
  const end = "2026-12-31T18:29:59.999Z";
  it("is false before the end and true from it on", () => {
    expect(hasSaleEnded(end, Date.parse("2026-12-31T18:00:00Z"))).toBe(false);
    expect(hasSaleEnded(end, Date.parse("2026-12-31T18:30:00Z"))).toBe(true);
  });

  it("never ends without an end date", () => {
    expect(hasSaleEnded(null)).toBe(false);
  });
});

describe("suggestedEndsOn", () => {
  it("suggests this year's last day while the season is still ahead or running", () => {
    expect(suggestedEndsOn(["12-01", "12-26"], new Date(2026, 11, 20))).toBe("2026-12-26");
  });

  it("rolls to next year once this year's season is over", () => {
    expect(suggestedEndsOn(["10-15", "10-31"], new Date(2026, 11, 20))).toBe("2027-10-31");
  });

  it("handles a season that wraps the new year", () => {
    expect(suggestedEndsOn(["12-27", "01-05"], new Date(2026, 11, 20))).toBe("2027-01-05");
    expect(suggestedEndsOn(["12-27", "01-05"], new Date(2027, 0, 2))).toBe("2027-01-05");
  });

  it("suggests nothing for a theme without fixed dates", () => {
    expect(suggestedEndsOn(undefined)).toBeNull();
  });
});

describe("percentOffPrice", () => {
  it("rounds to cents in dollars and to whole rupees", () => {
    expect(percentOffPrice(99.99, 15, "intl")).toBe(84.99);
    expect(percentOffPrice(33333, 15, "lk")).toBe(28333);
  });
});

describe("promotionalUnitPrice", () => {
  it("is the regular price without a deal", () => {
    expect(promotionalUnitPrice(undefined, 500, { isVariant: false, market: "intl" })).toBe(500);
  });

  it("charges a fixed price, but never more than the regular price", () => {
    expect(promotionalUnitPrice({ price: 400, percentOff: null, basePrice: 500 }, 500, { isVariant: false, market: "intl" })).toBe(400);
    expect(promotionalUnitPrice({ price: 600, percentOff: null, basePrice: 500 }, 450, { isVariant: false, market: "intl" })).toBe(450);
  });

  it("re-applies a percentage to the price it's given", () => {
    expect(promotionalUnitPrice({ price: 80, percentOff: 20, basePrice: 100 }, 150, { isVariant: false, market: "intl" })).toBe(120);
  });

  it("scales a fixed deal to a variant's own price, or leaves it alone with no base to scale from", () => {
    expect(promotionalUnitPrice({ price: 400, percentOff: null, basePrice: 500 }, 600, { isVariant: true, market: "intl" })).toBe(480);
    expect(promotionalUnitPrice({ price: 400, percentOff: null, basePrice: null }, 600, { isVariant: true, market: "intl" })).toBe(600);
  });
});

describe("referenceSalePrice", () => {
  it("is the reference price when it's below the regular price", () => {
    expect(referenceSalePrice(1200, 950)).toBe(950);
  });

  it("is null with no reference price, or one that isn't lower", () => {
    expect(referenceSalePrice(1200, null)).toBeNull();
    expect(referenceSalePrice(1200, 1200)).toBeNull();
    expect(referenceSalePrice(1200, 1500)).toBeNull();
    expect(referenceSalePrice(null, 950)).toBeNull();
  });
});

describe("savingsOf", () => {
  it("gives the amount and whole-number percent", () => {
    expect(savingsOf(1250, 1000)).toEqual({ amount: 250, percent: 20 });
  });

  it("is null with nothing honest to compare against", () => {
    expect(savingsOf(null, 1000)).toBeNull();
    expect(savingsOf(900, 1000)).toBeNull();
  });
});

describe("parseSaleSettings", () => {
  it("falls back to no sale for anything unsaved", () => {
    expect(parseSaleSettings(undefined)).toEqual({ scope: "none", priceSource: "percent", percentOff: 10, mineralIds: [], pieceTypes: [], endsOn: null, popup: false });
  });

  it("clamps the percentage and drops a bad end date", () => {
    const parsed = parseSaleSettings({ scope: "all", percentOff: 150, endsOn: "soon", mineralIds: ["m1", 3] });
    expect(parsed).toEqual({ scope: "all", priceSource: "percent", percentOff: 90, mineralIds: ["m1"], pieceTypes: [], endsOn: null, popup: false });
  });
});
