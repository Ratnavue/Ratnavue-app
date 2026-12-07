import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { findMatchingAccount } from "@/lib/manual-customers";
import { lotCode, lotResult, netLineTotal, type CostLine, type LedgerEntry, type LotResult } from "@/lib/trade-shared";

// The private ledger's database side (see "Private ledger" in
// prisma/schema.prisma). Admin only: every caller checks that first.

const SOLD_ORDER: Prisma.OrderWhereInput = { status: { in: ["PAID", "SHIPPED", "DELIVERED"] }, paidAt: { not: null } };

const ORDER_MONEY = {
  currency: true,
  subtotal: true,
  discountAmount: true,
  birthdayDiscountAmount: true,
  bundleDiscountAmount: true,
  pointsDiscountAmount: true,
} as const;

const SOLD_LINES = {
  where: { order: SOLD_ORDER },
  select: { lineTotal: true, order: { select: ORDER_MONEY } },
} as const;

const LISTING = {
  id: true,
  name: true,
  itemNumber: true,
  stockStatus: true,
  listingStatus: true,
  market: true,
  orderItems: SOLD_LINES,
} as const;

const SALE_FIGURES = {
  expenses: { select: { amount: true } },
  receivedLots: { select: { amount: true } },
} as const;

export const LOT_INCLUDE = {
  expenses: { orderBy: { spentAt: "desc" } },
  receivedFromSale: { select: { id: true, number: true } },
  items: { orderBy: { createdAt: "asc" }, include: { gemstone: { select: { ...LISTING, isLot: true, stoneCount: true } }, jewelry: { select: LISTING } } },
  sales: { orderBy: { soldAt: "desc" }, include: { ...SALE_FIGURES, customer: { select: { id: true, name: true } } } },
} satisfies Prisma.StockLotInclude;

export type LotWithDetails = Prisma.StockLotGetPayload<{ include: typeof LOT_INCLUDE }>;

export function resultOfLot(lot: LotWithDetails): LotResult {
  return lotResult({
    ...lot,
    // A listing that is itself a lot covers several pieces: all of them, when
    // it doesn't say how many.
    listed: lot.items.reduce((n, { gemstone }) => n + (gemstone?.isLot ? (gemstone.stoneCount ?? Infinity) : 1), 0),
    storeSales: lot.items.flatMap((item) =>
      (item.gemstone ?? item.jewelry)?.orderItems.map((line) => ({ amount: netLineTotal(line.lineTotal, line.order), currency: line.order.currency })) ?? [],
    ),
  });
}

export async function getLotOptions(): Promise<{ id: string; label: string }[]> {
  const lots = await prisma.stockLot.findMany({ orderBy: { number: "desc" }, select: { id: true, number: true, name: true } });
  return lots.map((l) => ({ id: l.id, label: `${lotCode(l.number)} · ${l.name}` }));
}

/** Told apart by contact details when two share a name. */
export async function getCustomerOptions(): Promise<{ id: string; label: string }[]> {
  const customers = await prisma.manualCustomer.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, email: true, phone: true } });
  return customers.map((c) => ({ id: c.id, label: [c.name, c.phone ?? c.email].filter(Boolean).join(" · ") }));
}

export async function getExpenseTypes(): Promise<string[]> {
  const types = await prisma.expenseType.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { name: true } });
  return types.map((t) => t.name);
}

// ---------- Listings: lot and cost breakdown ----------

export type ListingRef = { gemstoneId: string } | { jewelryId: string };

/** Everything the gem/jewelry form needs from the ledger. Admin only. */
export async function getListingLedger(listing?: ListingRef) {
  const [lots, expenseTypes, item, costLines] = await Promise.all([
    getLotOptions(),
    getExpenseTypes(),
    listing ? prisma.lotItem.findFirst({ where: listing, select: { lotId: true } }) : null,
    listing ? prisma.itemCostLine.findMany({ where: listing, orderBy: { sortOrder: "asc" }, select: { label: true, amount: true } }) : [],
  ]);
  return { lots, expenseTypes, lotId: item?.lotId ?? "", costLines };
}

/** Maps a listing to a lot, or to none (""). An unknown lot is ignored. */
export async function setListingLot(listing: ListingRef, lotId: string): Promise<void> {
  if (lotId && !(await prisma.stockLot.findUnique({ where: { id: lotId }, select: { id: true } }))) return;
  await prisma.$transaction(async (tx) => {
    const current = await tx.lotItem.findFirst({ where: listing, select: { id: true, lotId: true } });
    if (current?.lotId === (lotId || undefined)) return;
    if (current) await tx.lotItem.delete({ where: { id: current.id } });
    if (lotId) await tx.lotItem.create({ data: { ...listing, lotId } });
  });
}

export async function replaceCostLines(listing: ListingRef, lines: readonly CostLine[]): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.itemCostLine.deleteMany({ where: listing });
    if (lines.length > 0) await tx.itemCostLine.createMany({ data: lines.map((line, sortOrder) => ({ ...listing, ...line, sortOrder })) });
  });
}

// ---------- Recording a sale ----------

export interface NewCustomerInput {
  name: string;
  email: string | null;
  phone: string | null;
  note: string | null;
}

