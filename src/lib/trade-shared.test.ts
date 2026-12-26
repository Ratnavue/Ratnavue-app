import { describe, it, expect } from "vitest";
import { expensesByType, foreignNote, ledgerMoney, lotResult, resolveMoney, monthlyTotals, netLineTotal, parseCostLines, parsePeriod, periodPresets, saleResult, sumEntries, todayInColombo, type LedgerEntry } from "./trade-shared";

const noDiscounts = { discountAmount: 0, birthdayDiscountAmount: 0, bundleDiscountAmount: 0, pointsDiscountAmount: 0 };

describe("saleResult", () => {
  it("counts money and stones received, less cost and expenses", () => {
    expect(saleResult({ amount: 50000, costAmount: 30000, receivedLots: [{ amount: 5000 }], expenses: [{ amount: 1500 }, { amount: 500 }] })).toEqual({ money: 50000, cost: 30000, stones: 5000, expenses: 2000, profit: 23000 });
  });

  it("takes off what was returned, and the cost that came back with it", () => {
    expect(saleResult({ amount: 50000, costAmount: 30000, returnedAmount: 20000, returnedCost: 12000, receivedLots: [], expenses: [] })).toMatchObject({ money: 30000, cost: 18000, profit: 12000 });
  });

  it("a commission sale with unvalued stones is worth its money", () => {
    expect(saleResult({ amount: 8000, costAmount: 0, receivedLots: [{ amount: 0 }], expenses: [] }).profit).toBe(8000);
  });
});

describe("money in a foreign currency", () => {
  it("counts as the rupees it came to that day, and keeps what was paid", () => {
    const money = resolveMoney({ amount: 1000, currency: "EUR", exchangeRate: 350.5 });
    expect(money).toEqual({ amount: 350500, currency: "LKR", foreignAmount: 1000, foreignCurrency: "EUR", exchangeRate: 350.5 });
    expect(foreignNote(money)).toBe("EUR 1,000 at Rs 350.5");
  });

  it("has no rate on a rupee sale, whatever was sent", () => {
    const money = resolveMoney({ amount: 5000, currency: "LKR", exchangeRate: 332 });
    expect(money).toMatchObject({ amount: 5000, exchangeRate: null });
    expect(foreignNote(money)).toBeNull();
  });
});

describe("lotResult", () => {
  const lot = { amount: 100000, currency: "LKR", expenses: [{ amount: 5000 }], earnings: [] };

  it("is at a loss until something sells", () => {
    expect(lotResult(lot)).toMatchObject({ cost: 105000, earned: 0, profit: -105000, otherEarned: null });
  });

  it("keeps earnings in the other currency apart", () => {
    const r = lotResult({ ...lot, earnings: [{ amount: 130000, currency: "LKR" }, { amount: 200, currency: "USD" }] });
    expect(r).toMatchObject({ earned: 130000, profit: 25000, otherEarned: { currency: "USD", amount: 200 } });
  });
});

describe("netLineTotal", () => {
  it("takes the line's share of the order's discounts", () => {
    expect(netLineTotal(250, { subtotal: 1000, ...noDiscounts, discountAmount: 60, pointsDiscountAmount: 40 })).toBe(225);
  });

  it("never goes below zero or divides by zero", () => {
    expect(netLineTotal(100, { subtotal: 100, ...noDiscounts, discountAmount: 150 })).toBe(0);
    expect(netLineTotal(0, { subtotal: 0, ...noDiscounts })).toBe(0);
  });
});

describe("parseCostLines", () => {
  it("leaves saved lines alone when the field wasn't sent", () => {
    expect(parseCostLines(null)).toEqual({ ok: true, lines: null });
  });

  it("reads lines with any names, dropping blank rows", () => {
    expect(parseCostLines(JSON.stringify([{ label: " Rough ", amount: "5000" }, { label: "", amount: "" }, { label: "Polish", amount: 800.555 }]))).toEqual({
      ok: true,
      lines: [{ label: "Rough", amount: 5000 }, { label: "Polish", amount: 800.56 }],
    });
  });

  it.each([["not json"], ['{"label":"x"}'], ['[{"label":"","amount":"5"}]'], ['[{"label":"Cutting","amount":""}]'], ['[{"label":"Cutting","amount":"-5"}]'], ['[{"label":"Cutting","amount":"abc"}]'], ["[null, 5, {\"label\":\"x\"}]"]])("rejects %s", (raw) => {
    expect(parseCostLines(raw).ok).toBe(false);
  });
});

describe("totals", () => {
  const at = (day: string) => new Date(`${day}T00:00:00Z`);
  const entries: LedgerEntry[] = [
    { at: at("2026-10-31"), kind: "store", amount: 1000, currency: "LKR" },
    { at: at("2026-12-06"), kind: "commission", amount: 8000, currency: "LKR" },
    { at: at("2026-12-01"), kind: "stock", amount: 3000, currency: "LKR" },
    { at: at("2026-12-02"), kind: "expense", amount: 500, currency: "LKR", label: "Travel" },
    { at: at("2026-12-03"), kind: "expense", amount: 900, currency: "LKR", label: "Marketing" },
    { at: at("2026-12-04"), kind: "expense", amount: 600, currency: "LKR", label: "Travel" },
  ];

  it("separates money in from money out", () => {
    expect(sumEntries(entries)).toMatchObject({ moneyIn: 9000, moneyOut: 5000, net: 4000, commission: 8000, expense: 2000 });
  });

  it("gives every month in the range a row, empty ones included", () => {
    const months = monthlyTotals(entries, at("2026-10-15"), new Date("2026-12-07T23:59:59.999Z"));
    expect(months.map((m) => [m.month, m.net])).toEqual([["2026-10", 1000], ["2026-11", 0], ["2026-12", 3000]]);
  });

  it("groups expenses by type, largest first", () => {
    expect(expensesByType(entries.filter((e) => e.kind === "expense"))).toEqual([{ label: "Travel", value: 1100 }, { label: "Marketing", value: 900 }]);
  });
});

describe("parsePeriod", () => {
  it("defaults to the last six months, across a new year", () => {
    expect(parsePeriod({}, "2026-02-10")).toMatchObject({ from: "2025-09-01", to: "2026-02-10" });
  });

  it("includes the whole of both days, whichever way round they're given", () => {
    const p = parsePeriod({ from: "2026-12-06", to: "2026-12-01" }, "2026-12-07");
    expect(p.fromDate.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(p.toDate.toISOString()).toBe("2026-12-06T23:59:59.999Z");
  });

  it("ignores nonsense and limits extreme years", () => {
    expect(parsePeriod({ from: "2026-13-45", to: ["x"] }, "2026-12-07")).toMatchObject({ from: "2026-07-01", to: "2026-12-07" });
    expect(parsePeriod({ from: "0001-01-01" }, "2026-12-07").from).toBe("2015-01-01");
  });

  it("has a preset that matches the default", () => {
    const d = parsePeriod({}, "2026-12-07");
    expect(periodPresets("2026-12-07")).toContainEqual({ key: "last6", label: "Last 6 months", from: d.from, to: d.to });
  });
});

describe("formatting", () => {
  it("puts the minus before the currency", () => {
    expect(ledgerMoney(-1200, "LKR")).toBe("-Rs 1,200");
    expect(ledgerMoney(-0.2, "LKR")).toBe("Rs 0");
    expect(ledgerMoney(12.5, "USD")).toBe("$12.5");
  });

  it("uses Sri Lanka's date, not the server's", () => {
    expect(todayInColombo(new Date("2026-12-06T20:00:00Z"))).toBe("2026-12-07");
  });
});
