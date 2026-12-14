import { describe, it, expect, vi } from "vitest";
import { prismaMock } from "@/test/prisma-mock";
import { getLedgerEntries } from "@/lib/trade";
import { findMatchingAccount, linkManualCustomersToAccount } from "@/lib/manual-customers";
import { sumEntries } from "@/lib/trade-shared";

const day = new Date("2026-12-06T00:00:00Z");
const order = { currency: "LKR", subtotal: 1000, discountAmount: 0, birthdayDiscountAmount: 0, bundleDiscountAmount: 0, pointsDiscountAmount: 0, paidAt: day };

describe("getLedgerEntries", () => {
  it("never counts the cost of a stone from a lot twice", async () => {
    prismaMock.orderItem.findMany.mockResolvedValue([
      // From a lot: its stones' cost is the lot's purchase, so only its other costs count.
      { lineTotal: 1000, quantity: 1, order, gemstone: { costPrice: 400, costLines: [{ label: "Cutting", amount: 50 }], stockUses: [{ id: "use1" }] }, jewelry: null, jewelryVariant: null },
      { lineTotal: 1000, quantity: 1, order, gemstone: { costPrice: 300, costLines: [], stockUses: [] }, jewelry: null, jewelryVariant: null },
      // A variant's own cost wins over the piece's.
      { lineTotal: 1000, quantity: 2, order, gemstone: null, jewelry: { costPrice: 999, costLines: [], stockUses: [], makingCosts: [] }, jewelryVariant: { costPrice: 100 } },
      { lineTotal: 1000, quantity: 1, order, gemstone: { costPrice: null, costLines: [], stockUses: [] }, jewelry: null, jewelryVariant: null },
    ] as never);
    prismaMock.tradeSale.findMany.mockResolvedValue([{ soldAt: day, kind: "COMMISSION", amount: 8000, costAmount: 0, currency: "LKR" }] as never);
    prismaMock.stockLot.findMany.mockResolvedValue([{ acquiredAt: day, amount: 2000, currency: "LKR" }] as never);
    prismaMock.tradeExpense.findMany.mockResolvedValue([{ spentAt: day, amount: 250, currency: "LKR", category: "Marketing" }] as never);
    prismaMock.tradeReturn.findMany.mockResolvedValue([]);

    const { entries, uncosted } = await getLedgerEntries(day, day);

    expect(sumEntries(entries)).toMatchObject({ store: 4000, commission: 8000, goods: 550, stock: 2000, expense: 250, net: 9200 });
    expect(uncosted).toBe(1);
    // Stones received on a sale weren't bought with money.
    expect(prismaMock.stockLot.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ receivedFromSaleId: null }) }));
  });

  it("never counts a piece's making costs again when it sells", async () => {
    // Cost price 900: Gold 300 + its part of a CAD design and casting (600),
    // which were money out when they were paid.
    prismaMock.orderItem.findMany.mockResolvedValue([
      { lineTotal: 1000, quantity: 1, order, gemstone: null, jewelry: { costPrice: 900, costLines: [{ label: "Gold", amount: 300 }], stockUses: [], makingCosts: [{ id: "link1" }] }, jewelryVariant: null },
    ] as never);
    for (const model of [prismaMock.tradeSale, prismaMock.stockLot, prismaMock.tradeReturn]) model.findMany.mockResolvedValue([]);
    prismaMock.tradeExpense.findMany.mockResolvedValue([{ spentAt: day, amount: 600, currency: "LKR", category: "CAD design" }] as never);

    const { entries } = await getLedgerEntries(day, day);

    expect(sumEntries(entries)).toMatchObject({ store: 1000, goods: 300, expense: 600, net: 100 });
  });

  it("counts a dollar order in rupees once it has that day's rate", async () => {
    const usd = { ...order, currency: "USD", subtotal: 100 };
    const item = { lineTotal: 100, quantity: 1, gemstone: { costPrice: 40, costLines: [], stockUses: [] }, jewelry: null, jewelryVariant: null };
    prismaMock.orderItem.findMany.mockResolvedValue([
      { ...item, order: { ...usd, id: "o1", orderNumber: "ORD-1", exchangeRate: 300 } },
      { ...item, order: { ...usd, id: "o2", orderNumber: "ORD-2", exchangeRate: null } },
    ] as never);
    for (const model of [prismaMock.tradeSale, prismaMock.stockLot, prismaMock.tradeExpense, prismaMock.tradeReturn]) model.findMany.mockResolvedValue([]);

    const { entries, unrated } = await getLedgerEntries(day, day);

    expect(sumEntries(entries.filter((e) => e.currency === "LKR"))).toMatchObject({ store: 30000, goods: 12000 });
    expect(sumEntries(entries.filter((e) => e.currency === "USD"))).toMatchObject({ store: 100, goods: 40 });
    expect(unrated).toEqual([{ id: "o2", orderNumber: "ORD-2" }]);
  });
});

describe("returns in the ledger", () => {
  it("come off on the day they happened, at the sale's own rate", async () => {
    for (const model of [prismaMock.orderItem, prismaMock.tradeSale, prismaMock.stockLot, prismaMock.tradeExpense]) model.findMany.mockResolvedValue([]);
    prismaMock.tradeReturn.findMany.mockResolvedValue([{ returnedOn: day, amount: 100, cost: 5000, sale: { kind: "DIRECT", currency: "LKR", foreignCurrency: "USD", exchangeRate: 300 } }] as never);
    expect(sumEntries((await getLedgerEntries(day, day)).entries)).toMatchObject({ direct: -30000, goods: -5000, net: -25000 });
  });
});

describe("matching manual customers to accounts", () => {
  const account = { id: "u1", name: "Anushka  Perera", email: "Anushka@Example.com" };

  it("links only when both the email and the name match, ignoring case and spacing", async () => {
    prismaMock.manualCustomer.findMany.mockResolvedValue([
      { id: "m1", name: "anushka perera", email: "anushka@example.com" },
      { id: "m2", name: "Someone Else", email: "anushka@example.com" },
    ] as never);
    await linkManualCustomersToAccount(account);
    expect(prismaMock.manualCustomer.updateMany).toHaveBeenCalledWith({ where: { id: { in: ["m1"] }, userId: null }, data: { userId: "u1", linkedAt: expect.any(Date) } });
  });

  it("leaves everyone alone when only the email matches", async () => {
    prismaMock.manualCustomer.findMany.mockResolvedValue([{ id: "m2", name: "Someone Else", email: "anushka@example.com" }] as never);
    await linkManualCustomersToAccount(account);
    expect(prismaMock.manualCustomer.updateMany).not.toHaveBeenCalled();
  });

  it("can't break a sign-up", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    prismaMock.manualCustomer.findMany.mockRejectedValue(new Error("db down"));
    await expect(linkManualCustomersToAccount(account)).resolves.toBeUndefined();
    log.mockRestore();
  });

  it("finds an existing account when a manual customer is added later", async () => {
    prismaMock.user.findMany.mockResolvedValue([account] as never);
    expect(await findMatchingAccount({ name: "Anushka Perera", email: "anushka@example.com" })).toBe("u1");
    expect(await findMatchingAccount({ name: "Anushka", email: "anushka@example.com" })).toBeNull();
    expect(await findMatchingAccount({ name: "Anushka Perera", email: null })).toBeNull();
  });
});
