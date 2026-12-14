import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { latestFxRates } from "@/lib/export-intel/rates";
import { costLinesTotal, lotCode, lotResult, netLineTotal, saleResult, type LotResult } from "@/lib/trade-shared";
import { MAKING_LINKS, listingCurrency, makingShare } from "@/lib/making-costs-shared";
import { convertMoney, dealShares, itemCosts, quantityProblem, type SourceRow, type StockOption, type StockSource } from "@/lib/stock-shared";

// Stock: what's in each lot, what's been taken out, what it cost and what it
// brought in. Admin only: every caller checks that first.

export const SOLD_ORDER: Prisma.OrderWhereInput = { status: { in: ["PAID", "SHIPPED", "DELIVERED"] }, paidAt: { not: null } };

export const ORDER_MONEY = {
  currency: true,
  exchangeRate: true,
  subtotal: true,
  discountAmount: true,
  birthdayDiscountAmount: true,
  bundleDiscountAmount: true,
  pointsDiscountAmount: true,
} as const;

const LISTING = {
  id: true,
  name: true,
  itemNumber: true,
  listingStatus: true,
  market: true,
  costPrice: true,
  costLines: { select: { label: true, amount: true } },
  orderItems: { where: { order: SOLD_ORDER }, select: { lineTotal: true, quantity: true, order: { select: ORDER_MONEY } } },
} as const;

const STOCK_INCLUDE = {
  expenses: { orderBy: { spentAt: "desc" } },
  receivedFromSale: { select: { id: true, number: true } },
  supplier: { select: { id: true, name: true } },
  payments: { orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }] },
  stockItems: {
    orderBy: { createdAt: "asc" },
    include: {
      outs: { where: { backOn: null }, select: { quantity: true, holder: true } },
      uses: {
        orderBy: { createdAt: "asc" },
        include: {
          gemstone: { select: LISTING },
          jewelry: { select: { ...LISTING, makingCosts: MAKING_LINKS } },
          sale: { select: { id: true, amount: true, costAmount: true, returnedAmount: true, returnedCost: true, currency: true, foreignCurrency: true, exchangeRate: true, expenses: { select: { amount: true } }, receivedLots: { select: { amount: true } } } },
        },
      },
    },
  },
} satisfies Prisma.StockLotInclude;

type LotRow = Prisma.StockLotGetPayload<{ include: typeof STOCK_INCLUDE }>;
type ItemRow = LotRow["stockItems"][number];
type UseRow = ItemRow["uses"][number];

export type StockItemView = ItemRow & { left: number; unitCost: number | null; topPrice: number | null; topFrom: "sale" | "estimate" | null };
export type StockLotView = Omit<LotRow, "stockItems"> & { stockItems: StockItemView[]; result: LotResult };

export interface StockBook {
  lots: StockLotView[];
  lkrPerUsd: number | null;
}

type ListingRow = NonNullable<UseRow["gemstone"]> | NonNullable<UseRow["jewelry"]>;

/** A jewelry piece's part of its making expenses; nothing for a gem. */
const makingOf = (row: ListingRow, to: string, lkrPerUsd: number | null) => ("makingCosts" in row ? makingShare(row.makingCosts, to, lkrPerUsd) : 0);

const ownerKey = (u: { gemstoneId: string | null; jewelryId: string | null; saleId: string | null }) => `${u.gemstoneId ?? ""}|${u.jewelryId ?? ""}|${u.saleId ?? ""}`;
const sameStone = (item: { name: string; unit: string }) => `${item.name.trim().replace(/\s+/g, " ").toLowerCase()}|${item.unit}`;

interface Earning {
  amount: number;
  currency: string;
  /** Rupees for a dollar on the day of this sale, if it was a dollar sale and
   * the admin attached it. */
  rate: number | null;
}
/** Rupees for a dollar on a sale or lot paid in dollars. */
const dollarRate = (deal: { foreignCurrency: string | null; exchangeRate: number | null }) => (deal.foreignCurrency === "USD" ? deal.exchangeRate : null);

/** Everything about every lot, worked out together: a deal can use stones
 * from several lots, so no lot can be understood on its own. */
