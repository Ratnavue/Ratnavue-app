import { describe, it, expect, vi } from "vitest";
import { prismaMock } from "@/test/prisma-mock";
import { getLedgerEntries, setListingLot } from "@/lib/trade";
import { findMatchingAccount, linkManualCustomersToAccount } from "@/lib/manual-customers";
import { sumEntries } from "@/lib/trade-shared";

const day = new Date("2026-12-06T00:00:00Z");
const order = { currency: "LKR", subtotal: 1000, discountAmount: 0, birthdayDiscountAmount: 0, bundleDiscountAmount: 0, pointsDiscountAmount: 0, paidAt: day };

describe("getLedgerEntries", () => {
  it("never counts the cost of a stone from a lot twice", async () => {
    prismaMock.orderItem.findMany.mockResolvedValue([
      // From a lot: its cost is the lot's purchase.
      { lineTotal: 1000, quantity: 1, order, gemstone: { costPrice: 400, lotItem: { id: "li1" } }, jewelry: null, jewelryVariant: null },
      { lineTotal: 1000, quantity: 1, order, gemstone: { costPrice: 300, lotItem: null }, jewelry: null, jewelryVariant: null },
      // A variant's own cost wins over the piece's.
      { lineTotal: 1000, quantity: 2, order, gemstone: null, jewelry: { costPrice: 999, lotItem: null }, jewelryVariant: { costPrice: 100 } },
      { lineTotal: 1000, quantity: 1, order, gemstone: { costPrice: null, lotItem: null }, jewelry: null, jewelryVariant: null },
    ] as never);
    prismaMock.tradeSale.findMany.mockResolvedValue([{ soldAt: day, kind: "COMMISSION", amount: 8000, costAmount: 0, currency: "LKR" }] as never);
    prismaMock.stockLot.findMany.mockResolvedValue([{ acquiredAt: day, amount: 2000, currency: "LKR" }] as never);
    prismaMock.tradeExpense.findMany.mockResolvedValue([{ spentAt: day, amount: 250, currency: "LKR", category: "Marketing" }] as never);

    const { entries, uncosted } = await getLedgerEntries(day, day);

    expect(sumEntries(entries)).toMatchObject({ store: 4000, commission: 8000, goods: 500, stock: 2000, expense: 250, net: 9250 });
    expect(uncosted).toBe(1);
    // Stones received on a sale weren't bought with money.
    expect(prismaMock.stockLot.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ receivedFromSaleId: null }) }));
  });
});

describe("setListingLot", () => {
  it("moves a listing from one lot to another", async () => {
    prismaMock.stockLot.findUnique.mockResolvedValue({ id: "lot2" } as never);
    prismaMock.lotItem.findFirst.mockResolvedValue({ id: "li1", lotId: "lot1" } as never);
    await setListingLot({ gemstoneId: "g1" }, "lot2");
    expect(prismaMock.lotItem.delete).toHaveBeenCalledWith({ where: { id: "li1" } });
    expect(prismaMock.lotItem.create).toHaveBeenCalledWith({ data: { gemstoneId: "g1", lotId: "lot2" } });
  });

  it("writes nothing when the lot hasn't changed, or there's none either way", async () => {
    prismaMock.stockLot.findUnique.mockResolvedValue({ id: "lot1" } as never);
    prismaMock.lotItem.findFirst.mockResolvedValueOnce({ id: "li1", lotId: "lot1" } as never).mockResolvedValueOnce(null);
    await setListingLot({ gemstoneId: "g1" }, "lot1");
    await setListingLot({ gemstoneId: "g1" }, "");
    expect(prismaMock.lotItem.delete).not.toHaveBeenCalled();
    expect(prismaMock.lotItem.create).not.toHaveBeenCalled();
  });

  it("ignores a lot that doesn't exist", async () => {
    prismaMock.stockLot.findUnique.mockResolvedValue(null);
    await setListingLot({ jewelryId: "j1" }, "gone");
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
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
