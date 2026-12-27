import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/test/prisma-mock";
import * as trade from "@/actions/trade";
import { createGemstone, updateGemstone } from "@/actions/catalog-admin";
import { auth } from "@/lib/auth";
import { staffCanAccessPath, STAFF_AREAS } from "@/lib/staff-permissions";

// The real rbac module on purpose: who may touch the ledger is part of what's
// being tested, so only the session is faked.
vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/media", () => ({ saveCertificateFile: vi.fn(), deleteUploadedFile: vi.fn(), createDirectUpload: vi.fn(), inspectDirectUpload: vi.fn() }));

const signIn = (role: string) =>
  vi.mocked(auth).mockResolvedValue({ user: { id: "u1", role, staffMarketScope: role === "STAFF" ? "both" : null, staffPermissions: role === "STAFF" ? [...STAFF_AREAS] : [] } } as never);

beforeEach(() => {
  signIn("ADMIN");
});

const sale = {
  kind: "COMMISSION",
  soldAt: "2026-12-06",
  description: "Commission sale",
  note: "",
  customerId: null,
  amount: "8000",
  costAmount: 0,
  sources: [],
  quantity: "",
  currency: "LKR",
  exchangeRate: null,
  newCustomer: { name: "Anushka", email: "", phone: "" },
  stones: [{ name: "Blue sapphires", quantity: "6", unit: "PCS", amount: 0, estimatedValue: "30000", note: "" }],
  expenses: [{ category: "Travel", amount: "500", note: "" }],
};

// 100 ct, of which a listing already has 30.
const garnet = { id: "garnet", name: "Red garnet", unit: "CT", quantity: 100, uses: [{ quantity: 30, gemstoneId: "g9", jewelryId: null, saleId: null }] };

describe("who can use the ledger", () => {
  it.each(["STAFF", "CUSTOMER"])("refuses every action to a %s", async (role) => {
    signIn(role);
    for (const action of Object.values(trade) as ((...args: unknown[]) => Promise<unknown>)[]) {
      await expect(action("x", "y", "z"), action.name).rejects.toThrow("FORBIDDEN");
    }
  });

  it("keeps the pages closed to staff with every area switched on", () => {
    for (const path of ["/admin/ledger", "/admin/ledger/new", "/admin/lots", "/admin/lots/x", "/admin/expense-types", "/admin/customers/manual", "/admin/customers/x"]) {
      expect(staffCanAccessPath([...STAFF_AREAS], path), path).toBe(false);
    }
  });
});

