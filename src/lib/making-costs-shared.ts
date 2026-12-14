import { convertMoney } from "@/lib/stock-shared";

// Making expenses (CAD design, casting, polishing...) and the jewelry pieces
// they're shared between. See ExpenseJewelryLink in prisma/schema.prisma.

export type Option = { id: string; label: string };

/** A making expense in a list, with the pieces sharing it. */
export interface MakingExpenseRow {
  id: string;
  category: string;
  amount: number;
  currency: string;
  date: string;
  note: string | null;
  hasFile: boolean;
  artisan: Option | null;
  pieces: Option[];
}

/** Offered beside the admin's own expense types on the making forms. */
export const MAKING_TYPES = ["CAD design", "Casting", "Polishing", "Stone setting", "Plating", "Engraving", "Repair"] as const;

/** Suggestions for what a maker does. Any other can be typed. */
export const ARTISAN_ROLES = ["Jewelry maker", "CAD designer", "Caster", "Polisher", "Stone setter", "Engraver", "Plater"] as const;

/** A piece's links, with what each piece needs to work out its part. */
export const MAKING_LINKS = { select: { expense: { select: { amount: true, currency: true, _count: { select: { jewelryLinks: true } } } } } } as const;

export interface SharedExpense {
  amount: number;
  currency: string;
  _count: { jewelryLinks: number };
}

/** One piece's part of an expense shared equally between `pieces`. */
export const sharePart = (amount: number, pieces: number) => Math.round((amount / Math.max(1, pieces)) * 100) / 100;

/** A piece's part of all its making expenses, in `to`. Null when one is in
 * the other currency and there's no rate to convert it: a cost that can't be
 * told is left empty, never understated. */
export function makingShare(links: readonly { expense: SharedExpense }[], to: string, lkrPerUsd: number | null): number | null {
  let total = 0;
  for (const { expense } of links) {
    const part = convertMoney(expense.amount / Math.max(1, expense._count.jewelryLinks), expense.currency, to, lkrPerUsd);
    if (part === null) return null;
    total += part;
  }
  return Math.round(total * 100) / 100;
}

/** The currency a piece's prices and cost are in. */
export const listingCurrency = (market: string): "LKR" | "USD" => (market === "lk" ? "LKR" : "USD");

/** The admin's types first, then the usual making ones they don't have. */
export function makingTypeOptions(types: readonly string[]): string[] {
  const have = new Set(types.map((t) => t.toLowerCase()));
  return [...types, ...MAKING_TYPES.filter((t) => !have.has(t.toLowerCase()))];
}