export function buildStockBook(rows: readonly LotRow[], lkrPerUsd: number | null): StockBook {
  const unitCosts = new Map<string, number | null>();
  for (const lot of rows) {
    const costs = itemCosts({ amount: lot.amount, expenses: lot.expenses, items: lot.stockItems });
    for (const item of lot.stockItems) {
      const cost = costs.get(item.id) ?? null;
      unitCosts.set(item.id, cost === null ? null : cost / item.quantity);
    }
  }

  // Each deal's money, shared between the stones it used.
  const deals = new Map<string, { use: UseRow; item: ItemRow; unitCost: number | null }[]>();
  for (const lot of rows) {
    for (const item of lot.stockItems) {
      // Costs of different lots are only comparable in one currency.
      const raw = unitCosts.get(item.id) ?? null;
      const unitCost = raw === null ? null : convertMoney(raw, lot.currency, "LKR", lkrPerUsd);
      for (const use of item.uses) deals.set(ownerKey(use), [...(deals.get(ownerKey(use)) ?? []), { use, item, unitCost }]);
    }
  }
  const shareOf = new Map<string, number>();
  for (const parts of deals.values()) {
    const shares = dealShares(parts.map((p) => ({ quantity: p.use.quantity, unit: p.item.unit, unitCost: p.unitCost })));
    parts.forEach((p, n) => shareOf.set(p.use.id, shares[n]));
  }

  // The best price each kind of stone has sold for, per piece or carat, in
  // any lot. Jewelry doesn't count: its price is for more than the stone.
  const prices = new Map<string, Earning[]>();
  for (const lot of rows) {
    for (const item of lot.stockItems) {
      for (const use of item.uses) {
        const share = shareOf.get(use.id)! / use.quantity;
        const sold = use.sale
          ? [{ amount: (saleResult(use.sale).money + saleResult(use.sale).stones) * share, currency: use.sale.currency, rate: dollarRate(use.sale) }]
          : (use.gemstone?.orderItems ?? []).map((line) => ({ amount: netLineTotal(line.lineTotal, line.order) * share, currency: line.order.currency, rate: line.order.exchangeRate }));
        prices.set(sameStone(item), [...(prices.get(sameStone(item)) ?? []), ...sold]);
      }
    }
  }

  return {
    lkrPerUsd,
    lots: rows.map((lot) => ({
      ...lot,
      result: lotResult({ ...lot, earnings: lot.stockItems.flatMap((item) => item.uses.flatMap((use) => earningsOf(use, shareOf.get(use.id)!, lkrPerUsd).map((e) => inLotCurrency(e, lot.currency)))) }),
      stockItems: lot.stockItems.map((item) => {
        const sold = (prices.get(sameStone(item)) ?? []).map((p) => convertMoney(p.amount, p.currency, lot.currency, p.rate ?? lkrPerUsd)).filter((v) => v !== null && v > 0) as number[];
        const estimate = item.estimatedValue ?? (lot.stockItems.length === 1 ? lot.estimatedValue : null);
        return {
          ...item,
          left: Math.max(0, item.quantity - item.uses.reduce((n, u) => n + u.quantity, 0)),
          unitCost: unitCosts.get(item.id) ?? null,
          topPrice: sold.length > 0 ? Math.max(...sold) : estimate !== null ? estimate / item.quantity : null,
          topFrom: sold.length > 0 ? ("sale" as const) : estimate !== null ? ("estimate" as const) : null,
        };
      }),
    })),
  };
}

/** At the sale's own rate. Without one it stays in its own currency. */
function inLotCurrency(e: Earning, currency: string): { amount: number; currency: string } {
  const amount = convertMoney(e.amount, e.currency, currency, e.rate);
  return amount === null ? e : { amount, currency };
}

/** What one use brought its lot: its share of the sale, after the sale's own
 * expenses or the listing's other costs (setting, cutting, making...). */
function earningsOf(use: UseRow, share: number, lkrPerUsd: number | null): Earning[] {
  if (use.sale) {
    const r = saleResult(use.sale);
    return [{ amount: (r.money + r.stones - r.expenses) * share, currency: use.sale.currency, rate: dollarRate(use.sale) }];
  }
  const listing = use.gemstone ?? use.jewelry;
  if (!listing) return [];
  const otherCosts = costLinesTotal(listing.costLines);
  return listing.orderItems.map((line) => {
    const making = makingOf(listing, line.order.currency, line.order.exchangeRate ?? lkrPerUsd) ?? 0;
    return { amount: (netLineTotal(line.lineTotal, line.order) - (otherCosts + making) * line.quantity) * share, currency: line.order.currency, rate: line.order.exchangeRate };
  });
}

export async function getStockBook(): Promise<StockBook> {
  const [rows, rates] = await Promise.all([prisma.stockLot.findMany({ orderBy: { number: "desc" }, include: STOCK_INCLUDE }), latestFxRates()]);
  return buildStockBook(rows, rates.get("LKR")?.rate ?? null);
}

// ---------- Taking stones out ----------

export type ListingRef = { gemstoneId: string } | { jewelryId: string };
export type StockOwner = ListingRef | { saleId: string };

const ownedBy = (owner: StockOwner) => (use: { gemstoneId: string | null; jewelryId: string | null; saleId: string | null }) =>
  Object.entries(owner).every(([key, id]) => use[key as "gemstoneId" | "jewelryId" | "saleId"] === id);

