import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sourcesProblem } from "@/lib/stock";
import { formatQuantity, quantityProblem } from "@/lib/stock-shared";
import { ledgerDate, lotCode, saleCode } from "@/lib/trade-shared";
import { NOTHING, dealBalance, dealMoney, type ReturnedStone } from "@/lib/payments-shared";

// Payments and returns on private sales and lots. Admin only: every caller
// checks that first.

/** Something the admin can put right; the message is shown to them. */
export class TradeError extends Error {}

type Tx = Prisma.TransactionClient;
export type DealRef = { saleId: string } | { lotId: string } | { expenseId: string };

const cents = (v: number) => Math.round(v * 100) / 100;
const SALE_BALANCE = { payments: { select: { amount: true } }, returns: { select: { amount: true } } } as const;

/** The deal, locked so two payments at once can't both settle the balance. */
async function lockDeal(tx: Tx, ref: DealRef) {
  if ("saleId" in ref) {
    await tx.$queryRaw`SELECT "id" FROM "TradeSale" WHERE "id" = ${ref.saleId} FOR UPDATE`;
    return tx.tradeSale.findUnique({ where: { id: ref.saleId }, include: SALE_BALANCE });
  }
  if ("expenseId" in ref) {
    await tx.$queryRaw`SELECT "id" FROM "TradeExpense" WHERE "id" = ${ref.expenseId} FOR UPDATE`;
    const expense = await tx.tradeExpense.findUnique({ where: { id: ref.expenseId }, include: { payments: { select: { amount: true } } } });
    if (expense && (expense.saleId || expense.lotId)) throw new TradeError("An expense on a sale or a lot is paid with that deal.");
    return expense && expenseDeal(expense);
  }
  await tx.$queryRaw`SELECT "id" FROM "StockLot" WHERE "id" = ${ref.lotId} FOR UPDATE`;
  const lot = await tx.stockLot.findUnique({ where: { id: ref.lotId }, include: { payments: { select: { amount: true } } } });
  return lot && { ...lot, returns: [] };
}

/** An expense as a deal: always in its own currency, never with returns. */
export function expenseDeal<E extends { amount: number; currency: string; payInParts: boolean; dueOn: Date | null; payments: readonly { amount: number }[] }>(expense: E) {
  return { ...expense, foreignAmount: null, foreignCurrency: null, returns: [] as { amount: number }[] };
}

export interface PaymentInput {
  amount: number;
  paidOn: Date;
  method: string;
  reference: string | null;
  note: string | null;
  file: { key: string; name: string } | null;
}

/** Records money paid towards what's owed — or, when too much was paid, money
 * given back. Returns it as text ("Rs 5,000") for the activity log. */
export async function addPayment(ref: DealRef, input: PaymentInput): Promise<{ text: string; givenBack: boolean }> {
  return prisma.$transaction(async (tx) => {
    const deal = await lockDeal(tx, ref);
    if (!deal) throw new TradeError("That sale, lot or expense no longer exists.");
    const { owed, currency } = dealBalance(deal);
    if (owed === 0) throw new TradeError("This is already paid in full.");
    if (input.amount > Math.abs(owed) + NOTHING) throw new TradeError(`Only ${dealMoney(Math.abs(owed), currency)} is ${owed > 0 ? "still owed" : "to be given back"}.`);
    const { file, amount, ...rest } = input;
    const givenBack = owed < 0;
    await tx.tradePayment.create({ data: { ...ref, ...rest, amount: givenBack ? -amount : amount, fileKey: file?.key ?? null, fileName: file?.name || null } });
    return { text: dealMoney(amount, currency), givenBack };
  });
}

/** Says a deal isn't paid in full after all (or, with nothing recorded, that
 * it is), and by when the rest is due. */
