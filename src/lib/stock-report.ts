import { prisma } from "@/lib/prisma";
import type { StockBook } from "@/lib/stock";
import { formatQuantity } from "@/lib/stock-shared";
import { lotCode } from "@/lib/trade-shared";

// What's unsold, what it cost and how long it's been here. Admin only.

export interface StockRow {
  key: string;
  name: string;
  details: string;
  href: string;
  currency: string;
  /** What it cost. Null when it isn't known. */
  cost: number | null;
  /** What it should bring in: the asking price, or the best price so far. */
  worth: number | null;
  days: number;
  kind: "loose" | "gem" | "jewelry";
}

export const AGES = [
  { key: "3", label: "Under 3 months", from: 0, to: 90 },
  { key: "6", label: "3 to 6 months", from: 91, to: 182 },
  { key: "12", label: "6 to 12 months", from: 183, to: 365 },
  { key: "old", label: "Over a year", from: 366, to: Infinity },
] as const;

const daysSince = (d: Date, now: Date) => Math.max(0, Math.floor((now.getTime() - d.getTime()) / 86_400_000));
const scale = (unit: number | null, n: number) => (unit === null ? null : Math.round(unit * n * 100) / 100);

/** Stones still loose in lots. Those in a listing count there instead. */
export function looseStones(book: StockBook, now: Date): StockRow[] {
  return book.lots.flatMap((lot) =>
    lot.stockItems.filter((i) => i.left > 1e-6).map((i) => ({
      key: i.id,
      name: i.name,
      details: `${formatQuantity(i.left, i.unit)} · ${lotCode(lot.number)} ${lot.name}`,
      href: `/admin/lots/${lot.id}`,
      currency: lot.currency,
      cost: scale(i.unitCost, i.left),
      worth: scale(i.topPrice, i.left),
      days: daysSince(lot.acquiredAt, now),
      kind: "loose" as const,
    })),
  );
}

export async function getUnsoldStock(book: StockBook, now = new Date()): Promise<StockRow[]> {
  const where = { stockStatus: { not: "SOLD" as const } };
  const select = { id: true, name: true, itemNumber: true, market: true, costPrice: true, price: true, retailPrice: true, lkrPrice: true, lkrRetailPrice: true, createdAt: true, stockUses: { select: { item: { select: { lot: { select: { acquiredAt: true } } } } } } } as const;
  const [gems, jewelry] = await Promise.all([
    prisma.gemstone.findMany({ where, select }),
    prisma.jewelryPiece.findMany({ where, select: { ...select, variants: { where, select: { costPrice: true, retailPrice: true, lkrRetailPrice: true } } } }),
  ]);
  const row = (kind: "gem" | "jewelry", item: (typeof gems)[number], variants: { costPrice: number | null; retailPrice: number | null; lkrRetailPrice: number | null }[]): StockRow => {
    const lk = item.market === "lk";
    const asking = lk ? (item.lkrRetailPrice ?? item.lkrPrice) : (item.retailPrice ?? item.price);
    // A piece in several sizes is that many pieces in stock.
    const pieces = variants.length > 0 ? variants.map((v) => ({ cost: v.costPrice ?? item.costPrice, worth: (lk ? v.lkrRetailPrice : v.retailPrice) ?? asking })) : [{ cost: item.costPrice, worth: asking }];
    const sum = (key: "cost" | "worth") => (pieces.some((p) => p[key] === null) ? null : pieces.reduce((n, p) => n + p[key]!, 0));
    // As old as its oldest stone, when it's known where they came from.
    const since = new Date(Math.min(item.createdAt.getTime(), ...item.stockUses.map((u) => u.item.lot.acquiredAt.getTime())));
    return {
      key: item.id,
      name: item.name,
      details: [item.itemNumber, pieces.length > 1 && `${pieces.length} pieces`, lk ? "Sri Lanka store" : "International store"].filter(Boolean).join(" · "),
      href: `/admin/${kind === "gem" ? "gems" : "jewelry"}/${item.id}`,
      currency: lk ? "LKR" : "USD",
      cost: sum("cost"),
      worth: sum("worth"),
      days: daysSince(since, now),
      kind,
    };
  };
  return [...looseStones(book, now), ...gems.map((g) => row("gem", g, [])), ...jewelry.map((j) => row("jewelry", j, j.variants))];
}
