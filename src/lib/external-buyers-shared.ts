// Labels and colours for the external buyers pages (/admin/external-buyers).
// No server imports: the client forms use these too.

export const REQUEST_STATUSES = ["OPEN", "FULFILLED", "CLOSED"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = { OPEN: "Open", FULFILLED: "Fulfilled", CLOSED: "Closed" };
export const REQUEST_STATUS_STYLES: Record<RequestStatus, string> = {
  OPEN: "bg-sapphire-soft/15 text-sapphire border-sapphire-soft/30",
  FULFILLED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  CLOSED: "bg-charcoal/5 text-charcoal/65 border-charcoal/15",
};

export const SUBMISSION_STATUSES = ["PENDING", "ON_HOLD", "ACCEPTED", "REJECTED"] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];
export const SUBMISSION_STATUS_LABELS: Record<SubmissionStatus, string> = { PENDING: "Pending", ON_HOLD: "On hold", ACCEPTED: "Accepted", REJECTED: "Rejected" };
export const SUBMISSION_STATUS_STYLES: Record<SubmissionStatus, string> = {
  PENDING: "bg-amber-50 text-amber-800 border-amber-200",
  ON_HOLD: "bg-charcoal/5 text-charcoal/75 border-charcoal/15",
  ACCEPTED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  REJECTED: "bg-red-50 text-red-700 border-red-200",
};

export const COMMON_CURRENCIES = ["USD", "EUR", "GBP", "CHF", "AUD", "CAD", "JPY", "CNY", "HKD", "SGD", "AED", "THB", "LKR"];

/** "2 pcs", "3.5 ct" — amounts are stored to two decimal places. */
export function formatAmount(amount: number, unit: string): string {
  return `${Number(amount.toFixed(2))} ${unit === "CT" ? "ct" : "pcs"}`;
}

/** A budget or price, or "Open budget" when none is set. */
export function formatMoney(amount: number | null, currency: string, empty = "Open budget"): string {
  if (amount == null) return empty;
  return `${currency} ${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

/** The varieties of a request, one line each: "Blue sapphire 5 ct, oval, VS". */
export function describeItem(item: { variety: string; amount: number; unit: string; shape: string | null; clarity: string | null }): string {
  return [`${item.variety} ${formatAmount(item.amount, item.unit)}`, item.shape, item.clarity].filter(Boolean).join(", ");
}