export async function setPayInParts(ref: DealRef, input: { payInParts: boolean; dueOn: Date | null }): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const deal = await lockDeal(tx, ref);
    if (!deal) throw new TradeError("That sale, lot or expense no longer exists.");
    if (!input.payInParts && (deal.payments.length > 0 || deal.returns.length > 0)) throw new TradeError("Payments are already recorded here. Record the rest as a payment instead.");
    const data = { payInParts: input.payInParts, dueOn: input.payInParts ? input.dueOn : null };
    if ("saleId" in ref) await tx.tradeSale.update({ where: { id: ref.saleId }, data });
    else if ("expenseId" in ref) await tx.tradeExpense.update({ where: { id: ref.expenseId }, data });
    else await tx.stockLot.update({ where: { id: ref.lotId }, data });
  });
}

/**
 * An expense recorded as paid in full that wasn't: from now on only its
 * payments count as paid. What had been paid so far (if anything) is written
 * down as its first payment, so the rest shows as owed.
 */
export async function oweExpense(expenseId: string, input: { paidSoFar: number; paidOn: Date; method: string; dueOn: Date | null }): Promise<{ owed: number; currency: string }> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "TradeExpense" WHERE "id" = ${expenseId} FOR UPDATE`;
    const expense = await tx.tradeExpense.findUnique({ where: { id: expenseId }, select: { amount: true, currency: true, payInParts: true, saleId: true, lotId: true, taxPeriod: true } });
    if (!expense) throw new TradeError("That expense was deleted.");
    if (expense.saleId || expense.lotId) throw new TradeError("An expense on a sale or a lot is paid with that deal.");
    if (expense.taxPeriod) throw new TradeError("A tax payment is paid when it's recorded.");
    if (expense.payInParts) throw new TradeError("This expense is already being paid in parts. Record a payment instead.");
    if (input.paidSoFar > expense.amount + NOTHING) throw new TradeError("That's more than the expense.");
    await tx.tradeExpense.update({ where: { id: expenseId }, data: { payInParts: true, dueOn: input.dueOn } });
    if (input.paidSoFar > 0) await tx.tradePayment.create({ data: { expenseId, amount: cents(input.paidSoFar), paidOn: input.paidOn, method: input.method } });
    return { owed: cents(expense.amount - input.paidSoFar), currency: expense.currency };
  });
}

// ---------- Returns ----------

export interface ReturnInput {
  returnedOn: Date;
  /** Taken off the price, in the sale's own currency. */
  amount: number;
  /** Of the sale's own cost, what came back with the goods. */
  cost: number;
  reason: string | null;
  stones: { itemId: string; quantity: number }[];
  /** Money handed back now. */
  refund: number;
  method: string;
}

/** Keeps a sale's returned totals in step with its returns. */
export function returnedTotals(sale: { exchangeRate: number | null; foreignCurrency: string | null }, returns: readonly { amount: number; cost: number }[]) {
  const sum = (key: "amount" | "cost") => returns.reduce((n, r) => n + r[key], 0);
  return { returnedAmount: cents(sum("amount") * (sale.foreignCurrency ? (sale.exchangeRate ?? 0) : 1)), returnedCost: cents(sum("cost")) };
}

const RETURN_INCLUDE = { payments: true, returns: true, stockUses: { include: { item: { select: { name: true, unit: true } } } } } satisfies Prisma.TradeSaleInclude;

export async function addReturn(saleId: string, input: ReturnInput): Promise<number> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "TradeSale" WHERE "id" = ${saleId} FOR UPDATE`;
    const sale = await tx.tradeSale.findUnique({ where: { id: saleId }, include: RETURN_INCLUDE });
    if (!sale) throw new TradeError("Sale not found.");
    const before = dealBalance(sale);
    const worth = cents(before.total - before.returned);
    if (input.amount > worth + NOTHING) throw new TradeError(`The sale is only worth ${dealMoney(worth, before.currency)}, so no more than that can come off.`);
    if (input.cost > sale.costAmount - sale.returnedCost + NOTHING) throw new TradeError("That's more than the goods on this sale cost you.");
    if (input.amount === 0 && input.cost === 0 && input.stones.length === 0) throw new TradeError("Say what came back, or how much comes off the price.");

    const stones: ReturnedStone[] = [];
    for (const { itemId, quantity } of input.stones) {
      const use = sale.stockUses.find((u) => u.itemId === itemId);
      if (!use) throw new TradeError("Those stones weren't sold on this sale.");
      const problem = quantityProblem(use.item, quantity, use.quantity);
      if (problem) throw new TradeError(use.quantity < quantity ? `Only ${formatQuantity(use.quantity, use.item.unit)} of "${use.item.name}" were sold here.` : problem);
      const left = use.quantity - quantity;
      if (left < 1e-6) await tx.stockUse.delete({ where: { id: use.id } });
      else await tx.stockUse.update({ where: { id: use.id }, data: { quantity: left } });
      stones.push({ itemId, name: use.item.name, unit: use.item.unit, quantity });
    }

    // From here on the money has to be followed, so a sale that was simply
    // "paid in full" gets that payment written down.
    const paidAtSale = !sale.payInParts && worth > NOTHING ? [{ saleId, amount: worth, paidOn: sale.soldAt, method: "other", note: "Paid in full at the sale" }] : [];
    if (paidAtSale.length > 0) await tx.tradePayment.createMany({ data: paidAtSale });
    const after = dealBalance({ ...sale, payInParts: true, payments: [...sale.payments, ...paidAtSale], returns: [...sale.returns, input] });
    const tooMuch = Math.max(0, -after.owed);
    if (input.refund > tooMuch + NOTHING) throw new TradeError(tooMuch === 0 ? "Nothing needs giving back: it comes off what they still owe." : `Only ${dealMoney(tooMuch, after.currency)} needs giving back.`);

    const created = await tx.tradeReturn.create({
      data: {
        saleId,
        returnedOn: input.returnedOn,
        amount: input.amount,
        cost: input.cost,
        reason: input.reason,
        stones: stones as unknown as Prisma.InputJsonValue,
        ...(input.refund > 0 ? { payments: { create: [{ saleId, amount: -input.refund, paidOn: input.returnedOn, method: input.method, note: "Given back for a return" }] } } : {}),
      },
    });
    await tx.tradeSale.update({ where: { id: saleId }, data: { payInParts: true, ...returnedTotals(sale, [...sale.returns, input]) } });
    return created.number;
  });
}

