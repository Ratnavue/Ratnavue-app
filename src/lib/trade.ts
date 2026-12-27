import { prisma } from "@/lib/prisma";
import { groupCostTypes, type CostTypeGroup } from "@/lib/cost-types-shared";
import { latestFxRates } from "@/lib/export-intel/rates";
import { findMatchingAccount } from "@/lib/manual-customers";
import { ORDER_MONEY, SOLD_ORDER, getStockBook, replaceStockUses, stockChoices, type ListingRef } from "@/lib/stock";
import type { StockSource, StockUnit } from "@/lib/stock-shared";
import { dealBalance } from "@/lib/payments-shared";
import { MAKING_LINKS, listingCurrency, makingShare } from "@/lib/making-costs-shared";
import { FOREIGN_CURRENCIES, costLinesTotal, resolveMoney, netLineTotal, type CostLine, type LedgerEntry } from "@/lib/trade-shared";

// The private ledger's database side (see "Private ledger" in
// prisma/schema.prisma). Admin only: every caller checks that first.

/** Told apart by contact details when two share a name. */
export async function getCustomerOptions(): Promise<{ id: string; label: string }[]> {
  const customers = await prisma.manualCustomer.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, email: true, phone: true } });
  return customers.map((c) => ({ id: c.id, label: [c.name, c.phone ?? c.email].filter(Boolean).join(" · ") }));
}

export async function getSupplierOptions(): Promise<{ id: string; label: string }[]> {
  const suppliers = await prisma.supplier.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, role: true, phone: true } });
  return suppliers.map((s) => ({ id: s.id, label: [s.name, s.role ?? s.phone].filter(Boolean).join(" · ") }));
}

/** The admin's cost types, grouped for the dropdowns (see lib/cost-types-shared.ts). */
export async function getExpenseTypes(): Promise<CostTypeGroup[]> {
  const types = await prisma.expenseType.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { name: true, groupName: true } });
  return groupCostTypes(types);
}

/** Rupees for one unit of each foreign currency, from the latest stored
 * rates: a suggestion for the sale form, which takes that day's own. */
export async function getLatestRates(): Promise<Record<string, number>> {
  const perUsd = await latestFxRates();
  const lkr = perUsd.get("LKR")?.rate;
  if (!lkr) return {};
  return Object.fromEntries(FOREIGN_CURRENCIES.flatMap((c) => (perUsd.get(c)?.rate ? [[c, Math.round((lkr / perUsd.get(c)!.rate) * 100) / 100]] : [])));
}

// ---------- Listings: stones used and cost breakdown ----------

/** Everything the gem/jewelry form needs from the ledger. Admin only. */
export async function getListingLedger(listing?: ListingRef) {
  const [book, expenseTypes, costLines, piece] = await Promise.all([
    getStockBook(),
    getExpenseTypes(),
    listing ? prisma.itemCostLine.findMany({ where: listing, orderBy: { sortOrder: "asc" }, select: { label: true, amount: true } }) : [],
    listing && "jewelryId" in listing ? prisma.jewelryPiece.findUnique({ where: { id: listing.jewelryId }, select: { market: true, makingCosts: MAKING_LINKS } }) : null,
  ]);
  // Worked out from the piece's making expenses: shown, never typed in.
  const making = piece && piece.makingCosts.length > 0 ? { total: makingShare(piece.makingCosts, listingCurrency(piece.market), book.lkrPerUsd), count: piece.makingCosts.length } : null;
  return { ...stockChoices(book, listing), lkrPerUsd: book.lkrPerUsd, expenseTypes, costLines, making };
}

/** The same for a new listing, starting from the stones of the "List" button
 * that was pressed: ?item=, or ?lot= when that lot has only one item. */
export async function getNewListingLedger(sp: { lot?: string | string[]; item?: string | string[] }) {
  const ledger = await getListingLedger();
  const inLot = ledger.stock.filter((s) => s.lotId === sp.lot);
  const item = ledger.stock.find((s) => s.id === sp.item) ?? (inLot.length === 1 ? inLot[0] : undefined);
  const lotId = item?.lotId ?? inLot[0]?.lotId;
  return { ...ledger, sources: lotId ? [{ lotId, itemId: item?.id ?? "", quantity: "" }] : [] };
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
  whatsapp?: string | null;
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
  /** In `currency`. Everything else is in rupees. */
  amount: number;
  currency: string;
  exchangeRate: number | null;
  costAmount: number;
  quantity: number | null;
  /** What was sold from stock. */
  sources: StockSource[];
  stones: { name: string; quantity: number | null; unit: StockUnit; amount: number; estimatedValue: number | null; note: string | null }[];
  expenses: { category: string; amount: number; note: string | null }[];
  payment: FirstPayment;
}