export async function manualCustomerData(input: NewCustomerInput) {
  const userId = await findMatchingAccount(input);
  return { ...input, userId, linkedAt: userId ? new Date() : null };
}

export interface TradeSaleInput {
  kind: "DIRECT" | "COMMISSION";
  soldAt: Date;
  description: string;
  note: string | null;
  customerId: string | null;
  newCustomer: NewCustomerInput | null;
  amount: number;
  currency: "LKR" | "USD";
  costAmount: number;
  lotId: string | null;
  quantity: number | null;
  stones: { name: string; quantity: number | null; amount: number; estimatedValue: number | null; note: string | null }[];
  expenses: { category: string; amount: number; note: string | null }[];
}

/** Records a sale with everything that came with it, all or nothing: the
 * customer (if new), the stones received (each becomes a lot) and expenses. */
export async function createTradeSale(input: TradeSaleInput): Promise<string> {
  const customer = input.newCustomer ? await manualCustomerData(input.newCustomer) : null;
  return prisma.$transaction(async (tx) => {
    const customerId = customer ? (await tx.manualCustomer.create({ data: customer })).id : input.customerId;
    const sale = await tx.tradeSale.create({
      data: {
        kind: input.kind,
        soldAt: input.soldAt,
        description: input.description,
        note: input.note,
        customerId,
        amount: input.amount,
        currency: input.currency,
        ...goodsFields(input),
        expenses: { create: input.expenses.map((e) => ({ ...e, currency: input.currency, spentAt: input.soldAt })) },
        receivedLots: { create: input.stones.map((s) => ({ ...s, currency: input.currency, acquiredAt: input.soldAt })) },
      },
    });
    return sale.id;
  });
}

/** Commission sales are of someone else's goods, and a lot carries its own
 * cost — so each rules out the fields that would count a cost twice. */
export function goodsFields(input: { kind: "DIRECT" | "COMMISSION"; lotId: string | null; quantity: number | null; costAmount: number }) {
  if (input.kind === "COMMISSION") return { lotId: null, quantity: input.quantity, costAmount: 0 };
  return { lotId: input.lotId, quantity: input.quantity, costAmount: input.lotId ? 0 : input.costAmount };
}

/** A lot is in use once anything depends on it. */
export async function lotInUse(lotId: string): Promise<boolean> {
  const lot = await prisma.stockLot.findUnique({ where: { id: lotId }, select: { _count: { select: { items: true, sales: true, expenses: true } } } });
  return !!lot && lot._count.items + lot._count.sales + lot._count.expenses > 0;
}

// ---------- The whole business ----------

/** Every movement of money in a period: store sales, private sales, stock
 * bought, the cost of goods sold that didn't come from a lot, and expenses. */
export async function getLedgerEntries(from: Date, to: Date): Promise<{ entries: LedgerEntry[]; uncosted: number }> {
  const range = { gte: from, lte: to };
  const [lines, sales, lots, expenses] = await Promise.all([
    prisma.orderItem.findMany({
      where: { order: { ...SOLD_ORDER, paidAt: range } },
      select: {
        lineTotal: true,
        quantity: true,
        order: { select: { ...ORDER_MONEY, paidAt: true } },
        gemstone: { select: { costPrice: true, lotItem: { select: { id: true } } } },
        jewelry: { select: { costPrice: true, lotItem: { select: { id: true } } } },
        jewelryVariant: { select: { costPrice: true } },
      },
    }),
    prisma.tradeSale.findMany({ where: { soldAt: range }, select: { soldAt: true, kind: true, amount: true, costAmount: true, currency: true } }),
    // Stones received on a sale weren't paid for with money.
    prisma.stockLot.findMany({ where: { acquiredAt: range, receivedFromSaleId: null }, select: { acquiredAt: true, amount: true, currency: true } }),
    prisma.tradeExpense.findMany({ where: { spentAt: range }, select: { spentAt: true, amount: true, currency: true, category: true } }),
  ]);

  const entries: LedgerEntry[] = [];
  let uncosted = 0;
  for (const line of lines) {
    const at = line.order.paidAt!;
    const currency = line.order.currency;
    entries.push({ at, currency, kind: "store", amount: netLineTotal(line.lineTotal, line.order) });
    const listing = line.gemstone ?? line.jewelry;
    if (listing?.lotItem) continue;
    const unitCost = line.jewelryVariant?.costPrice ?? listing?.costPrice ?? null;
    if (unitCost == null) uncosted++;
    else entries.push({ at, currency, kind: "goods", amount: unitCost * line.quantity });
  }
  for (const s of sales) {
    entries.push({ at: s.soldAt, currency: s.currency, kind: s.kind === "COMMISSION" ? "commission" : "direct", amount: s.amount });
    if (s.costAmount > 0) entries.push({ at: s.soldAt, currency: s.currency, kind: "goods", amount: s.costAmount });
  }
  for (const l of lots) if (l.amount > 0) entries.push({ at: l.acquiredAt, currency: l.currency, kind: "stock", amount: l.amount });
  for (const e of expenses) entries.push({ at: e.spentAt, currency: e.currency, kind: "expense", amount: e.amount, label: e.category });
  return { entries, uncosted };
}