describe("createTradeSaleAction", () => {
  beforeEach(() => {
    prismaMock.manualCustomer.create.mockResolvedValue({ id: "c1" } as never);
    prismaMock.tradeSale.create.mockResolvedValue({ id: "s1" } as never);
  });

  it("records the customer (name only), money, stones and expenses together", async () => {
    expect(await trade.createTradeSaleAction(sale)).toEqual({ ok: true, redirectTo: "/admin/ledger/s1" });
    expect(prismaMock.manualCustomer.create).toHaveBeenCalledWith({ data: { name: "Anushka", email: null, phone: null, whatsapp: null, note: null, userId: null, linkedAt: null } });
    const { data } = prismaMock.tradeSale.create.mock.calls[0][0];
    const soldAt = new Date("2026-12-06T00:00:00Z");
    expect(data).toMatchObject({ kind: "COMMISSION", customerId: "c1", amount: 8000, costAmount: 0, soldAt });
    expect(data.receivedLots).toEqual({ create: [{ name: "Blue sapphires", amount: 0, estimatedValue: 30000, note: null, currency: "LKR", acquiredAt: soldAt, stockItems: { create: [{ name: "Blue sapphires", quantity: 6, unit: "PCS" }] } }] });
    expect(data.expenses).toEqual({ create: [{ category: "Travel", amount: 500, note: null, currency: "LKR", spentAt: soldAt }] });
  });

  it("creates no store order, so nothing can show on the customer's side", async () => {
    await trade.createTradeSaleAction(sale);
    expect(prismaMock.order.create).not.toHaveBeenCalled();
    expect(prismaMock.user.create).not.toHaveBeenCalled();
  });

  it("takes stones out of their lots, which carry the cost", async () => {
    prismaMock.stockItem.findMany.mockResolvedValue([garnet] as never);
    await trade.createTradeSaleAction({ ...sale, kind: "DIRECT", sources: [{ itemId: "garnet", quantity: "20.5" }], costAmount: 900 });
    expect(prismaMock.tradeSale.create.mock.calls[0][0].data.costAmount).toBe(0);
    expect(prismaMock.stockUse.createMany).toHaveBeenCalledWith({ data: [{ saleId: "s1", itemId: "garnet", quantity: 20.5 }] });
  });

  it("won't sell more than is left", async () => {
    prismaMock.stockItem.findMany.mockResolvedValue([garnet] as never);
    expect(await trade.createTradeSaleAction({ ...sale, kind: "DIRECT", sources: [{ itemId: "garnet", quantity: "71" }] })).toEqual({ ok: false, error: 'Only 70 ct of "Red garnet" left.' });
    expect(prismaMock.tradeSale.create).not.toHaveBeenCalled();
  });

  it("answers rather than crashes when someone else took the stones meanwhile", async () => {
    prismaMock.stockItem.findMany.mockResolvedValueOnce([garnet] as never).mockResolvedValueOnce([{ ...garnet, quantity: 30 }] as never);
    expect((await trade.createTradeSaleAction({ ...sale, kind: "DIRECT", sources: [{ itemId: "garnet", quantity: "5" }] })).ok).toBe(false);
    expect(prismaMock.stockUse.createMany).not.toHaveBeenCalled();
  });

  it("turns foreign money into rupees at that day's rate", async () => {
    await trade.createTradeSaleAction({ ...sale, amount: "100", currency: "USD", exchangeRate: "332.5" });
    const { data } = prismaMock.tradeSale.create.mock.calls[0][0];
    expect(data).toMatchObject({ amount: 33250, currency: "LKR", foreignAmount: 100, foreignCurrency: "USD", exchangeRate: 332.5 });
    expect(data.expenses).toMatchObject({ create: [{ amount: 500, currency: "LKR" }] });
  });

  it.each([
    ["foreign money without a rate", { currency: "USD", exchangeRate: "" }],
    ["a rate of zero", { currency: "USD", exchangeRate: "0" }],
    ["half a stone", { stones: [{ ...sale.stones[0], quantity: "1.5" }] }],
    ["no description", { description: " " }],
    ["a bad date", { soldAt: "yesterday" }],
    ["a negative amount", { amount: "-5" }],
    ["neither money nor stones", { amount: 0, stones: [] }],
    ["a nameless new customer", { newCustomer: { name: "" } }],
    ["an unnamed expense", { expenses: [{ category: "", amount: 5 }] }],
    ["a customer that's gone", { newCustomer: null, customerId: "gone" }],
  ])("refuses %s", async (_what, patch) => {
    prismaMock.manualCustomer.findUnique.mockResolvedValue(null);
    expect((await trade.createTradeSaleAction({ ...sale, ...patch })).ok).toBe(false);
    expect(prismaMock.tradeSale.create).not.toHaveBeenCalled();
  });
});

describe("deleting", () => {
  it("won't delete a sale whose stones are already in use", async () => {
    prismaMock.tradeSale.findUnique.mockResolvedValue({ receivedLots: [{ id: "lot1", name: "Blue sapphires" }] } as never);
    prismaMock.stockLot.findUnique.mockResolvedValue({ _count: { expenses: 0 }, stockItems: [{ _count: { uses: 1 } }] } as never);
    expect((await trade.deleteTradeSaleAction("s1")).ok).toBe(false);
    expect(prismaMock.tradeSale.delete).not.toHaveBeenCalled();
  });

  it("won't delete a lot that's in use, or a customer with sales", async () => {
    prismaMock.stockLot.findUnique.mockResolvedValue({ _count: { expenses: 1 }, stockItems: [] } as never);
    prismaMock.manualCustomer.findUnique.mockResolvedValue({ _count: { sales: 1 } } as never);
    expect((await trade.deleteLotAction("lot1")).ok).toBe(false);
    expect((await trade.deleteManualCustomerAction("c1")).ok).toBe(false);
    expect(prismaMock.stockLot.delete).not.toHaveBeenCalled();
    expect(prismaMock.manualCustomer.delete).not.toHaveBeenCalled();
  });
});