/** Takes a return back off: its stones are sold again, and the money given
 * back for it is forgotten. */
export async function undoReturn(returnId: string): Promise<{ saleId: string; number: number }> {
  return prisma.$transaction(async (tx) => {
    const found = await tx.tradeReturn.findUnique({ where: { id: returnId }, select: { saleId: true } });
    if (!found) throw new TradeError("That return was already removed.");
    const { saleId } = found;
    await tx.$queryRaw`SELECT "id" FROM "TradeSale" WHERE "id" = ${saleId} FOR UPDATE`;
    const sale = await tx.tradeSale.findUniqueOrThrow({ where: { id: saleId }, include: { returns: true, stockUses: true } });
    const gone = sale.returns.find((r) => r.id === returnId);
    if (!gone) throw new TradeError("That return was already removed.");
    const stones = gone.stones as unknown as ReturnedStone[];
    if (stones.length > 0) {
      await tx.$queryRaw`SELECT "id" FROM "StockItem" WHERE "id" IN (${Prisma.join(stones.map((s) => s.itemId))}) ORDER BY "id" FOR UPDATE`;
      const problem = await sourcesProblem(tx, stones);
      if (problem) throw new TradeError(`The stones that came back have been used since. ${problem}`);
      for (const { itemId, quantity } of stones) {
        const use = sale.stockUses.find((u) => u.itemId === itemId);
        if (use) await tx.stockUse.update({ where: { id: use.id }, data: { quantity: use.quantity + quantity } });
        else await tx.stockUse.create({ data: { saleId, itemId, quantity } });
      }
    }
    await tx.tradeReturn.delete({ where: { id: returnId } });
    await tx.tradeSale.update({ where: { id: saleId }, data: returnedTotals(sale, sale.returns.filter((r) => r.id !== returnId)) });
    return { saleId, number: gone.number };
  });
}

// ---------- Who owes what ----------

