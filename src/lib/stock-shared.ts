// What a lot contains, what its stones cost and where they went — pure, safe
// for client components. Database work is in lib/stock.ts.
//
//  - Actual cost: the item's part of what the lot cost, its expenses included.
//  - Predicted cost: the same stones at the best price they've sold for, i.e.
//    what's given up by using them instead of selling them. With no sale yet,
//    the admin's own estimate.

export type StockUnit = "PCS" | "CT";
type Currency = "LKR" | "USD";

const EPSILON = 1e-6;
const cents = (v: number) => Math.round(v * 100) / 100;
const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

export function formatQuantity(quantity: number, unit: StockUnit): string {
  return `${quantity.toLocaleString("en-US", { maximumFractionDigits: 3 })} ${unit === "CT" ? "ct" : "pcs"}`;
}

/** "14 pcs · 80 ct", or "None". */
export function formatQuantities(rows: readonly { quantity: number; unit: StockUnit }[]): string {
  const text = (["PCS", "CT"] as const)
    .map((unit) => ({ unit, quantity: sum(rows.filter((r) => r.unit === unit).map((r) => r.quantity)) }))
    .filter((r) => r.quantity > EPSILON)
    .map((r) => formatQuantity(r.quantity, r.unit));
  return text.join(" · ") || "None";
}

export function convertMoney(amount: number, from: string, to: string, lkrPerUsd: number | null): number | null {
  if (from === to) return amount;
  if (!lkrPerUsd) return null;
  return to === "USD" ? amount / lkrPerUsd : amount * lkrPerUsd;
}

// ---------- Cost of each item in a lot ----------

export interface CostedItem {
  id: string;
  unit: StockUnit;
  quantity: number;
  cost: number | null;
  estimatedValue: number | null;
}

/** How to share one amount between items: by what they're thought to be
 * worth, or else by quantity. Null when neither can be compared. */
function weights(items: readonly CostedItem[]): number[] | null {
  const by = (values: number[]) => values.map((v) => v / sum(values));
  if (items.length === 1) return [1];
  if (items.every((i) => (i.estimatedValue ?? 0) > 0)) return by(items.map((i) => i.estimatedValue!));
  if (items.every((i) => i.unit === items[0].unit)) return by(items.map((i) => i.quantity));
  return null;
}

/** What all of each item cost, in the lot's currency. Null when it can't be
 * told (pieces and carats mixed, with neither costs nor estimates). */
export function itemCosts(lot: { amount: number; expenses: readonly { amount: number }[]; items: readonly CostedItem[] }): Map<string, number | null> {
  const { items } = lot;
  const base = new Map<string, number | null>(items.map((i) => [i.id, i.cost]));
  const open = items.filter((i) => i.cost === null);
  const left = Math.max(0, lot.amount - sum(items.map((i) => i.cost ?? 0)));
  const shares = weights(open);
  open.forEach((item, n) => base.set(item.id, left < EPSILON ? 0 : shares ? left * shares[n] : null));

  const expenses = sum(lot.expenses.map((e) => e.amount));
  if (expenses < EPSILON) return base;
  const known = [...base.values()];
  const total = known.some((v) => v === null) ? null : sum(known as number[]);
  // Expenses follow cost; stones that cost nothing share them like a price.
  const spread = total === null ? null : total > EPSILON ? items.map((i) => base.get(i.id)! / total) : weights(items);
  return new Map(items.map((i, n) => [i.id, spread ? base.get(i.id)! + expenses * spread[n] : null]));
}

/** How one deal's money is shared between the stones it used. Sums to 1. */
export function dealShares(uses: readonly { quantity: number; unit: StockUnit; unitCost: number | null }[]): number[] {
  const costs = uses.map((u) => (u.unitCost === null ? null : u.unitCost * u.quantity));
  if (costs.every((c) => c !== null) && sum(costs as number[]) > EPSILON) return (costs as number[]).map((c) => c / sum(costs as number[]));
  if (uses.every((u) => u.unit === uses[0].unit)) return uses.map((u) => u.quantity / sum(uses.map((x) => x.quantity)));
  return uses.map(() => 1 / uses.length);
}

// ---------- Choosing stones on a form ----------

export interface StockOption {
  id: string;
  lotId: string;
  lotLabel: string;
  name: string;
  unit: StockUnit;
  /** Still free, counting what the listing being edited already holds. */
  available: number;
  currency: string;
  /** Per piece or carat, in `currency`. */
  unitCost: number | null;
  /** Rupees for a dollar when the lot was bought, if it was bought in dollars. */
  costRate: number | null;
  topPrice: number | null;
  topFrom: "sale" | "estimate" | null;
}

export interface StockSource {
  itemId: string;
  quantity: number;
}

/** A row on a form, before it's valid. */
export interface SourceRow {
  lotId: string;
  itemId: string;
  quantity: string;
}

export const blankSource: SourceRow = { lotId: "", itemId: "", quantity: "" };

/** Actual and predicted cost of the chosen stones. Null when any of them is
 * unknown: a partial sum would look like a low cost. */
export function sourcesCost(rows: readonly SourceRow[], stock: readonly StockOption[], currency: Currency, lkrPerUsd: number | null): { actual: number | null; predicted: number | null } {
  let actual: number | null = 0;
  let predicted: number | null = 0;
  for (const row of rows) {
    const item = stock.find((s) => s.id === row.itemId);
    const quantity = Number(row.quantity) || 0;
    if (!item || quantity <= 0) continue;
    const add = (total: number | null, unit: number | null, rate: number | null) => {
      const value = unit === null ? null : convertMoney(unit * quantity, item.currency, currency, rate);
      return total === null || value === null ? null : total + value;
    };
    actual = add(actual, item.unitCost, item.costRate ?? lkrPerUsd);
    predicted = add(predicted, item.topPrice, lkrPerUsd);
  }
  return { actual: actual === null ? null : cents(actual), predicted: predicted === null ? null : cents(predicted) };
}

/** Reads the stones field. Null when it wasn't sent (leave what's saved);
 * empty rows are dropped, the same item twice is added up. */
export function parseSources(raw: unknown): { ok: true; sources: StockSource[] | null } | { ok: false; error: string } {
  if (raw === null || raw === undefined) return { ok: true, sources: null };
  const bad = { ok: false as const, error: "Check the stones taken from lots: each line needs an item and a quantity." };
  let rows: unknown = raw;
  if (typeof raw === "string") {
    try {
      rows = JSON.parse(raw || "[]");
    } catch {
      return bad;
    }
  }
  if (!Array.isArray(rows) || rows.length > 50) return bad;
  const byItem = new Map<string, number>();
  for (const row of rows) {
    const itemId = typeof row?.itemId === "string" ? row.itemId : "";
    const text = String(row?.quantity ?? "").trim();
    if (!itemId && !text) continue;
    const quantity = Number(text);
    if (!itemId || !Number.isFinite(quantity) || quantity <= 0) return bad;
    byItem.set(itemId, (byItem.get(itemId) ?? 0) + quantity);
  }
  return { ok: true, sources: [...byItem].map(([itemId, quantity]) => ({ itemId, quantity })) };
}

/** Why this quantity can't be taken, or null when it can. */
export function quantityProblem(item: { name: string; unit: StockUnit }, quantity: number, available: number): string | null {
  if (item.unit === "PCS" && !Number.isInteger(quantity)) return `"${item.name}" is counted in pieces, so use a whole number.`;
  if (quantity > available + EPSILON) return `Only ${formatQuantity(Math.max(0, available), item.unit)} of "${item.name}" left.`;
  return null;
}
