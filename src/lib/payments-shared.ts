// What's been paid and what's still owed on private sales and lots — pure,
// safe for client components. Database work is in lib/trade-payments.ts.
//
// A deal is paid in full unless `payInParts` says otherwise, in which case its
// payments are added up. All of it is in the currency the deal was agreed in,
// so a later exchange rate never changes what's owed.

import { ledgerMoney } from "@/lib/trade-shared";

export const PAYMENT_METHODS = { cash: "Cash", bank: "Bank transfer", cheque: "Cheque", card: "Card", mobile: "Mobile wallet", goods: "Goods or exchange", other: "Other" } as const;
export type PaymentMethodKey = keyof typeof PAYMENT_METHODS;
export const PAYMENT_METHOD_KEYS = Object.keys(PAYMENT_METHODS) as PaymentMethodKey[];
export const methodLabel = (key: string) => PAYMENT_METHODS[key as PaymentMethodKey] ?? "Other";

export const SHIPMENT_STAGES = { collecting: "Being collected", shipped: "On its way", customs: "At customs", arrived: "Arrived" } as const;
export type ShipmentStage = keyof typeof SHIPMENT_STAGES;
export const SHIPMENT_STAGE_KEYS = Object.keys(SHIPMENT_STAGES) as ShipmentStage[];
/** The stage's own key when it's a known one, for translation. */
export const stageKey = (key: string | null) => (key && key in SHIPMENT_STAGES ? (key as ShipmentStage) : null);
export const stageLabel = (key: string | null) => (key ? (SHIPMENT_STAGES[key as ShipmentStage] ?? null) : null);
/** Offered as expense types on a lot that was shipped. */
export const IMPORT_COSTS = ["Shipping", "Customs duty", "Import tax", "Clearing agent", "Insurance"];

const cents = (v: number) => Math.round(v * 100) / 100;
const total = (rows: readonly { amount: number }[]) => cents(rows.reduce((n, r) => n + r.amount, 0));
/** Less than this is nothing: float sums of cents never land exactly. */
export const NOTHING = 0.005;

export interface Deal {
  amount: number;
  currency: string;
  foreignAmount: number | null;
  foreignCurrency: string | null;
  payInParts: boolean;
  dueOn: Date | null;
  payments: readonly { amount: number }[];
  returns?: readonly { amount: number }[];
}

export interface Balance {
  currency: string;
  /** The price agreed. */
  total: number;
  /** Taken off it for goods that came back. */
  returned: number;
  paid: number;
  /** Still to be paid. Negative: too much was, so it's to be given back. */
  owed: number;
  state: "paid" | "part" | "unpaid" | "over";
}

export const dealCurrency = (deal: { currency: string; foreignCurrency: string | null }) => deal.foreignCurrency ?? deal.currency;

export function dealBalance(deal: Deal): Balance {
  const agreed = deal.foreignAmount ?? deal.amount;
  const returned = total(deal.returns ?? []);
  const paid = deal.payInParts ? total(deal.payments) : cents(agreed - returned);
  const owed = cents(agreed - returned - paid);
  const state = owed < -NOTHING ? "over" : owed <= NOTHING ? "paid" : paid > NOTHING ? "part" : "unpaid";
  return { currency: dealCurrency(deal), total: agreed, returned, paid, owed: Math.abs(owed) <= NOTHING ? 0 : owed, state };
}

export const BALANCE_LABELS = { paid: "Paid", part: "Part paid", unpaid: "Not paid", over: "To give back" } as const;

/** Rupees and dollars as in the rest of the ledger, others as "EUR 1,200". */
export function dealMoney(amount: number, currency: string): string {
  if (currency === "LKR" || currency === "USD") return ledgerMoney(amount, currency);
  return `${amount < 0 ? "-" : ""}${currency} ${Math.abs(amount).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

/** "Rs 12,000 + $300": different currencies are never added together. */
export function moneyByCurrency(rows: readonly { amount: number; currency: string }[]): string {
  const sums = new Map<string, number>();
  for (const r of rows) sums.set(r.currency, (sums.get(r.currency) ?? 0) + r.amount);
  const parts = [...sums].filter(([, v]) => Math.abs(v) > NOTHING).sort(([a], [b]) => Number(b === "LKR") - Number(a === "LKR") || a.localeCompare(b));
  return parts.map(([currency, v]) => dealMoney(cents(v), currency)).join(" + ") || "Rs 0";
}

/** Where an unpaid deal stands against its due date. `today`: YYYY-MM-DD. */
export function dueStatus(dueOn: Date | null, today: string): { late: boolean; days: number; label: string } | null {
  if (!dueOn) return null;
  const days = Math.round((dueOn.getTime() - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  const count = (n: number) => `${n} day${n === 1 ? "" : "s"}`;
  if (days < 0) return { late: true, days, label: `${count(-days)} late` };
  return { late: false, days, label: days === 0 ? "Due today" : `Due in ${count(days)}` };
}

/** The translation key and count for dueStatus, under admin.ledger.common.due. */
export const dueKey = (due: { days: number }) => (due.days < 0 ? { key: "late", count: -due.days } : due.days === 0 ? { key: "today", count: 0 } : { key: "in", count: due.days });

export const creditNoteCode = (number: number) => `CN-${String(number).padStart(4, "0")}`;

export interface ReturnedStone {
  itemId: string;
  name: string;
  unit: "PCS" | "CT";
  quantity: number;
}
