import { convertMoney } from "@/lib/stock-shared";
import { ledgerMoney, type EditableExpense } from "@/lib/trade-shared";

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
  /** `amount`: its set part, or null when it shares the rest. `part`: what
   * it gets either way. */
  pieces: (Option & { amount: number | null; part: number })[];
  edit: EditableExpense;
}

/** Offered beside the admin's own expense types on the making forms. */
export const MAKING_TYPES = ["CAD design", "Casting", "Polishing", "Stone setting", "Plating", "Engraving", "Repair"] as const;

/** Suggestions for what a maker does. Any other can be typed. */
export const ARTISAN_ROLES = ["Jewelry maker", "CAD designer", "Caster", "Polisher", "Stone setter", "Engraver", "Plater"] as const;

/** A piece's links, with what each piece needs to work out its part: every
 * link of each expense, since a set part changes what the others get. */
export const MAKING_LINKS = { select: { jewelryId: true, expense: { select: { amount: true, currency: true, jewelryLinks: { select: { jewelryId: true, amount: true } } } } } } as const;

export interface SharedExpense {
  amount: number;
  currency: string;
  jewelryLinks: readonly { jewelryId: string; amount: number | null }[];
}

const cents = (v: number) => Math.round(v * 100) / 100;
const CENT = 0.005;

/** Each piece's part of `total`: its set amount, or (empty) an equal share
 * of what the set amounts leave. */
export function linkParts(total: number, amounts: readonly (number | null)[]): number[] {
  const set = amounts.reduce<number>((n, a) => n + (a ?? 0), 0);
  const open = amounts.filter((a) => a === null).length;
  const each = open > 0 ? Math.max(0, total - set) / open : 0;
  return amounts.map((a) => cents(a ?? each));
}

/** Why these set amounts can't split `total`, or null. */
export function splitProblem(total: number, amounts: readonly (number | null)[], currency: string): string | null {
  const set = amounts.reduce<number>((n, a) => n + (a ?? 0), 0);
  if (set > total + CENT) return `The amounts set add up to ${ledgerMoney(set, currency)}, more than the total of ${ledgerMoney(total, currency)}.`;
  if (amounts.length > 0 && amounts.every((a) => a !== null) && Math.abs(set - total) > CENT) {
    return `The amounts add up to ${ledgerMoney(set, currency)}, not the total of ${ledgerMoney(total, currency)}. Leave one empty to take what's left.`;
  }
  return null;
}

/** A piece's part of all its making expenses, in `to`. Null when one is in
 * the other currency and there's no rate to convert it: a cost that can't be
 * told is left empty, never understated. */
export function makingShare(links: readonly { jewelryId: string; expense: SharedExpense }[], to: string, lkrPerUsd: number | null): number | null {
  let total = 0;
  for (const { jewelryId, expense } of links) {
    const parts = linkParts(expense.amount, expense.jewelryLinks.map((l) => l.amount));
    const part = convertMoney(parts[expense.jewelryLinks.findIndex((l) => l.jewelryId === jewelryId)] ?? 0, expense.currency, to, lkrPerUsd);
    if (part === null) return null;
    total += part;
  }
  return cents(total);
}

/** The currency a piece's prices and cost are in. */
export const listingCurrency = (market: string): "LKR" | "USD" => (market === "lk" ? "LKR" : "USD");

/** The admin's types first, then the usual making ones they don't have. */
export function makingTypeOptions(types: readonly string[]): string[] {
  const have = new Set(types.map((t) => t.toLowerCase()));
  return [...types, ...MAKING_TYPES.filter((t) => !have.has(t.toLowerCase()))];
}
