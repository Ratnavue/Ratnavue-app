import { dealBalance, type Balance } from "@/lib/payments-shared";
import { toDateInput } from "@/lib/trade-shared";

// An expense's balance, for its row in a list: paid in full, or paid in
// parts (TradeExpense.payInParts) with its payments so far. Plain values, so
// it can go to the browser.

export interface ExpensePayment {
  id: string;
  amount: number;
  /** YYYY-MM-DD */
  paidOn: string;
  method: string;
  reference: string | null;
  note: string | null;
  hasFile: boolean;
}

export interface ExpensePay {
  payInParts: boolean;
  /** YYYY-MM-DD, when the rest is due. */
  dueOn: string | null;
  balance: Balance;
  payments: ExpensePayment[];
  /** Only a general or making expense can be owed: not one on a sale, a lot or a tax payment. */
  canOwe: boolean;
}

/** What a query needs to include for expensePay. */
export const EXPENSE_PAYMENTS = {
  orderBy: [{ paidOn: "asc" as const }, { createdAt: "asc" as const }],
  select: { id: true, amount: true, paidOn: true, method: true, reference: true, note: true, fileKey: true },
};

export interface ExpensePayData {
  amount: number;
  currency: string;
  payInParts: boolean;
  dueOn: Date | null;
  saleId?: string | null;
  lotId?: string | null;
  taxPeriod?: string | null;
  payments: { id: string; amount: number; paidOn: Date; method: string; reference: string | null; note: string | null; fileKey: string | null }[];
}

export function expensePay(e: ExpensePayData): ExpensePay {
  return {
    payInParts: e.payInParts,
    dueOn: e.dueOn ? toDateInput(e.dueOn) : null,
    balance: dealBalance({ amount: e.amount, currency: e.currency, foreignAmount: null, foreignCurrency: null, payInParts: e.payInParts, dueOn: e.dueOn, payments: e.payments }),
    payments: e.payments.map((p) => ({ id: p.id, amount: p.amount, paidOn: toDateInput(p.paidOn), method: p.method, reference: p.reference, note: p.note, hasFile: !!p.fileKey })),
    canOwe: !e.saleId && !e.lotId && !e.taxPeriod,
  };
}
