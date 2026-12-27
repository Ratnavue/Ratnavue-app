import { describe, it, expect, vi } from "vitest";
import { prismaMock } from "@/test/prisma-mock";
import { moveToBin, purgeRecycleBin, restoreFromBin } from "@/lib/recycle-bin";
import { deleteDocumentFile } from "@/lib/business-documents";

vi.mock("@/lib/business-documents", () => ({ deleteDocumentFile: vi.fn().mockResolvedValue(undefined) }));

const ravi = { name: "Ravi" };

describe("recycle bin", () => {
  it("keeps everything that goes with a sale", async () => {
    prismaMock.tradeSale.findUnique.mockResolvedValue({ id: "s1", number: 4, soldAt: new Date("2026-12-01T00:00:00Z"), stockUses: [{ id: "u1", itemId: "i1", quantity: 2 }], returns: [], expenses: [{ id: "e1", fileKey: "a.jpg" }], payments: [{ id: "p1", fileKey: null }], receivedLots: [{ id: "l1" }] } as never);
    prismaMock.stockLot.findUnique.mockResolvedValue({ id: "l1", stockItems: [{ id: "i9", uses: [], outs: [] }], expenses: [], payments: [], notes: [] } as never);
    expect(await moveToBin(ravi, "sale", "s1", "PS-0004 · Ruby")).toBe(true);
    expect(prismaMock.deletedRecord.create.mock.calls[0][0].data).toMatchObject({
      byName: "Ravi",
      fileKeys: ["a.jpg"],
      data: { tradeSale: [{ id: "s1", number: 4, soldAt: "2026-12-01T00:00:00.000Z" }], stockUse: [{ id: "u1" }], tradeExpense: [{ id: "e1" }], tradePayment: [{ id: "p1" }], stockLot: [{ id: "l1" }], stockItem: [{ id: "i9" }] },
    });
    expect(prismaMock.tradeSale.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["s1"] } } });
  });

  const inBin = (data: object) => prismaMock.deletedRecord.findUnique.mockResolvedValue({ id: "d1", kind: "sale", label: "Sale", data } as never);

  it("restores a sale without its customer when they're gone", async () => {
    inBin({ tradeSale: [{ id: "s1", customerId: "c1" }] });
    prismaMock.manualCustomer.findMany.mockResolvedValue([]);
    await restoreFromBin("d1");
    expect(prismaMock.tradeSale.createMany).toHaveBeenCalledWith({ data: [{ id: "s1", customerId: null }] });
    expect(prismaMock.deletedRecord.delete).toHaveBeenCalled();
  });

  it("refuses when the stones were used elsewhere since, or the lot is gone", async () => {
    inBin({ stockUse: [{ id: "u1", itemId: "i1", quantity: 2, saleId: "s1" }] });
    prismaMock.stockItem.findMany.mockResolvedValue([{ id: "i1", name: "Ruby", unit: "PCS", quantity: 3, uses: [{ quantity: 2 }] }] as never);
    await expect(restoreFromBin("d1")).rejects.toThrow("used elsewhere since");
    inBin({ tradeExpense: [{ id: "e1", lotId: "l1", saleId: null }] });
    prismaMock.stockLot.findMany.mockResolvedValue([]);
    await expect(restoreFromBin("d1")).rejects.toThrow("Restore that first");
    expect(prismaMock.deletedRecord.delete).not.toHaveBeenCalled();
  });

  it("keeps the pieces a making expense was shared with, and brings back those still there", async () => {
    prismaMock.tradeExpense.findUnique.mockResolvedValue({ id: "e1", category: "CAD design", fileKey: null, jewelryLinks: [{ id: "k1", expenseId: "e1", jewelryId: "j1" }, { id: "k2", expenseId: "e1", jewelryId: "j2" }], payments: [{ id: "p1", expenseId: "e1", fileKey: null }] } as never);
    expect(await moveToBin(ravi, "expense", "e1", "CAD design")).toBe(true);
    const data = prismaMock.deletedRecord.create.mock.calls[0][0].data.data;
    expect(data).toMatchObject({ tradeExpense: [{ id: "e1", category: "CAD design" }], expenseJewelryLink: [{ id: "k1" }, { id: "k2" }], tradePayment: [{ id: "p1", expenseId: "e1" }] });

    // j2 has been deleted since: its link is left out, not the whole expense.
    inBin(data as object);
    prismaMock.artisan.findMany.mockResolvedValue([]);
    prismaMock.tradeExpense.findMany.mockResolvedValue([{ id: "e1" }] as never);
    prismaMock.jewelryPiece.findMany.mockResolvedValue([{ id: "j1" }] as never);
    expect(await restoreFromBin("d1")).toMatchObject({ jewelryIds: ["j1"] });
    expect(prismaMock.tradeExpense.createMany).toHaveBeenCalledWith({ data: [expect.objectContaining({ id: "e1" })] });
    expect(prismaMock.expenseJewelryLink.createMany).toHaveBeenCalledWith({ data: [{ id: "k1", expenseId: "e1", jewelryId: "j1" }] });
    expect(prismaMock.tradePayment.createMany).toHaveBeenCalledWith({ data: [expect.objectContaining({ id: "p1", expenseId: "e1" })] });
  });

  it("empties what's over 30 days old, files included", async () => {
    prismaMock.deletedRecord.findMany.mockResolvedValue([{ id: "d1", fileKeys: ["a.jpg"] }] as never);
    expect(await purgeRecycleBin(new Date("2026-12-31T00:00:00Z"))).toBe(1);
    expect(prismaMock.deletedRecord.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { deletedAt: { lt: new Date("2026-12-01T00:00:00Z") } } }));
    expect(deleteDocumentFile).toHaveBeenCalledWith("a.jpg");
  });
});
