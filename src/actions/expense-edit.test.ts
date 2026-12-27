import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";
import bcrypt from "bcryptjs";
import { prismaMock } from "@/test/prisma-mock";
import { auth } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyOwnCredentials } from "@/lib/reauth";
import { deleteExpenseAction, updateExpenseAction } from "@/actions/trade";
import { moveToBin } from "@/lib/recycle-bin";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/recycle-bin", () => ({ moveToBin: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true, remaining: 4 })) }));
vi.mock("@/lib/export-intel/rates", () => ({ latestFxRates: vi.fn(async () => new Map([["LKR", { rate: 300 }]])) }));

let passwordHash = "";
beforeAll(async () => {
  passwordHash = await bcrypt.hash("right-one", 4);
});

const signIn = (role = "ADMIN") => vi.mocked(auth).mockResolvedValue({ user: { id: "a1", role, staffMarketScope: null, staffPermissions: [] } } as never);
const me = () => prismaMock.user.findUnique.mockResolvedValue({ email: "Owner@Shop.lk", passwordHash } as never);
const mine = { username: "owner@shop.lk", password: "right-one" };

beforeEach(() => {
  signIn();
  me();
});

describe("verifyOwnCredentials", () => {
  it("takes the admin's own sign-in email (any case) and password, and nothing else", async () => {
    expect(await verifyOwnCredentials("a1", " OWNER@shop.lk ", "right-one")).toEqual({ ok: true });
    const wrong = { ok: false, error: "That username or password isn't right." };
    expect(await verifyOwnCredentials("a1", "someone@else.lk", "right-one")).toEqual(wrong);
    expect(await verifyOwnCredentials("a1", "owner@shop.lk", "wrong")).toEqual(wrong);
  });

  it("asks for both, and stops after too many tries", async () => {
    expect(await verifyOwnCredentials("a1", "", "right-one")).toMatchObject({ ok: false, error: expect.stringContaining("Enter your username") });
    vi.mocked(checkRateLimit).mockResolvedValueOnce({ allowed: false, remaining: 0 });
    expect(await verifyOwnCredentials("a1", "owner@shop.lk", "right-one")).toMatchObject({ ok: false, error: expect.stringContaining("Too many") });
    expect(checkRateLimit).toHaveBeenCalledWith("sensitive-action:a1", { limit: 5, windowSeconds: 900 });
  });
});

describe("updateExpenseAction", () => {
  const input = { category: "Casting", amount: "6000", currency: "LKR", spentAt: "2026-12-14", note: "Re-cast", taxPeriod: "" };
  const general = { category: "Casting", amount: 5000, currency: "LKR", saleId: null, lotId: null, taxPeriod: null, artisanId: null, jewelryLinks: [] };

  it("changes nothing without the right username and password", async () => {
    prismaMock.tradeExpense.findUnique.mockResolvedValue(general as never);
    expect(await updateExpenseAction("x1", { username: "owner@shop.lk", password: "wrong" }, input)).toMatchObject({ ok: false });
    expect(await updateExpenseAction("x1", { username: "", password: "" }, input)).toMatchObject({ ok: false });
    expect(prismaMock.tradeExpense.update).not.toHaveBeenCalled();
  });

  it("is for admins only", async () => {
    signIn("STAFF");
    await expect(updateExpenseAction("x1", mine, input)).rejects.toThrow();
    expect(prismaMock.tradeExpense.update).not.toHaveBeenCalled();
  });

  it("saves the change once they're confirmed", async () => {
    prismaMock.tradeExpense.findUnique.mockResolvedValue(general as never);
    expect(await updateExpenseAction("x1", mine, input)).toEqual({ ok: true });
    expect(prismaMock.tradeExpense.update).toHaveBeenCalledWith({
      where: { id: "x1" },
      data: { category: "Casting", amount: 6000, currency: "LKR", spentAt: new Date("2026-12-14T00:00:00Z"), note: "Re-cast", taxPeriod: null },
    });
  });

  it("keeps a sale's expense in the sale's currency, and a tax payment's period", async () => {
    prismaMock.tradeExpense.findUnique.mockResolvedValueOnce({ ...general, saleId: "s1", currency: "USD" } as never);
    expect(await updateExpenseAction("x1", mine, input)).toEqual({ ok: true });
    expect(prismaMock.tradeExpense.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ currency: "USD" }) }));

    prismaMock.tradeExpense.findUnique.mockResolvedValueOnce({ ...general, taxPeriod: "2026/27, Q1" } as never);
    expect(await updateExpenseAction("x2", mine, input)).toMatchObject({ ok: false, error: expect.stringContaining("period") });
  });

  it("refuses a total smaller than the amounts set per piece, and re-shares a new one", async () => {
    const shared = { ...general, category: "CAD design", amount: 30000, jewelryLinks: [{ jewelryId: "j1", amount: 20000 }, { jewelryId: "j2", amount: null }] };
    prismaMock.tradeExpense.findUnique.mockResolvedValue(shared as never);
    expect(await updateExpenseAction("x1", mine, { ...input, amount: "15000" })).toMatchObject({ ok: false, error: expect.stringContaining("Edit the split first") });
    expect(prismaMock.tradeExpense.update).not.toHaveBeenCalled();

    // 36000: j1 keeps its 20000, j2 now gets 16000.
    const link = (id: string) => ({ jewelryId: id, expense: { amount: 36000, currency: "LKR", jewelryLinks: [{ jewelryId: "j1", amount: 20000 }, { jewelryId: "j2", amount: null }] } });
    prismaMock.jewelryPiece.findMany.mockResolvedValue([
      { id: "j1", market: "lk", costPrice: 20000, costLines: [], makingCosts: [link("j1")], _count: { stockUses: 0 } },
      { id: "j2", market: "lk", costPrice: 10000, costLines: [], makingCosts: [link("j2")], _count: { stockUses: 0 } },
    ] as never);
    expect(await updateExpenseAction("x1", mine, { ...input, amount: "36000" })).toEqual({ ok: true });
    expect(prismaMock.jewelryPiece.update).toHaveBeenCalledWith({ where: { id: "j2" }, data: { costPrice: 16000 } });
    expect(prismaMock.jewelryPiece.update).toHaveBeenCalledTimes(1);
  });
});