describe("what's in a lot", () => {
  const item = { name: "Red garnet", unit: "CT", quantity: "100", cost: "", estimatedValue: "" };
  const inLot = (uses: { quantity: number }[], cost: number | null = null) => prismaMock.stockLot.findUnique.mockResolvedValue({ amount: 1000, stockItems: [{ id: "garnet", unit: "CT", cost, uses }] } as never);
  beforeEach(() => {
    prismaMock.stockLot.findMany.mockResolvedValue([]);
    prismaMock.fxRate.findMany.mockResolvedValue([]);
  });

  it("is created with it, in pieces and carats", async () => {
    prismaMock.stockLot.create.mockResolvedValue({ id: "lot1" } as never);
    const lot = { name: "Mixed", note: "", amount: "1000", estimatedValue: "", acquiredAt: "2026-12-06", currency: "LKR", items: [{ name: "Blue sapphire heated", unit: "PCS", quantity: "20", cost: "600", estimatedValue: "" }, item] };
    expect((await trade.createLotAction(lot)).ok).toBe(true);
    expect(prismaMock.stockLot.create.mock.calls[0][0].data.stockItems).toEqual({
      create: [
        { name: "Blue sapphire heated", unit: "PCS", quantity: 20, cost: 600, estimatedValue: null },
        { name: "Red garnet", unit: "CT", quantity: 100, cost: null, estimatedValue: null },
      ],
    });
    expect((await trade.createLotAction({ ...lot, amount: "500" })).ok).toBe(false);
  });

  it("turns a lot bought in dollars into rupees at that day's rate", async () => {
    prismaMock.stockLot.create.mockResolvedValue({ id: "lot1" } as never);
    prismaMock.stockLot.findUnique.mockResolvedValue({ currency: "LKR", foreignCurrency: "USD", stockItems: [{ cost: 300000 }], _count: { payments: 1 } } as never);
    const lot = { name: "Bangkok", note: "", amount: "1000", estimatedValue: "", acquiredAt: "2026-12-06", currency: "USD", exchangeRate: "330" };
    const paid = { amount: 330000, currency: "LKR", foreignAmount: 1000, foreignCurrency: "USD", exchangeRate: 330 };
    // Item costs are in rupees, so they're checked against the rupees paid.
    expect((await trade.createLotAction({ ...lot, items: [{ ...item, cost: "300000" }] })).ok).toBe(true);
    expect(prismaMock.stockLot.create.mock.calls[0][0].data).toMatchObject(paid);
    expect((await trade.updateLotAction("lot1", lot)).ok).toBe(true);
    expect(prismaMock.stockLot.update.mock.calls[0][0].data).toMatchObject(paid);
    // What's been paid is in dollars, so the lot has to stay in dollars.
    expect((await trade.updateLotAction("lot1", { ...lot, amount: "330000", currency: "LKR" })).ok).toBe(false);
    for (const save of [trade.createLotAction, (input: unknown) => trade.updateLotAction("lot1", input)]) expect(await save({ ...lot, exchangeRate: "" })).toEqual({ ok: false, error: "Enter that day's exchange rate." });
  });

  it("can't drop below what's used, change unit once used, or cost more than the lot", async () => {
    inLot([{ quantity: 30 }]);
    expect((await trade.saveStockItemAction("lot1", "garnet", { ...item, quantity: "29" })).ok).toBe(false);
    expect((await trade.saveStockItemAction("lot1", "garnet", { ...item, unit: "PCS" })).ok).toBe(false);
    expect((await trade.saveStockItemAction("lot1", "garnet", { ...item, cost: "1001" })).ok).toBe(false);
    expect((await trade.saveStockItemAction("lot1", "gone", item)).ok).toBe(false);
    expect(prismaMock.stockItem.update).not.toHaveBeenCalled();
    expect((await trade.saveStockItemAction("lot1", "garnet", { ...item, quantity: "30" })).ok).toBe(true);
  });

  it("can't be deleted while it's used", async () => {
    prismaMock.stockItem.findUnique.mockResolvedValue({ lotId: "lot1", _count: { uses: 1 } } as never);
    expect((await trade.deleteStockItemAction("garnet")).ok).toBe(false);
    expect(prismaMock.stockItem.delete).not.toHaveBeenCalled();
  });

  it("adds to the stones a listing already has", async () => {
    prismaMock.stockUse.findMany.mockResolvedValue([{ itemId: "garnet", quantity: 30 }] as never);
    prismaMock.stockItem.findMany.mockResolvedValue([garnet] as never);
    expect((await trade.addListingStonesAction("garnet", "gemstone", "g9", "10")).ok).toBe(true);
    expect(prismaMock.stockUse.createMany).toHaveBeenCalledWith({ data: [{ gemstoneId: "g9", itemId: "garnet", quantity: 40 }] });
  });

  it("leaves a listing only its other costs once its stones go back", async () => {
    prismaMock.stockUse.findUnique.mockResolvedValue({ gemstoneId: null, jewelryId: "j1" } as never);
    prismaMock.stockUse.count.mockResolvedValue(0);
    prismaMock.jewelryPiece.findMany.mockResolvedValue([{ id: "j1", market: "lk", costPrice: 900, costLines: [{ label: "Gold", amount: 250 }], makingCosts: [], _count: { stockUses: 0 } }] as never);
    await trade.removeListingStonesAction("use1");
    expect(prismaMock.jewelryPiece.update).toHaveBeenCalledWith({ where: { id: "j1" }, data: { costPrice: 250 } });
  });
});

