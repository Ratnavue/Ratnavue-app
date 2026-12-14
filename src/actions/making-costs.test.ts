import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/test/prisma-mock";
import { auth } from "@/lib/auth";
import { createMakingExpenseAction, deleteArtisanAction, linkPiecesAction, unlinkPieceAction } from "@/actions/making-costs";
import { makingShare, makingTypeOptions, sharePart } from "@/lib/making-costs-shared";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/export-intel/rates", () => ({ latestFxRates: vi.fn(async () => new Map([["LKR", { rate: 300 }]])) }));

const signIn = (role: string) => vi.mocked(auth).mockResolvedValue({ user: { id: "u1", role, staffMarketScope: null, staffPermissions: [] } } as never);

beforeEach(() => {
  signIn("ADMIN");
});

const expense = (amount: number, pieces: number, currency = "LKR") => ({ expense: { amount, currency, _count: { jewelryLinks: pieces } } });
const piece = (id: string, over: object = {}) => ({ id, market: "lk", costPrice: null, costLines: [], makingCosts: [], _count: { stockUses: 0 }, ...over });

describe("a piece's part of its making expenses", () => {
  it("is each expense shared equally between its pieces", () => {
    // A CAD design for 3 pieces, plus this piece's own casting.
    expect(makingShare([expense(30000, 3), expense(4500, 1)], "LKR", null)).toBe(14500);
    expect(sharePart(10000, 3)).toBe(3333.33);
  });

  it("converts an expense in the other currency, and is unknown without a rate", () => {
    expect(makingShare([expense(100, 2, "USD")], "LKR", 300)).toBe(15000);
    expect(makingShare([expense(100, 2, "USD")], "LKR", null)).toBeNull();
  });

  it("offers the usual making types the admin hasn't added", () => {
    expect(makingTypeOptions(["Casting", "Marketing"])).toEqual(["Casting", "Marketing", "CAD design", "Polishing", "Stone setting", "Plating", "Engraving", "Repair"]);
  });
});

describe("createMakingExpenseAction", () => {
  const input = { category: "CAD design", amount: "30000", currency: "LKR", spentAt: "2026-12-14", note: "", artisanId: "", jewelryIds: ["j1", "j2", "j3"], file: null };

  it("records the total once, shared by the pieces, and updates their cost prices", async () => {
    prismaMock.jewelryPiece.count.mockResolvedValue(3);
    // j1's cost was typed in as one total: it's kept as a line first.
    prismaMock.jewelryPiece.findMany
      .mockResolvedValueOnce([{ id: "j1", costPrice: 20000 }] as never)
      .mockResolvedValueOnce([
        piece("j1", { costPrice: 20000, costLines: [{ label: "Other costs", amount: 20000 }], makingCosts: [expense(30000, 3)] }),
        piece("j2", { makingCosts: [expense(30000, 3)] }),
        piece("j3", { costPrice: 10000, makingCosts: [expense(30000, 3)] }),
      ] as never);

    expect(await createMakingExpenseAction(input)).toEqual({ ok: true });

    expect(prismaMock.itemCostLine.createMany).toHaveBeenCalledWith({ data: [{ jewelryId: "j1", label: "Other costs", amount: 20000, sortOrder: 0 }] });
    expect(prismaMock.tradeExpense.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ category: "CAD design", amount: 30000, currency: "LKR", isMaking: true, artisanId: null, jewelryLinks: { create: [{ jewelryId: "j1" }, { jewelryId: "j2" }, { jewelryId: "j3" }] } }),
    });
    expect(prismaMock.jewelryPiece.update).toHaveBeenCalledWith({ where: { id: "j1" }, data: { costPrice: 30000 } });
    expect(prismaMock.jewelryPiece.update).toHaveBeenCalledWith({ where: { id: "j2" }, data: { costPrice: 10000 } });
    // j3 already had the right cost: left alone.
    expect(prismaMock.jewelryPiece.update).toHaveBeenCalledTimes(2);
  });

  it("can be recorded before the pieces are listed", async () => {
    expect(await createMakingExpenseAction({ ...input, jewelryIds: [] })).toEqual({ ok: true });
    expect(prismaMock.tradeExpense.create).toHaveBeenCalledWith({ data: expect.objectContaining({ isMaking: true, jewelryLinks: { create: [] } }) });
    expect(prismaMock.jewelryPiece.update).not.toHaveBeenCalled();
  });

  it("refuses a piece that has been deleted", async () => {
    prismaMock.jewelryPiece.count.mockResolvedValue(2);
    expect((await createMakingExpenseAction(input)).ok).toBe(false);
    expect(prismaMock.tradeExpense.create).not.toHaveBeenCalled();
  });

  it("is for admins only", async () => {
    signIn("STAFF");
    await expect(createMakingExpenseAction(input)).rejects.toThrow();
    expect(prismaMock.tradeExpense.create).not.toHaveBeenCalled();
  });
});

