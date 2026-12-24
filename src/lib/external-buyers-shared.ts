// Statuses, colours and formatting for the external buyers pages
// (/admin/external-buyers) and the shared request page (/shared/<token>).
// No server imports: the client forms use these too. The words themselves
// are in messages/*.json (externalBuyers, sharedRequest).

export const REQUEST_STATUSES = ["OPEN", "FULFILLED", "CLOSED"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export const REQUEST_STATUS_STYLES: Record<RequestStatus, string> = {
  OPEN: "bg-sapphire-soft/15 text-sapphire border-sapphire-soft/30",
  FULFILLED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  CLOSED: "bg-charcoal/5 text-charcoal/65 border-charcoal/15",
};

export const SUBMISSION_STATUSES = ["PENDING", "ON_HOLD", "ACCEPTED", "REJECTED"] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];
export const SUBMISSION_STATUS_STYLES: Record<SubmissionStatus, string> = {
  PENDING: "bg-amber-50 text-amber-800 border-amber-200",
  ON_HOLD: "bg-charcoal/5 text-charcoal/75 border-charcoal/15",
  ACCEPTED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  REJECTED: "bg-red-50 text-red-700 border-red-200",
};

export const COMMON_CURRENCIES = ["USD", "EUR", "GBP", "CHF", "AUD", "CAD", "JPY", "CNY", "HKD", "SGD", "AED", "THB", "LKR"];

/** A translator for one namespace that has "pcs" and "ct" keys taking {amount}. */
type UnitT = (key: "pcs" | "ct", values: { amount: string }) => string;

/** Dates, amounts and money the way `locale` writes them. Dates are calendar
 * days stored as midnight UTC, so they're read in UTC. */
export function externalFormatters(locale: string, t: UnitT) {
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const amount = (value: number, unit: string) => t(unit === "CT" ? "ct" : "pcs", { amount: number.format(value) });
  return {
    date: (d: Date) => date.format(d),
    amount,
    money: (value: number, currency: string) => {
      try {
        return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 2 }).format(value);
      } catch {
        return `${currency} ${number.format(value)}`;
      }
    },
    /** "Blue sapphire 5 ct, Oval, VS": what the admin typed, with the amount in this language. */
    item: (item: { variety: string; amount: number; unit: string; shape: string | null; clarity: string | null }) =>
      [`${item.variety} ${amount(item.amount, item.unit)}`, item.shape, item.clarity].filter(Boolean).join(", "),
    list: (parts: string[]) => new Intl.ListFormat(locale, { type: "conjunction" }).format(parts),
  };
}
