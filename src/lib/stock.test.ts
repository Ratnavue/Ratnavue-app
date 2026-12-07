import { describe, it, expect } from "vitest";
import { prismaMock } from "@/test/prisma-mock";
import { buildStockBook, stockChoices, syncListingCosts } from "@/lib/stock";
import { convertMoney, formatQuantities, itemCosts, parseSources, quantityProblem, sourcesCost } from "@/lib/stock-shared";

const item = (id: string, over: object = {}) => ({ id, lotId: "lot1", name: id, unit: "PCS", quantity: 10, cost: null, estimatedValue: null, createdAt: new Date(0), uses: [] as object[], ...over });
const lot = (id: string, over: object = {}) => ({ id, number: 1, name: id, amount: 1000, currency: "LKR", foreignCurrency: null, exchangeRate: null, estimatedValue: null, expenses: [], receivedFromSale: null, stockItems: [], ...over });
const taken = (id: string, quantity: number, over: object) => ({ id, quantity, gemstoneId: null, jewelryId: null, saleId: null, gemstone: null, jewelry: null, sale: null, ...over });
const sale = (id: string, amount: number, over: object = {}) => ({ saleId: id, sale: { id, amount, costAmount: 0, currency: "LKR", foreignCurrency: null, exchangeRate: null, expenses: [], receivedLots: [], ...over } });
const listing = (id: string, over: object = {}) => ({ id, name: id, itemNumber: id, listingStatus: "PUBLISHED", market: "lk", costPrice: null, costLines: [], orderItems: [], ...over });
const sold = (lineTotal: number, over: object = {}) => [{ lineTotal, quantity: 1, order: { currency: "LKR", exchangeRate: null, subtotal: lineTotal, discountAmount: 0, birthdayDiscountAmount: 0, bundleDiscountAmount: 0, pointsDiscountAmount: 0, ...over } }];
const book = (lots: object[], lkrPerUsd: number | null = 300) => buildStockBook(lots as never, lkrPerUsd);

describe("itemCosts", () => {
  const costs = (items: object[], amount = 1000, expenses: { amount: number }[] = []) => [...itemCosts({ amount, expenses, items: items as never }).values()];

  it("shares the lot's amount by quantity, or by estimated value when all have one", () => {
    expect(costs([item("a"), item("b", { quantity: 30 })])).toEqual([250, 750]);
    expect(costs([item("a", { estimatedValue: 400 }), item("b", { unit: "CT", estimatedValue: 100 })])).toEqual([800, 200]);
  });

  it("gives what's left after the costs entered to the rest, and spreads expenses with them", () => {
    expect(costs([item("a", { cost: 600 }), item("b", { unit: "CT" })], 1000, [{ amount: 100 }])).toEqual([660, 440]);
  });

  it("doesn't guess between pieces and carats", () => {
    expect(costs([item("a"), item("b", { unit: "CT" })])).toEqual([null, null]);
    // Nothing was paid, so there's nothing to share.
    expect(costs([item("a"), item("b", { unit: "CT" })], 0)).toEqual([0, 0]);
  });
});

describe("the stones on a form", () => {
  it("reads rows, adding up the same item and dropping blank ones", () => {
    expect(parseSources(JSON.stringify([{ itemId: "a", quantity: "2" }, { itemId: "a", quantity: "3" }, { itemId: "", quantity: "" }]))).toEqual({ ok: true, sources: [{ itemId: "a", quantity: 5 }] });
    expect(parseSources(null)).toEqual({ ok: true, sources: null });
    for (const bad of ["{", '[{"itemId":"a","quantity":""}]', '[{"itemId":"a","quantity":-1}]', '[{"quantity":1}]']) expect(parseSources(bad).ok, bad).toBe(false);
  });

  it("allows whole pieces and any carats, up to what's left", () => {
    expect(quantityProblem({ name: "x", unit: "PCS" }, 1.5, 6)).toContain("whole number");
    expect(quantityProblem({ name: "x", unit: "CT" }, 1.5, 6)).toBeNull();
    expect(quantityProblem({ name: "x", unit: "PCS" }, 7, 6)).toContain("Only 6 pcs");
  });

  it("costs them in the listing's currency, or not at all if one is unknown", () => {
    const { stock } = stockChoices(book([lot("lot1", { stockItems: [item("a", { estimatedValue: 6000 })] }), lot("lot2", { stockItems: [item("b")], currency: "USD" })]));
    const row = (itemId: string) => ({ lotId: "", itemId, quantity: "3" });
    expect(sourcesCost([row("a")], stock, "USD", 300)).toEqual({ actual: 1, predicted: 6 });
    expect(sourcesCost([row("a"), row("b")], stock, "LKR", 300)).toEqual({ actual: 90300, predicted: null });
    expect(sourcesCost([row("b")], stock, "LKR", null).actual).toBeNull();
    expect(convertMoney(5, "USD", "USD", null)).toBe(5);
  });

  it("writes mixed amounts", () => {
    expect(formatQuantities([{ quantity: 14, unit: "PCS" }, { quantity: 79.5, unit: "CT" }, { quantity: 0.5, unit: "CT" }])).toBe("14 pcs · 80 ct");
    expect(formatQuantities([])).toBe("None");
  });
});