describe("a store order's exchange rate", () => {
  it("goes on dollar orders only, and blank takes it off", async () => {
    prismaMock.order.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    expect((await trade.setOrderExchangeRateAction("o1", "331.2")).ok).toBe(true);
    expect((await trade.setOrderExchangeRateAction("o1", "")).ok).toBe(true);
    expect((await trade.setOrderExchangeRateAction("lkr-order", "331.2")).ok).toBe(false);
    expect((await trade.setOrderExchangeRateAction("o1", "-1")).ok).toBe(false);
    expect(prismaMock.order.updateMany.mock.calls.map(([c]) => c)).toEqual([
      { where: { id: "o1", currency: "USD" }, data: { exchangeRate: 331.2 } },
      { where: { id: "o1", currency: "USD" }, data: { exchangeRate: null } },
      { where: { id: "lkr-order", currency: "USD" }, data: { exchangeRate: 331.2 } },
    ]);
  });
});

describe("paying later", () => {
  const payment = { payInParts: true, paidNow: "3000", method: "bank", dueOn: "2026-12-31" };
  it("keeps what was paid now and when the rest is due", async () => {
    prismaMock.manualCustomer.create.mockResolvedValue({ id: "c1" } as never);
    prismaMock.tradeSale.create.mockResolvedValue({ id: "s1" } as never);
    expect((await trade.createTradeSaleAction({ ...sale, payment })).ok).toBe(true);
    expect(prismaMock.tradeSale.create.mock.calls[0][0].data).toMatchObject({ amount: 8000, payInParts: true, dueOn: new Date("2026-12-31T00:00:00Z"), payments: { create: [{ amount: 3000, method: "bank" }] } });
  });
  it("refuses more paid now than the price", async () => {
    expect((await trade.createTradeSaleAction({ ...sale, payment: { ...payment, paidNow: "8001" } })).ok).toBe(false);
    expect((await trade.createLotAction({ name: "Lot", note: "", amount: "100", currency: "LKR", estimatedValue: "", acquiredAt: "2026-12-06", payment })).ok).toBe(false);
  });
  it("adds a new supplier with the lot", async () => {
    prismaMock.supplier.create.mockResolvedValue({ id: "sup1" } as never);
    prismaMock.stockLot.create.mockResolvedValue({ id: "lot1" } as never);
    expect((await trade.createLotAction({ name: "Lot", note: "", amount: "5000", currency: "LKR", estimatedValue: "", acquiredAt: "2026-12-06", payment, newSupplier: { name: "Nimal", phone: "" } })).ok).toBe(true);
    expect(prismaMock.stockLot.create.mock.calls[0][0].data).toMatchObject({ supplierId: "sup1", payInParts: true, payments: { create: [{ amount: 3000 }] } });
  });
});