/** How a new sale or lot was paid: in full, or `paidNow` with the rest owed. */
export interface FirstPayment {
  payInParts: boolean;
  paidNow: number;
  method: string;
  dueOn: Date | null;
}

/** Those fields for a new sale or lot. Null when more was "paid now" than the
 * price: that's a slip, not a debt. */
export function firstPaymentData(payment: FirstPayment, deal: ReturnType<typeof resolveMoney>, paidOn: Date) {
  if (!payment.payInParts) return { payInParts: false, dueOn: null };
  if (payment.paidNow > dealBalance({ ...deal, payInParts: true, dueOn: null, payments: [] }).owed + 0.005) return null;
  return { payInParts: true, dueOn: payment.dueOn, ...(payment.paidNow > 0 ? { payments: { create: [{ amount: payment.paidNow, paidOn, method: payment.method }] } } : {}) };
}

/** The same for a new expense (in its own currency): in full, or `paidNow`
 * on the day with the rest owed. Null when more was "paid now" than the expense. */
export function expensePaymentData(payment: FirstPayment, amount: number, paidOn: Date) {
  if (!payment.payInParts) return { payInParts: false, dueOn: null };
  if (payment.paidNow > amount + 0.005) return null;
  return { payInParts: true, dueOn: payment.dueOn, ...(payment.paidNow > 0 ? { payments: { create: [{ amount: payment.paidNow, paidOn, method: payment.method }] } } : {}) };
}

/** Records a sale with everything that came with it, all or nothing: the
 * customer (if new), the stones received (each becomes a lot) and expenses. */
export async function createTradeSale(input: TradeSaleInput): Promise<string> {
  const money = resolveMoney(input);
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
        ...money,
        ...firstPaymentData(input.payment, money, input.soldAt),
        ...goodsFields(input),
        expenses: { create: input.expenses.map((e) => ({ ...e, currency: money.currency, spentAt: input.soldAt })) },
        receivedLots: {
          create: input.stones.map(({ quantity, unit, ...lot }) => ({
            ...lot,
            currency: money.currency,
            acquiredAt: input.soldAt,
            ...(quantity ? { stockItems: { create: [{ name: lot.name, quantity, unit }] } } : {}),
          })),
        },
      },
    });
    if (input.kind === "DIRECT") await replaceStockUses(tx, { saleId: sale.id }, input.sources);
    return sale.id;
  });
}

/** Commission sales are of someone else's goods, and a lot carries its own
 * cost — so each rules out the fields that would count a cost twice. */
export function goodsFields(input: { kind: "DIRECT" | "COMMISSION"; sources: readonly StockSource[]; quantity: number | null; costAmount: number }) {
  return { quantity: input.sources.length > 0 && input.kind === "DIRECT" ? null : input.quantity, costAmount: input.kind === "COMMISSION" || input.sources.length > 0 ? 0 : input.costAmount };
}

/** A lot is in use once anything depends on it, or some of it is with someone. */
export async function lotInUse(lotId: string): Promise<boolean> {
  const lot = await prisma.stockLot.findUnique({ where: { id: lotId }, select: { _count: { select: { expenses: true } }, stockItems: { select: { _count: { select: { uses: true, outs: { where: { backOn: null } } } } } } } });
  return !!lot && (lot._count.expenses > 0 || lot.stockItems.some((i) => i._count.uses > 0 || i._count.outs > 0));
}

// ---------- The whole business ----------

const LISTING_COSTS = { costPrice: true, costLines: { select: { label: true, amount: true } }, stockUses: { select: { id: true }, take: 1 } } as const;

/** Every movement of money in a period: store sales, private sales, stock
 * bought, the cost of goods sold that didn't come from a lot, and expenses. */
