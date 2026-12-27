import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/test/prisma-mock";
import * as payments from "@/actions/trade-payments";
import * as suppliers from "@/actions/suppliers";
import * as stonesOut from "@/actions/stones-out";
import * as backOffice from "@/actions/back-office";
import { GET as openFile } from "@/app/admin/files/[kind]/[id]/route";
import { GET as excel } from "@/app/admin/backup/excel/route";
import { GET as backup } from "@/app/admin/backup/download/route";
import { auth } from "@/lib/auth";
import { STAFF_AREAS, staffCanAccessPath } from "@/lib/staff-permissions";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ storageClient: () => ({ send: vi.fn() }), MEDIA_BUCKET: "media" }));

const signIn = (role: string) => vi.mocked(auth).mockResolvedValue({ user: { id: "u1", name: "Ravi", role, staffMarketScope: "both", staffPermissions: [...STAFF_AREAS] } } as never);
beforeEach(() => signIn("ADMIN"));

describe("who can use these", () => {
  it.each(["STAFF", "CUSTOMER"])("refuses a %s every action and every download", async (role) => {
    signIn(role);
    for (const action of [payments, suppliers, stonesOut, backOffice].flatMap((m) => Object.values(m)) as ((...args: unknown[]) => Promise<unknown>)[]) {
      await expect(action("x", "y", "z"), action.name).rejects.toThrow("FORBIDDEN");
    }
    expect((await openFile(new Request("http://x"), { params: Promise.resolve({ kind: "payment", id: "p1" }) } as never)).status).toBe(404);
    expect((await excel(new Request("http://x/"))).status).toBe(404);
    expect((await backup()).status).toBe(404);
  });

  it("keeps the pages closed to staff with every area switched on", () => {
    for (const path of ["quick", "owed", "suppliers", "stones-out", "stock-report", "taxes", "recycle-bin", "activity", "backup", "backup/download", "business-profile", "files/payment/x"]) {
      expect(staffCanAccessPath([...STAFF_AREAS], `/admin/${path}`), path).toBe(false);
    }
  });
});

const sale = { id: "s1", soldAt: new Date("2026-12-01T00:00:00Z"), amount: 10000, currency: "LKR", foreignAmount: null, foreignCurrency: null, exchangeRate: null, payInParts: true, dueOn: null, costAmount: 0, returnedCost: 0, payments: [{ amount: 4000 }], returns: [], stockUses: [] };
const payment = { amount: "6000", paidOn: "2026-12-07", method: "cash", reference: "", note: "" };

describe("payments", () => {
  it("takes no more than what's owed", async () => {
    prismaMock.tradeSale.findUnique.mockResolvedValue(sale as never);
    expect(await payments.addPaymentAction("sale", "s1", { ...payment, amount: "6001" })).toEqual({ ok: false, error: "Only Rs 6,000 is still owed." });
    expect(prismaMock.tradePayment.create).not.toHaveBeenCalled();
    expect((await payments.addPaymentAction("sale", "s1", payment)).ok).toBe(true);
    expect(prismaMock.tradePayment.create.mock.calls[0][0].data).toMatchObject({ saleId: "s1", amount: 6000, method: "cash" });
    expect(prismaMock.activityLog.create.mock.calls[0][0].data).toMatchObject({ byName: "Ravi", summary: "Received Rs 6,000 for a sale" });
  });

  it("records money given back as money out", async () => {
    prismaMock.tradeSale.findUnique.mockResolvedValue({ ...sale, payments: [{ amount: 10000 }], returns: [{ amount: 2500 }] } as never);
    expect((await payments.addPaymentAction("sale", "s1", { ...payment, amount: "2500" })).ok).toBe(true);
    expect(prismaMock.tradePayment.create.mock.calls[0][0].data.amount).toBe(-2500);
  });

  it("won't call a deal paid in full while payments say otherwise", async () => {
    prismaMock.tradeSale.findUnique.mockResolvedValue(sale as never);
    expect((await payments.setPayInPartsAction("sale", "s1", { payInParts: false, dueOn: "" })).ok).toBe(false);
  });
});