describe("linking and unlinking pieces", () => {
  it("never shares an expense that's on a sale, a lot or a tax payment", async () => {
    prismaMock.tradeExpense.findUnique.mockResolvedValue({ category: "Travel", saleId: "s1", lotId: null, taxPeriod: null, jewelryLinks: [] } as never);
    expect((await linkPiecesAction("x1", ["j1"])).ok).toBe(false);
    expect(prismaMock.expenseJewelryLink.createMany).not.toHaveBeenCalled();
  });

  it("shares it with one more piece, and every piece's part gets smaller", async () => {
    prismaMock.tradeExpense.findUnique.mockResolvedValue({ category: "CAD design", saleId: null, lotId: null, taxPeriod: null, jewelryLinks: [{ jewelryId: "j1" }] } as never);
    prismaMock.jewelryPiece.count.mockResolvedValue(1);
    prismaMock.jewelryPiece.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([
      piece("j1", { costPrice: 30000, makingCosts: [expense(30000, 2)] }),
      piece("j2", { makingCosts: [expense(30000, 2)] }),
    ] as never);

    expect(await linkPiecesAction("x1", ["j2", "j1"])).toEqual({ ok: true });
    expect(prismaMock.expenseJewelryLink.createMany).toHaveBeenCalledWith({ data: [{ expenseId: "x1", jewelryId: "j2" }], skipDuplicates: true });
    expect(prismaMock.jewelryPiece.update).toHaveBeenCalledWith({ where: { id: "j1" }, data: { costPrice: 15000 } });
    expect(prismaMock.jewelryPiece.update).toHaveBeenCalledWith({ where: { id: "j2" }, data: { costPrice: 15000 } });
  });

  it("takes a piece off: its part goes, the others' grow", async () => {
    prismaMock.expenseJewelryLink.deleteMany.mockResolvedValue({ count: 1 });
    prismaMock.expenseJewelryLink.findMany.mockResolvedValue([{ jewelryId: "j1" }] as never);
    prismaMock.jewelryPiece.findMany.mockResolvedValue([
      piece("j1", { costPrice: 15000, makingCosts: [expense(30000, 1)] }),
      // Its own typed cost was kept as a line, so that's what remains.
      piece("j2", { costPrice: 23000, costLines: [{ label: "Other costs", amount: 8000 }] }),
    ] as never);

    expect(await unlinkPieceAction("x1", "j2")).toEqual({ ok: true });
    expect(prismaMock.jewelryPiece.update).toHaveBeenCalledWith({ where: { id: "j1" }, data: { costPrice: 30000 } });
    expect(prismaMock.jewelryPiece.update).toHaveBeenCalledWith({ where: { id: "j2" }, data: { costPrice: 8000 } });
  });
});

describe("deleteArtisanAction", () => {
  it("keeps a maker who has expenses recorded", async () => {
    prismaMock.artisan.findUnique.mockResolvedValue({ name: "Nimal", _count: { expenses: 2 } } as never);
    expect((await deleteArtisanAction("a1")).ok).toBe(false);
    expect(prismaMock.deletedRecord.create).not.toHaveBeenCalled();
  });
});