describe("a lot's estimated value", () => {
  beforeEach(() => {
    prismaMock.stockLot.findUnique.mockResolvedValue({ currency: "LKR", foreignCurrency: null, stockItems: [], _count: { payments: 0 } } as never);
    prismaMock.stockLot.findMany.mockResolvedValue([]);
    prismaMock.fxRate.findMany.mockResolvedValue([]);
  });
  const lot = { name: "Blue sapphires", note: "", amount: 0, currency: "LKR", acquiredAt: "2026-12-06" };

  it("is saved apart from the cost, and blank clears it rather than meaning 0", async () => {
    await trade.updateLotAction("lot1", { ...lot, estimatedValue: "30000" });
    await trade.updateLotAction("lot1", { ...lot, estimatedValue: "" });
    expect(prismaMock.stockLot.update.mock.calls.map(([c]) => [c.data.amount, c.data.estimatedValue])).toEqual([[0, 30000], [0, null]]);
  });

  it("can't be negative", async () => {
    expect((await trade.updateLotAction("lot1", { ...lot, estimatedValue: "-1" })).ok).toBe(false);
  });
});

describe("expenses", () => {
  const expense = { category: "Marketing", amount: "1500", currency: "LKR", spentAt: "2026-12-07", note: "" };

  it("records a general one, under any name", async () => {
    expect(await trade.createExpenseAction({ ...expense, category: "Shop rent" })).toEqual({ ok: true });
    expect(prismaMock.tradeExpense.create.mock.calls[0][0].data).toMatchObject({ category: "Shop rent", amount: 1500, saleId: null, lotId: null });
  });

  it("can leave part of a general one owed, with what was paid so far", async () => {
    const payment = { payInParts: true, paidNow: "500", method: "cash", dueOn: "2027-01-15" };
    expect(await trade.createExpenseAction({ ...expense, payment })).toEqual({ ok: true });
    expect(prismaMock.tradeExpense.create.mock.calls[0][0].data).toMatchObject({
      payInParts: true,
      dueOn: new Date("2027-01-15T00:00:00Z"),
      payments: { create: [{ amount: 500, paidOn: new Date("2026-12-07T00:00:00Z"), method: "cash" }] },
    });
    expect(await trade.createExpenseAction({ ...expense, payment: { ...payment, paidNow: "1501" } })).toMatchObject({ ok: false });
    expect(prismaMock.tradeExpense.create).toHaveBeenCalledTimes(1);
  });

  it("keeps a lot's or a tax expense paid in full", async () => {
    const payment = { payInParts: true, paidNow: "0", method: "cash", dueOn: "" };
    expect(await trade.createExpenseAction({ ...expense, category: "Income tax", taxPeriod: "2026/27, Q3", payment })).toEqual({ ok: true });
    expect(prismaMock.tradeExpense.create.mock.calls[0][0].data).toMatchObject({ payInParts: false });
  });

  it("uses the lot's currency whatever was sent", async () => {
    prismaMock.stockLot.findUnique.mockResolvedValue({ currency: "USD" } as never);
    prismaMock.stockLot.findMany.mockResolvedValue([]);
    prismaMock.fxRate.findMany.mockResolvedValue([]);
    await trade.createExpenseAction({ ...expense, lotId: "lot1" });
    expect(prismaMock.tradeExpense.create.mock.calls[0][0].data).toMatchObject({ currency: "USD", lotId: "lot1" });
  });

  it("doesn't add the same type twice", async () => {
    prismaMock.expenseType.findFirst.mockResolvedValue({ id: "t1" } as never);
    expect((await trade.createExpenseTypeAction("travel")).ok).toBe(false);
    expect(prismaMock.expenseType.create).not.toHaveBeenCalled();
  });

  it("adds a type under its group, and refuses a made-up group", async () => {
    prismaMock.expenseType.findFirst.mockResolvedValue(null);
    prismaMock.expenseType.aggregate.mockResolvedValue({ _max: { sortOrder: 4 } } as never);
    expect((await trade.createExpenseTypeAction("Gem show stall", "Selling & marketing")).ok).toBe(true);
    expect(prismaMock.expenseType.create).toHaveBeenCalledWith({ data: { name: "Gem show stall", groupName: "Selling & marketing", sortOrder: 5 } });
    expect((await trade.createExpenseTypeAction("Other thing", "Snacks")).ok).toBe(false);
  });

  it("renames a type on what is already recorded too, but not on tax payments", async () => {
    prismaMock.expenseType.findFirst.mockResolvedValue(null);
    prismaMock.expenseType.findUnique.mockResolvedValue({ name: "Packaging" } as never);
    expect((await trade.renameExpenseTypeAction("t1", "Boxes & packaging")).ok).toBe(true);
    expect(prismaMock.tradeExpense.updateMany).toHaveBeenCalledWith({ where: { category: "Packaging", taxPeriod: null }, data: { category: "Boxes & packaging" } });
    expect(prismaMock.itemCostLine.updateMany).toHaveBeenCalledWith({ where: { label: "Packaging" }, data: { label: "Boxes & packaging" } });
  });
});

