import type { ExpensePay } from "@/lib/expense-pay";
// The private ledger's arithmetic and labels — pure, safe for client
// components. Database work is in lib/trade.ts.
//
// How money is counted, everywhere in the ledger:
//  - Currencies are never added together. A foreign sale is turned into
//    rupees at the rate the admin attached for that day, never a guessed one;
//    a store order without one stays in dollars. So is a lot bought abroad.
//  - A lot carries the cost of its stones. So selling stones from a lot, on
//    their own or in a store listing, never counts that cost again: only the
//    listing's other costs (setting, cutting...).
//  - A sale counts in full on its own day, whether or not it's been paid yet;
//    what's still owed is kept apart (lib/payments-shared.ts). Goods brought
//    back come off on the day they did.
//  - Stones received on a sale count at the value agreed for them: earnings
//    on that sale, and the cost of the lot they became. With no value (0)
//    whatever they later sell for is all profit.

export type Currency = "LKR" | "USD";

export function asCurrency(value: string): Currency {
  return value === "USD" ? "USD" : "LKR";
}

/** What a private sale or a lot can be paid in besides rupees. */
export const FOREIGN_CURRENCIES = ["USD", "EUR", "GBP", "AUD", "CAD", "CHF", "SGD", "AED", "INR", "THB", "JPY", "CNY", "HKD"] as const;
export type ForeignCurrency = (typeof FOREIGN_CURRENCIES)[number];

/** The money fields of a sale or lot: foreign money is kept as it was paid, and
 * counted as the rupees it came to. */
export function resolveMoney(input: { amount: number; currency: string; exchangeRate: number | null }) {
  if (input.currency === "LKR") return { amount: input.amount, currency: "LKR" as const, foreignAmount: null, foreignCurrency: null, exchangeRate: null };
  return { amount: cents(input.amount * (input.exchangeRate ?? 0)), currency: "LKR" as const, foreignAmount: input.amount, foreignCurrency: input.currency, exchangeRate: input.exchangeRate };
}

/** "USD 1,000 at Rs 332.5", or null for a sale in rupees. */
export function foreignNote(sale: { foreignAmount: number | null; foreignCurrency: string | null; exchangeRate: number | null }): string | null {
  if (sale.foreignAmount === null || !sale.foreignCurrency || !sale.exchangeRate) return null;
  return `${sale.foreignCurrency} ${sale.foreignAmount.toLocaleString("en-US", { maximumFractionDigits: 2 })} at Rs ${sale.exchangeRate.toLocaleString("en-US", { maximumFractionDigits: 4 })}`;
}

export const saleCode = (number: number) => `PS-${String(number).padStart(4, "0")}`;
export const lotCode = (number: number) => `LOT-${String(number).padStart(4, "0")}`;

export const SALE_KIND_LABELS = { DIRECT: "Own goods", COMMISSION: "Commission" } as const;

const cents = (value: number) => Math.round(value * 100) / 100;
const total = (rows: readonly { amount: number }[]) => cents(rows.reduce((sum, r) => sum + r.amount, 0));