describe("updateExpenseAction on an expense paid in parts", () => {
  const input = { category: "Casting", amount: "6000", currency: "LKR", spentAt: "2026-12-14", note: "", taxPeriod: "" };
  const owed = { category: "Casting", amount: 10000, currency: "LKR", saleId: null, lotId: null, taxPeriod: null, artisanId: null, jewelryLinks: [], payInParts: true, payments: [{ amount: 7000 }] };

  it("won't go below what's paid, or change the currency the payments are in", async () => {
    prismaMock.tradeExpense.findUnique.mockResolvedValue(owed as never);
    expect(await updateExpenseAction("x1", mine, input)).toMatchObject({ ok: false, error: expect.stringContaining("already paid") });
    expect(await updateExpenseAction("x1", mine, { ...input, amount: "8000", currency: "USD" })).toMatchObject({ ok: false, error: expect.stringContaining("currency") });
    expect(prismaMock.tradeExpense.update).not.toHaveBeenCalled();
    expect(await updateExpenseAction("x1", mine, { ...input, amount: "8000" })).toEqual({ ok: true });
  });
});

describe("deleteExpenseAction", () => {
  const expense = { lotId: null, category: "Casting", amount: 5000, currency: "LKR", jewelryLinks: [] };

  it("deletes nothing without the right username and password", async () => {
    prismaMock.tradeExpense.findUnique.mockResolvedValue(expense as never);
    expect(await deleteExpenseAction("x1", { username: "owner@shop.lk", password: "wrong" })).toMatchObject({ ok: false });
    expect(await deleteExpenseAction("x1", { username: "someone@else.lk", password: "right-one" })).toMatchObject({ ok: false });
    expect(await deleteExpenseAction("x1", undefined as never)).toMatchObject({ ok: false });
    expect(moveToBin).not.toHaveBeenCalled();
  });

  it("is for admins only", async () => {
    signIn("STAFF");
    await expect(deleteExpenseAction("x1", mine)).rejects.toThrow();
    expect(moveToBin).not.toHaveBeenCalled();
  });

  it("moves it to the recycle bin once they're confirmed", async () => {
    prismaMock.tradeExpense.findUnique.mockResolvedValue(expense as never);
    expect(await deleteExpenseAction("x1", mine)).toEqual({ ok: true });
    expect(moveToBin).toHaveBeenCalledWith(expect.anything(), "expense", "x1", "Casting, Rs 5,000");
  });
});
