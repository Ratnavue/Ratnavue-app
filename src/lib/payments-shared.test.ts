import { describe, it, expect } from "vitest";
import { dealBalance, dueKey, dueStatus, moneyByCurrency } from "@/lib/payments-shared";

const deal = { amount: 300000, currency: "LKR", foreignAmount: 1000, foreignCurrency: "USD", payInParts: true, dueOn: null };

describe("dealBalance", () => {
  it("treats everything recorded before payments existed as paid", () => {
    expect(dealBalance({ ...deal, payInParts: false, payments: [] })).toMatchObject({ paid: 1000, owed: 0, state: "paid" });
  });

  it("adds up payments in the currency the deal was agreed in", () => {
    expect(dealBalance({ ...deal, payments: [] })).toMatchObject({ currency: "USD", owed: 1000, state: "unpaid" });
    expect(dealBalance({ ...deal, payments: [{ amount: 333.33 }, { amount: 333.33 }] })).toMatchObject({ owed: 333.34, state: "part" });
    expect(dealBalance({ ...deal, payments: [{ amount: 1000 }] })).toMatchObject({ owed: 0, state: "paid" });
  });

  it("takes a return off what's owed first, and what's left over is to be given back", () => {
    expect(dealBalance({ ...deal, payments: [{ amount: 400 }], returns: [{ amount: 500 }] })).toMatchObject({ owed: 100 });
    expect(dealBalance({ ...deal, payments: [{ amount: 1000 }], returns: [{ amount: 500 }] })).toMatchObject({ owed: -500, state: "over" });
    expect(dealBalance({ ...deal, payments: [{ amount: 1000 }, { amount: -500 }], returns: [{ amount: 500 }] })).toMatchObject({ owed: 0, state: "paid" });
  });
});

it("never adds different currencies together", () => {
  expect(moneyByCurrency([{ amount: 50, currency: "USD" }, { amount: 1000, currency: "LKR" }, { amount: 500, currency: "LKR" }, { amount: 20, currency: "EUR" }])).toBe("Rs 1,500 + EUR 20 + $50");
  expect(moneyByCurrency([])).toBe("Rs 0");
});

it("says how late a payment is", () => {
  const on = (d: string) => dueStatus(new Date(`${d}T00:00:00Z`), "2026-12-07");
  expect(on("2026-12-06")).toMatchObject({ late: true, label: "1 day late" });
  expect(on("2026-12-07")).toMatchObject({ late: false, label: "Due today" });
  expect(dueKey(on("2026-12-06")!)).toEqual({ key: "late", count: 1 });
  expect(dueKey(on("2026-12-07")!)).toEqual({ key: "today", count: 0 });
  expect(dueKey(on("2026-12-17")!)).toEqual({ key: "in", count: 10 });
  expect(on("2026-12-17")?.label).toBe("Due in 10 days");
});