describe("buildStockBook", () => {
  it("takes what listings and sales use off what's left", () => {
    const [l] = book([lot("lot1", { stockItems: [item("a", { uses: [taken("u1", 6, { gemstoneId: "g1", gemstone: listing("g1") }), taken("u2", 1, sale("s1", 500))] })] })]).lots;
    expect(l.stockItems[0].left).toBe(3);
    expect(l.result).toMatchObject({ cost: 1000, earned: 500 });
  });

  it("offers a listing the stones it already holds, even when none are left", () => {
    const b = book([lot("lot1", { stockItems: [item("a", { uses: [taken("u1", 10, { gemstoneId: "g1", gemstone: listing("g1") })] })] })]);
    expect(stockChoices(b).stock).toEqual([]);
    expect(stockChoices(b, { gemstoneId: "g1" })).toMatchObject({ stock: [{ id: "a", available: 10 }], sources: [{ lotId: "lot1", itemId: "a", quantity: "10" }] });
  });

  it("shares a sale across lots by what its stones cost, after its expenses", () => {
    const s = sale("s1", 1100, { expenses: [{ amount: 100 }] });
    const b = book([lot("lot1", { amount: 3000, stockItems: [item("a", { uses: [taken("u1", 1, s)] })] }), lot("lot2", { stockItems: [item("b", { uses: [taken("u2", 1, s)] })] })]);
    expect(b.lots.map((l) => l.result.earned)).toEqual([750, 250]);
  });

  it("predicts from the best sale of the same stone in any lot, never from jewelry", () => {
    const b = book([
      lot("lot1", { stockItems: [item("a", { name: "Blue sapphire", estimatedValue: 100, uses: [taken("u1", 2, sale("s1", 900)), taken("u2", 1, { jewelryId: "j1", jewelry: listing("j1", { orderItems: sold(99999) }) })] })] }),
      lot("lot2", { stockItems: [item("b", { name: "blue  SAPPHIRE" }), item("c", { estimatedValue: 5000 }), item("d")] }),
    ]);
    expect(b.lots.flatMap((l) => l.stockItems.map((i) => [i.topPrice, i.topFrom]))).toEqual([[450, "sale"], [450, "sale"], [500, "estimate"], [null, null]]);
  });

  it("uses a foreign sale's own rate, and leaves one without a rate in dollars", () => {
    const dollars = (rate: number | null) => lot("lot1", { stockItems: [item("a", { uses: [taken("u1", 1, { gemstoneId: "g1", gemstone: listing("g1", { orderItems: sold(10, { currency: "USD", exchangeRate: rate }) }) })] })] });
    expect(book([dollars(320)]).lots[0]).toMatchObject({ result: { earned: 3200, otherEarned: null }, stockItems: [{ topPrice: 3200 }] });
    expect(book([dollars(null)]).lots[0].result).toMatchObject({ earned: 0, otherEarned: { currency: "USD", amount: 10 } });
    // A private dollar sale is kept in rupees: back to dollars for a dollar lot.
    const usdLot = lot("lot1", { currency: "USD", stockItems: [item("a", { uses: [taken("u1", 1, sale("s1", 32000, { foreignCurrency: "USD", exchangeRate: 320 }))] })] });
    expect(book([usdLot]).lots[0].result).toMatchObject({ earned: 100, otherEarned: null });
  });

  it("takes a piece's setting and metal off what its stones earned", () => {
    const piece = listing("j1", { orderItems: sold(5000), costLines: [{ label: "Gold", amount: 3000 }] });
    expect(book([lot("lot1", { stockItems: [item("a", { uses: [taken("u1", 1, { jewelryId: "j1", jewelry: piece })] })] })]).lots[0].result.earned).toBe(2000);
  });
});

describe("syncListingCosts", () => {
  const sync = async (lots: object[], target: Parameters<typeof syncListingCosts>[0]) => {
    prismaMock.stockLot.findMany.mockResolvedValue(lots as never);
    prismaMock.fxRate.findMany.mockResolvedValue([{ quote: "LKR", rate: 300, asOf: new Date(), source: "test" }] as never);
    await syncListingCosts(target);
  };
  const ring = { jewelryId: "j1", jewelry: listing("j1", { costLines: [{ label: "Gold", amount: 500 }] }) };

  it("saves stones from every lot plus other costs", async () => {
    await sync([lot("lot1", { stockItems: [item("a", { uses: [taken("u1", 2, ring)] })] }), lot("lot2", { amount: 3000, stockItems: [item("b", { uses: [taken("u2", 1, ring)] })] })], { lotId: "lot2" });
    expect(prismaMock.jewelryPiece.update.mock.calls).toEqual([[{ where: { id: "j1" }, data: { costPrice: 1000 } }]]);
  });

  it("costs a dollar listing at the rate its lot was bought at, on the form too", async () => {
    const lots = [lot("lot1", { amount: 33000, foreignCurrency: "USD", exchangeRate: 330, stockItems: [item("a", { uses: [taken("u1", 1, { gemstoneId: "g1", gemstone: listing("g1", { market: "intl" }) })] })] })];
    await sync(lots, { gemstoneId: "g1" });
    expect(prismaMock.gemstone.update).toHaveBeenCalledWith({ where: { id: "g1" }, data: { costPrice: 10 } });
    const { stock, sources } = stockChoices(book(lots), { gemstoneId: "g1" });
    expect(sourcesCost(sources, stock, "USD", 300).actual).toBe(10);
  });

  it("leaves the cost empty when it can't be told, and other listings alone", async () => {
    const priced = { ...ring, jewelry: { ...ring.jewelry, costPrice: 900 } };
    const other = { gemstoneId: "g1", gemstone: listing("g1") };
    await sync([lot("lot1", { stockItems: [item("a", { uses: [taken("u1", 2, priced), taken("u3", 1, other)] }), item("b", { unit: "CT" })] })], { jewelryId: "j1" });
    expect(prismaMock.jewelryPiece.update).toHaveBeenCalledWith({ where: { id: "j1" }, data: { costPrice: null } });
    expect(prismaMock.gemstone.update).not.toHaveBeenCalled();
  });
});
