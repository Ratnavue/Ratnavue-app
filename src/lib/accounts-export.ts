import { prisma } from "@/lib/prisma";
import { creditNoteCode, dealBalance, dealCurrency, methodLabel } from "@/lib/payments-shared";
import { ORDER_MONEY, SOLD_ORDER, getStockBook } from "@/lib/stock";
import { getUnsoldStock } from "@/lib/stock-report";
import { SALE_KIND_LABELS, lotCode, netLineTotal, saleCode, saleResult } from "@/lib/trade-shared";
import type { Sheet } from "@/lib/xlsx";

/** The books for a period, as sheets for the accountant. Stock, and what's
 * owed, are as they stand now. Admin only. */
export async function accountsSheets(from: Date, to: Date): Promise<Sheet[]> {
  const range = { gte: from, lte: to };
  const deal = { select: { number: true, currency: true, foreignCurrency: true } } as const;
  const [orders, sales, returns, payments, expenses, book] = await Promise.all([
    prisma.order.findMany({ where: { ...SOLD_ORDER, paidAt: range }, orderBy: { paidAt: "asc" }, select: { ...ORDER_MONEY, orderNumber: true, paidAt: true, market: true, total: true, items: { select: { lineTotal: true, quantity: true, gemstone: { select: { name: true } }, jewelry: { select: { name: true } } } } } }),
    prisma.tradeSale.findMany({ where: { soldAt: range }, orderBy: [{ soldAt: "asc" }, { number: "asc" }], include: { customer: { select: { name: true } }, expenses: { select: { amount: true } }, receivedLots: { select: { amount: true } }, stockUses: { select: { id: true } }, payments: { select: { amount: true } }, returns: { select: { amount: true } } } }),
    prisma.tradeReturn.findMany({ where: { returnedOn: range }, orderBy: { number: "asc" }, include: { sale: deal } }),
    prisma.tradePayment.findMany({ where: { paidOn: range }, orderBy: [{ paidOn: "asc" }, { createdAt: "asc" }], include: { sale: { select: { ...deal.select, customer: { select: { name: true } } } }, lot: { select: { ...deal.select, supplier: { select: { name: true } } } }, expense: { select: { category: true, currency: true, artisan: { select: { name: true } } } } } }),
    prisma.tradeExpense.findMany({ where: { spentAt: range }, orderBy: [{ spentAt: "asc" }, { createdAt: "asc" }], include: { sale: { select: { number: true } }, lot: { select: { number: true } }, artisan: { select: { name: true } }, jewelryLinks: { select: { jewelry: { select: { itemNumber: true } } } } } }),
    getStockBook(),
  ]);
  const unsold = await getUnsoldStock(book);
  const lots = book.lots.filter((l) => l.acquiredAt >= from && l.acquiredAt <= to).reverse();

  return [
    {
      name: "Store sales",
      head: ["Date", "Order", "Store", "Items", "Goods after discounts", "Order total", "Currency", "Exchange rate"],
      rows: orders.map((o) => [o.paidAt, o.orderNumber, o.market === "lk" ? "Sri Lanka" : "International", o.items.map((i) => `${i.quantity} x ${i.gemstone?.name ?? i.jewelry?.name ?? "Item"}`).join(", "), o.items.reduce((n, i) => n + netLineTotal(i.lineTotal, o), 0), o.total, o.currency, o.exchangeRate]),
    },
    {
      name: "Private sales",
      head: ["Date", "Sale", "Type", "What was sold", "Customer", "Amount", "Currency", "Paid in", "Amount in that currency", "Exchange rate", "Returned", "Cost of goods", "Expenses", "Stones received", "Profit", "Still owed", "Owed in"],
      rows: sales.map((s) => {
        const r = saleResult(s);
        const b = dealBalance(s);
        return [s.soldAt, saleCode(s.number), SALE_KIND_LABELS[s.kind], s.description, s.customer?.name, s.amount, s.currency, b.currency, b.total, s.exchangeRate, s.returnedAmount, s.stockUses.length > 0 ? "On the lot" : r.cost, r.expenses, r.stones, s.stockUses.length > 0 ? "On the lot" : r.profit, b.owed, b.currency];
      }),
    },
    {
      name: "Returns",
      head: ["Date", "Credit note", "Sale", "Off the price", "Currency", "Cost returned", "Reason"],
      rows: returns.map((r) => [r.returnedOn, creditNoteCode(r.number), saleCode(r.sale.number), r.amount, dealCurrency(r.sale), r.cost, r.reason]),
    },
    {
      name: "Payments",
      head: ["Date", "For", "Customer or supplier", "Received", "Paid out", "Currency", "Method", "Reference", "Note"],
      rows: payments.map((p) => {
        const received = !!p.sale && p.amount > 0;
        if (p.expense) return [p.paidOn, `Expense: ${p.expense.category}`, p.expense.artisan?.name, null, Math.abs(p.amount), p.expense.currency, methodLabel(p.method), p.reference, p.note];
        const owner = (p.sale ?? p.lot)!;
        return [p.paidOn, p.sale ? saleCode(p.sale.number) : lotCode(owner.number), p.sale?.customer?.name ?? p.lot?.supplier?.name, received ? p.amount : null, received ? null : Math.abs(p.amount), dealCurrency(owner), methodLabel(p.method), p.reference, p.note];
      }),
    },
    {
      name: "Expenses and tax",
      head: ["Date", "Type", "Amount", "Currency", "For", "Paid to", "Jewelry pieces (shared equally)", "Tax period", "Note", "Receipt"],
      rows: expenses.map((e) => [e.spentAt, e.category, e.amount, e.currency, e.sale ? saleCode(e.sale.number) : e.lot ? lotCode(e.lot.number) : e.isMaking || e.jewelryLinks.length > 0 ? "Making" : "General", e.artisan?.name, e.jewelryLinks.map((l) => l.jewelry.itemNumber).join(", ") || null, e.taxPeriod, e.note, e.fileKey ? "Yes" : "No"]),
    },
    {
      name: "Lots",
      head: ["Date", "Lot", "Name", "Supplier", "Received on a sale", "Amount", "Currency", "Paid in", "Amount in that currency", "Exchange rate", "Expenses", "Total cost", "Earned so far", "Profit so far", "Still owed", "Owed in"],
      rows: lots.map((l) => {
        const b = dealBalance(l);
        return [l.acquiredAt, lotCode(l.number), l.name, l.supplier?.name, l.receivedFromSale ? saleCode(l.receivedFromSale.number) : null, l.amount, l.currency, b.currency, b.total, l.exchangeRate, l.result.expenses, l.result.cost, l.result.earned, l.result.profit, b.owed, b.currency];
      }),
    },
    {
      name: "Unsold stock today",
      head: ["Item", "Details", "Cost", "Should bring in", "Currency", "Days in stock"],
      rows: unsold.map((u) => [u.name, u.details, u.cost, u.worth, u.currency, u.days]),
    },
  ];
}