/** "-Rs 1,200" rather than "Rs -1,200". */
export function ledgerMoney(amount: number, currency: string): string {
  const abs = Math.abs(amount);
  const text = currency === "USD" ? `$${abs.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : `Rs ${Math.round(abs).toLocaleString("en-US")}`;
  return amount < 0 && text !== "Rs 0" ? `-${text}` : text;
}

/** English keeps the day-month-year order; other languages use their own. */
export const dateTag = (locale?: string) => (!locale || locale === "en" ? "en-GB" : locale);

// Ledger dates are calendar days, stored as midnight UTC.
export function ledgerDate(d: Date, locale?: string): string {
  return d.toLocaleDateString(dateTag(locale), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
export const toDateInput = (d: Date) => d.toISOString().slice(0, 10);
export const todayInColombo = (now = new Date()) => now.toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });

// ---------- Lists of expenses ----------

export interface ExpenseRow {
  id: string;
  category: string;
  amount: number;
  currency: string;
  date: string;
  note: string | null;
  /** What it was for, when the list mixes several. */
  owner?: string;
  hasFile: boolean;
  edit: EditableExpense;
  /** Its balance, where the list shows it (general and making expenses). */
  pay?: ExpensePay;
}

/** What the edit form starts from. */
export interface EditableExpense {
  id: string;
  category: string;
  amount: number;
  currency: string;
  /** YYYY-MM-DD */
  spentOn: string;
  note: string | null;
  /** Set on a tax payment, which must keep one. */
  taxPeriod: string | null;
  /** On a sale or a lot: in that deal's currency, not changed here. */
  currencyFixed: boolean;
  artisanId: string | null;
}

type ExpenseData = { id: string; category: string; amount: number; currency: string; spentAt: Date; note: string | null; taxPeriod: string | null; fileKey: string | null; saleId?: string | null; lotId?: string | null; artisanId?: string | null };

export function editableExpense(e: ExpenseData): EditableExpense {
  return { id: e.id, category: e.category, amount: e.amount, currency: e.currency, spentOn: toDateInput(e.spentAt), note: e.note, taxPeriod: e.taxPeriod, currencyFixed: !!(e.saleId || e.lotId), artisanId: e.artisanId ?? null };
}

/** An expense from the database as a row here. */
export function expenseRow(e: ExpenseData, owner?: string): ExpenseRow {
  return { id: e.id, category: e.category, amount: e.amount, currency: e.currency, date: ledgerDate(e.spentAt), note: [e.taxPeriod, e.note].filter(Boolean).join(" · ") || null, hasFile: !!e.fileKey, owner, edit: editableExpense(e) };
}

// ---------- Cost breakdown ----------

export interface CostLine {
  label: string;
  amount: number;
}

export function costLinesTotal(lines: readonly CostLine[]): number {
  return total(lines);
}

/** Reads the cost form field. Null when the field wasn't sent at all (leave
 * what's saved alone); blank rows are dropped; bad ones are an error. */
export function parseCostLines(raw: unknown): { ok: true; lines: CostLine[] | null } | { ok: false; error: string } {
  if (typeof raw !== "string") return { ok: true, lines: null };
  const bad = { ok: false as const, error: "Check the cost breakdown: every line needs a name and an amount." };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw || "[]");
  } catch {
    return bad;
  }
  if (!Array.isArray(parsed) || parsed.length > 50) return bad;
  const lines: CostLine[] = [];
  for (const row of parsed) {
    const label = String(row?.label ?? "").trim().slice(0, 80);
    const amountText = String(row?.amount ?? "").trim();
    if (!label && !amountText) continue;
    const amount = Number(amountText);
    if (!label || !amountText || !Number.isFinite(amount) || amount < 0) return bad;
    lines.push({ label, amount: cents(amount) });
  }
  return { ok: true, lines };
}

// ---------- One sale ----------

export interface SaleFigures {
  amount: number;
  costAmount: number;
  /** Taken off for goods brought back, and what of their cost came with them. */
  returnedAmount?: number;
  returnedCost?: number;
  receivedLots: readonly { amount: number }[];
  expenses: readonly { amount: number }[];
}

export function saleResult(sale: SaleFigures) {
  const stones = total(sale.receivedLots);
  const expenses = total(sale.expenses);
  const money = cents(sale.amount - (sale.returnedAmount ?? 0));
  const cost = cents(sale.costAmount - (sale.returnedCost ?? 0));
  return { money, cost, stones, expenses, profit: cents(money + stones - cost - expenses) };
}

// ---------- One lot ----------

export interface LotResult {
  purchase: number;
  expenses: number;
  cost: number;
  earned: number;
  profit: number;
  /** Earnings in the other currency, not part of `earned`/`profit`. */
  otherEarned: { currency: string; amount: number } | null;
}

/** `earnings`: what each sale of its stones brought in (lib/stock.ts). */
export function lotResult(lot: { amount: number; currency: string; expenses: readonly { amount: number }[]; earnings: readonly { amount: number; currency: string }[] }): LotResult {
  const expenses = total(lot.expenses);
  const cost = cents(lot.amount + expenses);
  const earned = total(lot.earnings.filter((e) => e.currency === lot.currency));
  const other = total(lot.earnings.filter((e) => e.currency !== lot.currency));
  return {
    purchase: lot.amount,
    expenses,
    cost,
    earned,
    profit: cents(earned - cost),
    otherEarned: other !== 0 ? { currency: lot.currency === "LKR" ? "USD" : "LKR", amount: other } : null,
  };
}

/** What a line of a store order really brought in: its share of the goods
 * total after the order's discounts. Shipping, tax and fees aren't earnings. */
export function netLineTotal(
  lineTotal: number,
  order: { subtotal: number; discountAmount: number; birthdayDiscountAmount: number; bundleDiscountAmount: number; pointsDiscountAmount: number },
): number {
  if (order.subtotal <= 0) return 0;
  const discounts = order.discountAmount + order.birthdayDiscountAmount + order.bundleDiscountAmount + order.pointsDiscountAmount;
  return cents(lineTotal * Math.max(0, 1 - discounts / order.subtotal));
}

// ---------- The whole business ----------

export type EntryKind = "store" | "direct" | "commission" | "stock" | "goods" | "expense";

/** One movement of money. `label` is the expense type, for "expense". */
export interface LedgerEntry {
  at: Date;
  kind: EntryKind;
  amount: number;
  currency: string;
  label?: string;
  /** An expense that is a tax payment (counted under "Tax", not its type's group). */
  tax?: boolean;
}

const MONEY_IN: readonly EntryKind[] = ["store", "direct", "commission"];

export interface Totals {
  store: number;
  direct: number;
  commission: number;
  stock: number;
  goods: number;
  expense: number;
  moneyIn: number;
  moneyOut: number;
  net: number;
}

export function sumEntries(entries: readonly LedgerEntry[]): Totals {
  const t: Totals = { store: 0, direct: 0, commission: 0, stock: 0, goods: 0, expense: 0, moneyIn: 0, moneyOut: 0, net: 0 };
  for (const e of entries) {
    t[e.kind] += e.amount;
    if (MONEY_IN.includes(e.kind)) t.moneyIn += e.amount;
    else t.moneyOut += e.amount;
  }
  t.net = t.moneyIn - t.moneyOut;
  for (const key of Object.keys(t) as (keyof Totals)[]) t[key] = cents(t[key]);
  return t;
}

/** Totals per calendar month ("2026-12"), one per month of the range, empty months included. */
export function monthlyTotals(entries: readonly LedgerEntry[], from: Date, to: Date, locale?: string): (Totals & { month: string; label: string })[] {
  const out: (Totals & { month: string; label: string })[] = [];
  const cursor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1));
  while (cursor <= to) {
    const month = cursor.toISOString().slice(0, 7);
    out.push({
      month,
      label: cursor.toLocaleDateString(dateTag(locale), { month: "short", year: "2-digit", timeZone: "UTC" }),
      ...sumEntries(entries.filter((e) => e.at.toISOString().slice(0, 7) === month)),
    });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return out;
}

/** Expenses by type, largest first. */
export function expensesByType(entries: readonly { label?: string; amount: number }[]): { label: string; value: number }[] {
  const byLabel = new Map<string, number>();
  for (const e of entries) byLabel.set(e.label ?? "Other", (byLabel.get(e.label ?? "Other") ?? 0) + e.amount);
  return [...byLabel].map(([label, value]) => ({ label, value: cents(value) })).sort((a, b) => b.value - a.value);
}

// ---------- Choosing a period ----------

const DAY = /^\d{4}-\d{2}-\d{2}$/;
// Limits that keep a mistyped year from producing centuries of months.
const EARLIEST = "2015-01-01";
const LATEST = "2100-01-01";

/** First day of the month `n` months before the one `day` is in. */
function monthStart(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  return toDateInput(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - n, 1)));
}

export const periodPresets = (today: string) => [
  { key: "thisMonth", label: "This month", from: monthStart(today, 0), to: today },
  { key: "last3", label: "Last 3 months", from: monthStart(today, 2), to: today },
  { key: "last6", label: "Last 6 months", from: monthStart(today, 5), to: today },
  { key: "last12", label: "Last 12 months", from: monthStart(today, 11), to: today },
  { key: "thisYear", label: "This year", from: `${today.slice(0, 4)}-01-01`, to: today },
];

/** The ?from=&to= days (last 6 months by default), whole days inclusive. */
export function parsePeriod(sp: { from?: string | string[]; to?: string | string[] }, today: string) {
  const read = (v: string | string[] | undefined) => {
    if (typeof v !== "string" || !DAY.test(v) || Number.isNaN(Date.parse(v))) return null;
    return v < EARLIEST ? EARLIEST : v > LATEST ? LATEST : v;
  };
  let from = read(sp.from) ?? monthStart(today, 5);
  let to = read(sp.to) ?? today;
  if (from > to) [from, to] = [to, from];
  return { from, to, fromDate: new Date(`${from}T00:00:00Z`), toDate: new Date(`${to}T23:59:59.999Z`) };
}
