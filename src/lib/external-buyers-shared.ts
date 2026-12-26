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

export const HEAT_OPTIONS = ["HEATED", "UNHEATED"] as const;

/** A translator for one namespace with "pcs", "ct" and "each" keys taking
 * {amount}, and "heat.HEATED" / "heat.UNHEATED". */
type UnitT = (key: "pcs" | "ct" | "each" | "heat.HEATED" | "heat.UNHEATED", values?: { amount: string }) => string;

interface ItemLike {
  variety: string;
  amount: number;
  unit: string;
  shape: string | null;
  clarity: string | null;
  pieceWeight?: number | null;
  heat?: string | null;
}

/** Dates, amounts and money the way `locale` writes them. Dates are calendar
 * days stored as midnight UTC, so they're read in UTC. */
export function externalFormatters(locale: string, t: UnitT) {
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const amount = (value: number, unit: string) => t(unit === "CT" ? "ct" : "pcs", { amount: number.format(value) });
  /** "2 pcs (~2 ct each)": the amount, with the weight per piece when there is one. */
  const quantity = (item: Pick<ItemLike, "amount" | "unit" | "pieceWeight">) =>
    item.pieceWeight ? `${amount(item.amount, item.unit)} (${t("each", { amount: number.format(item.pieceWeight) })})` : amount(item.amount, item.unit);
  const heat = (value: string | null | undefined) => (value === "HEATED" || value === "UNHEATED" ? t(`heat.${value}`) : null);
  return {
    date: (d: Date) => date.format(d),
    amount,
    quantity,
    heat,
    money: (value: number, currency: string) => {
      try {
        return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 2 }).format(value);
      } catch {
        return `${currency} ${number.format(value)}`;
      }
    },
    /** "Pink sapphire 2 pcs (~2 ct each), Oval, VS, Unheated": what the admin typed, with the amount in this language. */
    item: (item: ItemLike) => [`${item.variety} ${quantity(item)}`, item.shape, item.clarity, heat(item.heat)].filter(Boolean).join(", "),
    list: (parts: string[]) => new Intl.ListFormat(locale, { type: "conjunction" }).format(parts),
  };
}

/** What an attached file is. A PDF is stored with type IMAGE; its .pdf url tells it apart. */
export type ExternalFileKind = "IMAGE" | "VIDEO" | "PDF";
export function externalFileKind(file: { url: string; type: string }): ExternalFileKind {
  if (/\.pdf$/i.test(file.url)) return "PDF";
  return file.type === "VIDEO" ? "VIDEO" : "IMAGE";
}