describe("expenses not fully paid", () => {
  const expense = { amount: 20000, currency: "LKR", payInParts: false, saleId: null, lotId: null, taxPeriod: null };
  const owe = { paidSoFar: "13000", paidOn: "2026-12-10", method: "cash", dueOn: "2027-01-31" };

  it("leaves the rest owed, with what was paid as the first payment", async () => {
    prismaMock.tradeExpense.findUnique.mockResolvedValue(expense as never);
    expect(await payments.oweExpenseAction("e1", owe)).toEqual({ ok: true });
    expect(prismaMock.tradeExpense.update).toHaveBeenCalledWith({ where: { id: "e1" }, data: { payInParts: true, dueOn: new Date("2027-01-31T00:00:00Z") } });
    expect(prismaMock.tradePayment.create.mock.calls[0][0].data).toMatchObject({ expenseId: "e1", amount: 13000, method: "cash" });
    expect(prismaMock.activityLog.create.mock.calls[0][0].data.summary).toContain("Rs 7,000 still owed");
  });

  it("refuses more than the expense, a lot's or a tax expense, and one already in parts", async () => {
    for (const [row, error] of [
      [expense, "more than the expense"],
      [{ ...expense, lotId: "l1" }, "paid with that deal"],
      [{ ...expense, taxPeriod: "2026/27, Q1" }, "tax payment"],
      [{ ...expense, payInParts: true }, "already being paid in parts"],
    ] as const) {
      prismaMock.tradeExpense.findUnique.mockResolvedValueOnce(row as never);
      const amount = row === expense ? "20001" : "0";
      expect(await payments.oweExpenseAction("e1", { ...owe, paidSoFar: amount })).toMatchObject({ ok: false, error: expect.stringContaining(error) });
    }
    expect(prismaMock.tradeExpense.update).not.toHaveBeenCalled();
  });

  it("takes later payments up to what's still owed", async () => {
    prismaMock.tradeExpense.findUnique.mockResolvedValue({ ...expense, payInParts: true, dueOn: null, payments: [{ amount: 13000 }] } as never);
    expect(await payments.addPaymentAction("expense", "e1", { ...payment, amount: "7001" })).toEqual({ ok: false, error: "Only Rs 7,000 is still owed." });
    expect((await payments.addPaymentAction("expense", "e1", { ...payment, amount: "7000" })).ok).toBe(true);
    expect(prismaMock.tradePayment.create.mock.calls[0][0].data).toMatchObject({ expenseId: "e1", amount: 7000 });
  });
});

describe("returns", () => {
  const use = { id: "use1", itemId: "i1", quantity: 5, item: { name: "Blue sapphire", unit: "CT" } };
  const back = { returnedOn: "2026-12-07", amount: "4000", cost: 0, reason: "", stones: [{ itemId: "i1", quantity: "2" }], refund: "4000", method: "cash" };
  beforeEach(() => {
    prismaMock.tradeSale.findUnique.mockResolvedValue({ ...sale, payInParts: false, payments: [], stockUses: [use] } as never);
    prismaMock.tradeReturn.create.mockResolvedValue({ number: 1 } as never);
  });

  it("puts stones back, writes down that it had been paid, and the money given back", async () => {
    expect((await payments.addReturnAction("s1", back)).ok).toBe(true);
    expect(prismaMock.stockUse.update).toHaveBeenCalledWith({ where: { id: "use1" }, data: { quantity: 3 } });
    expect(prismaMock.tradePayment.createMany.mock.calls[0]![0]!.data).toMatchObject([{ saleId: "s1", amount: 10000 }]);
    expect(prismaMock.tradeReturn.create.mock.calls[0][0].data).toMatchObject({ amount: 4000, payments: { create: [{ amount: -4000 }] } });
    expect(prismaMock.tradeSale.update.mock.calls[0][0].data).toMatchObject({ payInParts: true, returnedAmount: 4000 });
  });

  it("refuses more stones, money or refund than the sale had", async () => {
    for (const wrong of [{ stones: [{ itemId: "i1", quantity: "6" }] }, { stones: [{ itemId: "other", quantity: "1" }] }, { amount: "10001" }, { refund: "4001" }, { cost: "1" }]) {
      expect((await payments.addReturnAction("s1", { ...back, ...wrong })).ok, JSON.stringify(wrong)).toBe(false);
    }
    expect(prismaMock.tradeReturn.create).not.toHaveBeenCalled();
  });
});

describe("stones out", () => {
  const out = { purpose: "cutting", holder: "Sunil", phone: "", sentOn: "2026-12-07", dueOn: "2026-12-20", note: "" };
  it("can't hand over stones that are sold or already out", async () => {
    prismaMock.stockItem.findUnique.mockResolvedValue({ name: "Ruby", unit: "PCS", quantity: 10, uses: [{ quantity: 4 }], outs: [{ quantity: 3 }] } as never);
    expect(await stonesOut.sendOutAction({ ...out, what: { type: "stones", id: "i1", quantity: "4" } })).toEqual({ ok: false, error: 'Only 3 pcs of "Ruby" left.' });
    expect((await stonesOut.sendOutAction({ ...out, what: { type: "stones", id: "i1", quantity: "3" } })).ok).toBe(true);
  });
  it("can't be due back before going out", async () => {
    expect((await stonesOut.sendOutAction({ ...out, dueOn: "2026-12-01", what: { type: "gemstone", id: "g1" } })).ok).toBe(false);
  });
});

it("keeps a supplier who has lots", async () => {
  prismaMock.supplier.findUnique.mockResolvedValue({ name: "Nimal", _count: { lots: 1 } } as never);
  expect((await suppliers.deleteSupplierAction("sup1")).ok).toBe(false);
  expect(prismaMock.supplier.deleteMany).not.toHaveBeenCalled();
});