/** Private sales with money still to come in, or to give back. */
export async function getUnpaidSales() {
  const sales = await prisma.tradeSale.findMany({
    where: { payInParts: true },
    orderBy: [{ soldAt: "asc" }, { number: "asc" }],
    include: { ...SALE_BALANCE, customer: { select: { id: true, name: true, phone: true } } },
  });
  return sales.map((sale) => ({ sale, balance: dealBalance(sale) })).filter((r) => r.balance.owed !== 0);
}

/** Lots not paid for in full yet. */
export async function getUnpaidLots() {
  const lots = await prisma.stockLot.findMany({
    where: { payInParts: true },
    orderBy: [{ acquiredAt: "asc" }, { number: "asc" }],
    include: { payments: { select: { amount: true } }, supplier: { select: { id: true, name: true, phone: true } } },
  });
  return lots.map((lot) => ({ lot, balance: dealBalance(lot) })).filter((r) => r.balance.owed !== 0);
}

/** Expenses not paid in full yet: what's owed to a maker or for a bill. */
export async function getUnpaidExpenses() {
  const expenses = await prisma.tradeExpense.findMany({
    where: { payInParts: true },
    orderBy: [{ spentAt: "asc" }, { createdAt: "asc" }],
    include: { payments: { select: { amount: true } }, artisan: { select: { id: true, name: true, phone: true } } },
  });
  return expenses.map((expense) => ({ expense, balance: dealBalance(expenseDeal(expense)) })).filter((r) => r.balance.owed !== 0);
}

export const toMoney = (rows: readonly { balance: { owed: number; currency: string } }[]) => rows.map((r) => ({ amount: r.balance.owed, currency: r.balance.currency }));

/** The same three lists as rows for OwedList. */
export async function getOwedRows() {
  const [sales, lots, expenses] = await Promise.all([getUnpaidSales(), getUnpaidLots(), getUnpaidExpenses()]);
  const saleRows = sales.map(({ sale, balance }) => ({
    deal: { kind: "sale" as const, id: sale.id, owed: balance.owed, currency: balance.currency },
    href: `/admin/ledger/${sale.id}`,
    title: sale.description,
    details: `${saleCode(sale.number)} · ${ledgerDate(sale.soldAt)} · paid ${dealMoney(balance.paid, balance.currency)} of ${dealMoney(balance.total - balance.returned, balance.currency)}`,
    dueOn: balance.owed > 0 ? sale.dueOn : null,
    who: sale.customer && { name: sale.customer.name, phone: sale.customer.phone, href: `/admin/customers/manual/${sale.customer.id}` },
  }));
  return {
    toMe: saleRows.filter((r) => r.deal.owed > 0),
    toGiveBack: saleRows.filter((r) => r.deal.owed < 0),
    toSuppliers: lots.map(({ lot, balance }) => ({
      deal: { kind: "lot" as const, id: lot.id, owed: balance.owed, currency: balance.currency },
      href: `/admin/lots/${lot.id}`,
      title: lot.name,
      details: `${lotCode(lot.number)} · ${ledgerDate(lot.acquiredAt)} · paid ${dealMoney(balance.paid, balance.currency)} of ${dealMoney(balance.total, balance.currency)}`,
      dueOn: lot.dueOn,
      who: lot.supplier && { name: lot.supplier.name, phone: lot.supplier.phone, href: `/admin/suppliers/${lot.supplier.id}` },
    })),
    toMakers: expenses.map(({ expense, balance }) => ({
      deal: { kind: "expense" as const, id: expense.id, owed: balance.owed, currency: balance.currency },
      href: expense.artisan ? `/admin/makers/${expense.artisan.id}` : expense.isMaking ? "/admin/making-costs" : "/admin/expenses",
      title: [expense.category, expense.note].filter(Boolean).join(" · "),
      details: `${ledgerDate(expense.spentAt)} · paid ${dealMoney(balance.paid, balance.currency)} of ${dealMoney(balance.total, balance.currency)}`,
      dueOn: expense.dueOn,
      who: expense.artisan && { name: expense.artisan.name, phone: expense.artisan.phone, href: `/admin/makers/${expense.artisan.id}` },
    })),
  };
}