/** The stones the form can offer, and the rows `owner` already has. */
export function stockChoices(book: StockBook, owner?: StockOwner): { stock: StockOption[]; sources: SourceRow[] } {
  const stock: StockOption[] = [];
  const sources: SourceRow[] = [];
  for (const lot of book.lots) {
    for (const item of lot.stockItems) {
      const held = owner ? item.uses.filter(ownedBy(owner)).reduce((n, u) => n + u.quantity, 0) : 0;
      if (held > 0) sources.push({ lotId: lot.id, itemId: item.id, quantity: String(held) });
      if (item.left + held <= 0) continue;
      stock.push({
        id: item.id,
        lotId: lot.id,
        lotLabel: `${lotCode(lot.number)} · ${lot.name}`,
        name: item.name,
        unit: item.unit,
        available: item.left + held,
        currency: lot.currency,
        unitCost: item.unitCost,
        costRate: dollarRate(lot),
        topPrice: item.topPrice,
        topFrom: item.topFrom,
      });
    }
  }
  return { stock, sources };
}

export class StockError extends Error {}

type Db = Pick<Prisma.TransactionClient, "stockItem">;

/** Why these stones can't be taken, or null. What `owner` already holds is
 * available to it. */
export async function sourcesProblem(db: Db, sources: readonly StockSource[], owner?: StockOwner): Promise<string | null> {
  if (sources.length === 0) return null;
  const items = await db.stockItem.findMany({
    where: { id: { in: sources.map((s) => s.itemId) } },
    select: { id: true, name: true, unit: true, quantity: true, uses: { select: { quantity: true, gemstoneId: true, jewelryId: true, saleId: true } } },
  });
  for (const source of sources) {
    const item = items.find((i) => i.id === source.itemId);
    if (!item) return "One of the stones chosen is no longer in its lot.";
    const others = owner ? item.uses.filter((u) => !ownedBy(owner)(u)) : item.uses;
    const problem = quantityProblem(item, source.quantity, item.quantity - others.reduce((n, u) => n + u.quantity, 0));
    if (problem) return problem;
  }
  return null;
}

/** Sets what `owner` takes from stock. Locks the items first, so two saves at
 * once can't both take the last stones. Throws StockError. */
export async function replaceStockUses(tx: Prisma.TransactionClient, owner: StockOwner, sources: readonly StockSource[]): Promise<void> {
  if (sources.length > 0) {
    await tx.$queryRaw`SELECT "id" FROM "StockItem" WHERE "id" IN (${Prisma.join(sources.map((s) => s.itemId))}) ORDER BY "id" FOR UPDATE`;
    const problem = await sourcesProblem(tx, sources, owner);
    if (problem) throw new StockError(problem);
  }
  await tx.stockUse.deleteMany({ where: owner });
  if (sources.length > 0) await tx.stockUse.createMany({ data: sources.map((s) => ({ ...owner, ...s })) });
}

// ---------- Cost prices ----------

/** Brings the saved cost price of listings made from stock up to date: their
 * stones' actual cost plus their other costs and (jewelry) making expenses.
 * For one listing, or all that use a lot (after its cost, expenses or
 * contents change). A cost that can't be told is left empty, never
 * understated. Jewelry not made from stock: syncJewelryCosts. */
export async function syncListingCosts(target: ListingRef | { lotId: string }): Promise<void> {
  const book = await getStockBook();
  const listings = new Map<string, { type: "gemstone" | "jewelry"; row: ListingRow; stones: number | null; wanted: boolean }>();
  for (const lot of book.lots) {
    for (const item of lot.stockItems) {
      for (const use of item.uses) {
        const row = use.gemstone ?? use.jewelry;
        if (!row) continue;
        const entry = listings.get(row.id) ?? { type: use.gemstone ? ("gemstone" as const) : ("jewelry" as const), row, stones: 0, wanted: false };
        const cost = item.unitCost === null ? null : convertMoney(item.unitCost * use.quantity, lot.currency, listingCurrency(row.market), dollarRate(lot) ?? book.lkrPerUsd);
        entry.stones = entry.stones === null || cost === null ? null : entry.stones + cost;
        entry.wanted ||= "lotId" in target ? lot.id === target.lotId : ownedBy(target)(use);
        listings.set(row.id, entry);
      }
    }
  }
  for (const { type, row, stones, wanted } of listings.values()) {
    if (!wanted) continue;
    const making = makingOf(row, listingCurrency(row.market), book.lkrPerUsd);
    const costPrice = stones === null || making === null ? null : Math.round((stones + costLinesTotal(row.costLines) + making) * 100) / 100;
    if (costPrice === row.costPrice) continue;
    if (type === "gemstone") await prisma.gemstone.update({ where: { id: row.id }, data: { costPrice } });
    else await prisma.jewelryPiece.update({ where: { id: row.id }, data: { costPrice } });
  }
}