export async function getLedgerEntries(from: Date, to: Date): Promise<{ entries: LedgerEntry[]; uncosted: number; unrated: { id: string; orderNumber: string }[] }> {
  const range = { gte: from, lte: to };
  const [lines, sales, lots, expenses, returns] = await Promise.all([
    prisma.orderItem.findMany({
      where: { order: { ...SOLD_ORDER, paidAt: range } },
      select: {
        lineTotal: true,
        quantity: true,
        order: { select: { ...ORDER_MONEY, id: true, orderNumber: true, paidAt: true } },
        gemstone: { select: LISTING_COSTS },
        jewelry: { select: { ...LISTING_COSTS, makingCosts: { select: { id: true }, take: 1 } } },
        jewelryVariant: { select: { costPrice: true } },
      },
    }),
    prisma.tradeSale.findMany({ where: { soldAt: range }, select: { soldAt: true, kind: true, amount: true, costAmount: true, currency: true } }),
    // Stones received on a sale weren't paid for with money.
    prisma.stockLot.findMany({ where: { acquiredAt: range, receivedFromSaleId: null }, select: { acquiredAt: true, amount: true, currency: true } }),
    prisma.tradeExpense.findMany({ where: { spentAt: range }, select: { spentAt: true, amount: true, currency: true, category: true, taxPeriod: true } }),
    prisma.tradeReturn.findMany({ where: { returnedOn: range }, select: { returnedOn: true, amount: true, cost: true, sale: { select: { kind: true, currency: true, foreignCurrency: true, exchangeRate: true } } } }),
  ]);

  const entries: LedgerEntry[] = [];
  let uncosted = 0;
  const unrated = new Map<string, string>();
  for (const line of lines) {
    const at = line.order.paidAt!;
    // A dollar order counts in rupees once its day's rate is attached.
    const rate = line.order.currency === "USD" ? line.order.exchangeRate : null;
    const currency = rate ? "LKR" : line.order.currency;
    const toEntry = (amount: number) => amount * (rate ?? 1);
    if (line.order.currency === "USD" && !rate) unrated.set(line.order.id, line.order.orderNumber);
    entries.push({ at, currency, kind: "store", amount: toEntry(netLineTotal(line.lineTotal, line.order)) });
    const listing = line.gemstone ?? line.jewelry;
    // The lots carry the stones' cost, and making expenses were money out the
    // day they were paid: only its other costs are counted here.
    if (listing && (listing.stockUses.length > 0 || (line.jewelry?.makingCosts.length ?? 0) > 0)) {
      const otherCosts = costLinesTotal(listing.costLines);
      if (otherCosts > 0) entries.push({ at, currency, kind: "goods", amount: toEntry(otherCosts * line.quantity) });
      continue;
    }
    const unitCost = line.jewelryVariant?.costPrice ?? listing?.costPrice ?? null;
    if (unitCost == null) uncosted++;
    else entries.push({ at, currency, kind: "goods", amount: toEntry(unitCost * line.quantity) });
  }
  for (const s of sales) {
    entries.push({ at: s.soldAt, currency: s.currency, kind: s.kind === "COMMISSION" ? "commission" : "direct", amount: s.amount });
    if (s.costAmount > 0) entries.push({ at: s.soldAt, currency: s.currency, kind: "goods", amount: s.costAmount });
  }
  for (const r of returns) {
    const { sale } = r;
    const amount = r.amount * (sale.foreignCurrency ? (sale.exchangeRate ?? 0) : 1);
    if (amount > 0) entries.push({ at: r.returnedOn, currency: sale.currency, kind: sale.kind === "COMMISSION" ? "commission" : "direct", amount: -amount });
    if (r.cost > 0) entries.push({ at: r.returnedOn, currency: sale.currency, kind: "goods", amount: -r.cost });
  }
  for (const l of lots) if (l.amount > 0) entries.push({ at: l.acquiredAt, currency: l.currency, kind: "stock", amount: l.amount });
  for (const e of expenses) entries.push({ at: e.spentAt, currency: e.currency, kind: "expense", amount: e.amount, label: e.category, tax: !!e.taxPeriod });
  return { entries, uncosted, unrated: [...unrated].map(([id, orderNumber]) => ({ id, orderNumber })) };
}