describe("merging a manual customer", () => {
  it("links to a customer account, never to an admin's or staff's", async () => {
    // By id: requireAdmin looks up the signed-in admin ("u1") here as well.
    prismaMock.user.findUnique.mockImplementation((({ where }: { where: { id: string } }) =>
      Promise.resolve({ role: where.id === "customer-1" ? "CUSTOMER" : where.id === "staff-1" ? "STAFF" : "ADMIN" })) as never);
    expect((await trade.linkManualCustomerAction("c1", "customer-1")).ok).toBe(true);
    expect((await trade.linkManualCustomerAction("c1", "staff-1")).ok).toBe(false);
    expect((await trade.linkManualCustomerAction("c1", "u1")).ok).toBe(false);
    expect(prismaMock.manualCustomer.update).toHaveBeenCalledTimes(1);
  });

  it("doesn't redo an undone merge when only the note is edited", async () => {
    prismaMock.manualCustomer.findUnique.mockResolvedValue({ userId: null, name: "Anushka", email: "a@example.com" } as never);
    await trade.updateManualCustomerAction("c1", { name: "Anushka", email: "a@example.com", note: "Met in Ratnapura" });
    expect(prismaMock.user.findMany).not.toHaveBeenCalled();
    expect(prismaMock.manualCustomer.update.mock.calls[0][0].data).not.toHaveProperty("userId");
  });
});

