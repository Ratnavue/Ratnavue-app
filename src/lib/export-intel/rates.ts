import { prisma } from "@/lib/prisma";

// Reading the stored export data the way the dashboard and the profit check
// need it: the current rate of each kind, which source it came from, and
// how fresh it is.

export type Heading = "7103" | "7113";
export const HEADING_LABELS: Record<Heading, string> = { "7103": "Loose stones (HS 7103)", "7113": "Jewellery (HS 7113)" };

export interface ResolvedRate {
  ratePct: number;
  source: string; // "manual" | "WITS" | "research"
  note: string | null;
  year: number | null;
  verifiedAt: Date | null;
  fetchedAt: Date;
}

export interface ResolvedTariffs {
  duty: ResolvedRate | null;
  extraDuty: ResolvedRate | null;
  vat: ResolvedRate | null;
}

type Row = { hsCode: string; kind: string; ratePct: number; source: string; note: string | null; year: number | null; verifiedAt: Date | null; fetchedAt: Date };

const SOURCE_RANK: Record<string, number> = { manual: 3, WITS: 2, research: 1 };

/** Picks one rate of a kind for a heading: manual > WITS > research; a heading's own row beats "ALL". */
export function pickRate(rows: Row[], heading: Heading, kind: string): ResolvedRate | null {
  const matching = rows.filter((r) => r.kind === kind && (r.hsCode === heading || r.hsCode === "ALL" || (r.hsCode.length === 6 && r.hsCode.startsWith(heading))));
  if (matching.length === 0) return null;
  const specific = matching.filter((r) => r.hsCode !== "ALL");
  const pool = specific.length > 0 ? specific : matching;
  const best = Math.max(...pool.map((r) => SOURCE_RANK[r.source] ?? 0));
  let chosen = pool.filter((r) => (SOURCE_RANK[r.source] ?? 0) === best);
  if (chosen[0]?.source === "WITS") {
    // Several 6-digit lines: the newest tariff year, and the highest rate
    // among its lines (the cautious figure for a profit check).
    const newest = Math.max(...chosen.map((r) => r.year ?? 0));
    chosen = chosen.filter((r) => (r.year ?? 0) === newest).sort((a, b) => b.ratePct - a.ratePct);
  } else {
    chosen = chosen.sort((a, b) => (b.verifiedAt ?? b.fetchedAt).getTime() - (a.verifiedAt ?? a.fetchedAt).getTime());
  }
  const r = chosen[0];
  return { ratePct: r.ratePct, source: r.source, note: r.note, year: r.year, verifiedAt: r.verifiedAt, fetchedAt: r.fetchedAt };
}

export async function resolveTariffs(destIso2: string, heading: Heading): Promise<ResolvedTariffs> {
  const rows = await prisma.tariffRate.findMany({ where: { destIso2 } });
  return { duty: pickRate(rows, heading, "DUTY"), extraDuty: pickRate(rows, heading, "EXTRA_DUTY"), vat: pickRate(rows, heading, "VAT") };
}

/** Every destination's tariffs for a heading, in one query. */
export async function resolveAllTariffs(heading: Heading): Promise<Map<string, ResolvedTariffs>> {
  const rows = await prisma.tariffRate.findMany();
  const byDest = new Map<string, Row[]>();
  for (const r of rows) byDest.set(r.destIso2, [...(byDest.get(r.destIso2) ?? []), r]);
  const out = new Map<string, ResolvedTariffs>();
  for (const [dest, list] of byDest) {
    out.set(dest, { duty: pickRate(list, heading, "DUTY"), extraDuty: pickRate(list, heading, "EXTRA_DUTY"), vat: pickRate(list, heading, "VAT") });
  }
  return out;
}

export interface FxQuote {
  rate: number;
  asOf: Date;
  source: string;
}

/**
 * The latest USD -> currency rates. LKR falls back to the store's own
 * manual rate (Commerce settings) until the first daily sync has run.
 */
export async function latestFxRates(): Promise<Map<string, FxQuote>> {
  const rows = await prisma.fxRate.findMany({ where: { base: "USD" }, orderBy: { asOf: "desc" }, take: 500 });
  const out = new Map<string, FxQuote>([["USD", { rate: 1, asOf: new Date(), source: "fixed" }]]);
  for (const r of rows) if (!out.has(r.quote)) out.set(r.quote, { rate: r.rate, asOf: r.asOf, source: r.source });
  if (!out.has("LKR")) {
    const settings = await prisma.commerceSettings.findFirst({ select: { usdToLkrRate: true, updatedAt: true } });
    if (settings?.usdToLkrRate) out.set("LKR", { rate: settings.usdToLkrRate, asOf: settings.updatedAt, source: "store setting" });
  }
  return out;
}

// ---------- Freshness ----------------------------------------------------------

export type Freshness = "fresh" | "aging" | "stale";

/** How old a value can get before it's flagged (days): [aging after, stale after]. */
export const FRESHNESS_LIMITS = {
  fx: [2, 7],
  fare: [7, 21],
  tariff: [365, 730],
  stat: [548, 900],
  price: [180, 365],
} as const satisfies Record<string, readonly [number, number]>;

export function freshness(date: Date | null | undefined, kind: keyof typeof FRESHNESS_LIMITS, now = new Date()): Freshness {
  if (!date) return "stale";
  const days = (now.getTime() - date.getTime()) / 86_400_000;
  const [aging, stale] = FRESHNESS_LIMITS[kind];
  return days >= stale ? "stale" : days >= aging ? "aging" : "fresh";
}

/** "today", "3 days ago", "5 months ago". */
export function ageLabel(date: Date | null | undefined, now = new Date()): string {
  if (!date) return "never";
  const days = Math.floor((now.getTime() - date.getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 45) return `${days} days ago`;
  const months = Math.round(days / 30.4);
  if (months < 18) return `${months} months ago`;
  return `${Math.round(days / 365)} years ago`;
}

/** Fares fetched or entered in the last three weeks, cheapest first. */
export async function recentFares() {
  return prisma.fareQuote.findMany({
    where: { fetchedAt: { gte: new Date(Date.now() - 21 * 86_400_000) } },
    orderBy: { priceUsd: "asc" },
    select: { destination: true, priceUsd: true, departDate: true, fetchedAt: true, source: true },
  });
}
