import { describe, it, expect } from "vitest";
import { lastMonthKeys, monthKey, monthlyEarnings, niceTicks } from "./promoter-earnings";

describe("monthKey", () => {
  it("uses Sri Lanka time, so a late-evening sale on the 31st stays in its month", () => {
    // 31 Jan 23:00 in Colombo is 17:30 UTC; 1 Feb 00:30 in Colombo is still 31 Jan in UTC.
    expect(monthKey(new Date("2027-01-31T17:30:00Z"))).toBe("2027-01");
    expect(monthKey(new Date("2027-01-31T19:00:00Z"))).toBe("2027-02");
  });
});

describe("lastMonthKeys", () => {
  it("runs oldest first across a year boundary", () => {
    expect(lastMonthKeys(new Date("2027-02-10T06:00:00Z"), 4)).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
  });
});

describe("monthlyEarnings", () => {
  const now = new Date("2027-01-20T06:00:00Z");
  const c = (currency: string, commissionAmount: number, paidAt: string) => ({ currency, commissionAmount, paidAt: new Date(paidAt) });

  it("totals each month per currency, empty months included, older than the window left out", () => {
    const [lkr, usd] = monthlyEarnings([
      c("LKR", 200, "2027-01-10T06:00:00Z"),
      c("LKR", 100, "2027-01-15T06:00:00Z"),
      c("LKR", 100, "2026-12-05T06:00:00Z"),
      c("LKR", 999, "2025-12-05T06:00:00Z"),
      c("USD", 12, "2026-06-05T06:00:00Z"),
    ], now);
    expect(lkr.currency).toBe("LKR");
    expect(lkr.months).toHaveLength(12);
    expect(lkr.months[0].key).toBe("2026-02");
    expect(lkr.months[11]).toEqual({ key: "2027-01", amount: 300, sales: 2 });
    expect(lkr.months[5]).toEqual({ key: "2026-07", amount: 0, sales: 0 });
    expect(lkr).toMatchObject({ thisMonth: 300, lastMonth: 100, total: 400, sales: 3 });
    expect(lkr.average).toBeCloseTo(133.333, 2);
    expect(usd).toMatchObject({ currency: "USD", thisMonth: 0, lastMonth: 0, total: 12, sales: 1, average: 12 });
  });

  it("is empty with nothing in the window", () => {
    expect(monthlyEarnings([c("LKR", 50, "2024-01-01T00:00:00Z")], now)).toEqual([]);
  });
});

describe("niceTicks", () => {
  it("gives round steps from 0 that reach the maximum", () => {
    expect(niceTicks(300)).toEqual([0, 100, 200, 300]);
    expect(niceTicks(1234)).toEqual([0, 500, 1000, 1500]);
    expect(niceTicks(7.5)).toEqual([0, 2.5, 5, 7.5]);
    expect(niceTicks(0)).toEqual([0]);
  });
});