describe("stones and cost breakdown on the gem form", () => {
  const fields = { name: "Blue Sapphire", mineralId: "m1", cutId: "c1", caratWeight: "2.1", colorHue: "220", clarityGradeId: "cl1", treatmentId: "t1", originId: "o1", market: "intl", retailPrice: "900" };
  const lines = [{ label: "Rough", amount: "300" }, { label: "Cutting", amount: "50.5" }];
  function form(extra: Record<string, string>) {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ ...fields, ...extra })) fd.set(k, v);
    return fd;
  }

  beforeEach(() => {
    prismaMock.gemstone.create.mockResolvedValue({ id: "g1" } as never);
    prismaMock.stockItem.findMany.mockResolvedValue([garnet] as never);
    prismaMock.stockLot.findMany.mockResolvedValue([]);
    prismaMock.fxRate.findMany.mockResolvedValue([]);
  });
  const stockSources = JSON.stringify([{ lotId: "lot1", itemId: "garnet", quantity: "12.5" }]);

  it("saves the breakdown, its sum as the cost price, and the stones", async () => {
    prismaMock.gemstone.findUnique.mockResolvedValue(null);
    const result = await createGemstone(form({ costPrice: "1", costLines: JSON.stringify(lines), stockSources }));
    expect(result.ok).toBe(true);
    expect(prismaMock.gemstone.create.mock.calls[0][0].data.costPrice).toBe(350.5);
    expect(prismaMock.itemCostLine.createMany).toHaveBeenCalledWith({ data: [{ gemstoneId: "g1", label: "Rough", amount: 300, sortOrder: 0 }, { gemstoneId: "g1", label: "Cutting", amount: 50.5, sortOrder: 1 }] });
    expect(prismaMock.stockUse.createMany).toHaveBeenCalledWith({ data: [{ gemstoneId: "g1", itemId: "garnet", quantity: 12.5 }] });
  });

  it("keeps a plain total beside stones as their other costs", async () => {
    prismaMock.gemstone.findUnique.mockResolvedValue(null);
    await createGemstone(form({ costPrice: "75", costLines: "[]", stockSources }));
    expect(prismaMock.itemCostLine.createMany).toHaveBeenCalledWith({ data: [{ gemstoneId: "g1", label: "Other costs", amount: 75, sortOrder: 0 }] });
  });

  it("saves nothing when the lot doesn't have that much left", async () => {
    prismaMock.gemstone.findUnique.mockResolvedValue(null);
    expect(await createGemstone(form({ stockSources: stockSources.replace("12.5", "80") }))).toMatchObject({ ok: false, error: expect.stringContaining("Only 70 ct") });
    expect(prismaMock.gemstone.create).not.toHaveBeenCalled();
  });

  it("lets a listing keep what it already has", async () => {
    prismaMock.gemstone.findUnique.mockResolvedValue({ market: "intl", showPrice: false, isFeatured: false } as never);
    expect((await updateGemstone("g9", form({ stockSources: stockSources.replace("12.5", "100") }))).ok).toBe(true);
  });

  it("goes back to one total, clearing the breakdown", async () => {
    prismaMock.gemstone.findUnique.mockResolvedValue({ market: "intl", showPrice: false, isFeatured: false } as never);
    await updateGemstone("g1", form({ costPrice: "400", costLines: "[]", stockSources: "[]" }));
    expect(prismaMock.gemstone.update.mock.calls[0][0].data.costPrice).toBe(400);
    expect(prismaMock.itemCostLine.deleteMany).toHaveBeenCalledWith({ where: { gemstoneId: "g1" } });
    expect(prismaMock.itemCostLine.createMany).not.toHaveBeenCalled();
  });

  it("saves nothing when a line is incomplete", async () => {
    prismaMock.gemstone.findUnique.mockResolvedValue(null);
    expect((await createGemstone(form({ costLines: '[{"label":"Cutting","amount":""}]' }))).ok).toBe(false);
    expect(prismaMock.gemstone.create).not.toHaveBeenCalled();
  });

  it("ignores both from a STAFF member", async () => {
    signIn("STAFF");
    prismaMock.gemstone.findUnique.mockResolvedValue(null);
    expect((await createGemstone(form({ costLines: JSON.stringify(lines), stockSources }))).ok).toBe(true);
    expect(prismaMock.gemstone.create.mock.calls[0][0].data.costPrice).toBeUndefined();
    expect(prismaMock.itemCostLine.deleteMany).not.toHaveBeenCalled();
    expect(prismaMock.stockUse.createMany).not.toHaveBeenCalled();
  });
});
