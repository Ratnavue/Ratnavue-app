import { prisma } from "@/lib/prisma";
import { latestFxRates, recentFares, resolveAllTariffs, type FxQuote, type ResolvedTariffs } from "./rates";
import type { TrendPoint } from "@/components/admin/export/ExportTrendChart";

// What the export overview screen shows, assembled from the stored data.

const PAID = ["PAID", "SHIPPED", "DELIVERED"] as const;

export interface DestinationRow {
  iso2: string;
  name: string;
  iso3: string;
  isoNumeric: string;
  hubIata: string | null;
  currency: string;
  dutyBase: string;
  enabled: boolean;
  /** Sri Lanka's exports there in the latest year with data (USD), both headings. */
  lkExportsUsd: number | null;
  lkExportsYear: string | null;
  /** Change vs the year before, %. */
  lkExportsChangePct: number | null;
  stones: ResolvedTariffs;
  jewellery: ResolvedTariffs;
  cheapestFare: { priceUsd: number; departDate: Date; fetchedAt: Date; source: string } | null;
  ownOrders: number;
  ownRevenueUsd: number;
  score: number;
}

/**
 * A rough 0–100 "worth a look" score, explained on the screen:
 * market size (Sri Lanka's exports there, log scale) up to 50, low import
 * duty on loose stones up to 30, a cheap fare from Colombo up to 10, and 10
 * if you've already sold there.
 */
export function opportunityScore(input: { lkExportsUsd: number | null; dutyPct: number | null; fareUsd: number | null; ownOrders: number }): number {
  const size = input.lkExportsUsd && input.lkExportsUsd > 0 ? Math.min(50, Math.max(0, (Math.log10(input.lkExportsUsd) - 5) * 16.7)) : 0; // $100K -> 0, $100M -> 50
  const duty = input.dutyPct == null ? 15 : 30 * (1 - Math.min(input.dutyPct, 30) / 30);
  const fare = input.fareUsd == null ? 5 : 10 * (1 - Math.min(input.fareUsd, 1500) / 1500);
  const own = input.ownOrders > 0 ? 10 : 0;
  return Math.round(size + duty + fare + own);
}

export async function getExportOverview() {
  const [destinations, fx, stones, jewellery, stats, fares, orders] = await Promise.all([
    prisma.exportDestination.findMany({ orderBy: { name: "asc" } }),
    latestFxRates(),
    resolveAllTariffs("7103"),
    resolveAllTariffs("7113"),
    prisma.exportStat.findMany({ where: { isMirror: false }, select: { partnerIso3: true, hsCode: true, period: true, valueUsd: true, fetchedAt: true } }),
    recentFares(),
    prisma.order.groupBy({ by: ["shipCountry", "currency"], where: { status: { in: [...PAID] } }, _count: { _all: true }, _sum: { total: true } }),
  ]);

  // Sri Lanka's exports: per partner per year (both headings summed).
  const byPartnerYear = new Map<string, Map<string, number>>();
  const trendByYear = new Map<string, TrendPoint>();
  let statsFetchedAt: Date | null = null;
  for (const s of stats) {
    if (!statsFetchedAt || s.fetchedAt > statsFetchedAt) statsFetchedAt = s.fetchedAt;
    if (s.partnerIso3 === "WLD") {
      const point = trendByYear.get(s.period) ?? { period: s.period, "7103": 0, "7113": 0 };
      if (s.hsCode === "7103" || s.hsCode === "7113") point[s.hsCode] += s.valueUsd;
      trendByYear.set(s.period, point);
      continue;
    }
    const years = byPartnerYear.get(s.partnerIso3) ?? new Map<string, number>();
    years.set(s.period, (years.get(s.period) ?? 0) + s.valueUsd);
    byPartnerYear.set(s.partnerIso3, years);
  }
  const trend = [...trendByYear.values()].sort((a, b) => a.period.localeCompare(b.period));

  const usdOf = (amount: number, currency: string) => {
    if (currency === "USD") return amount;
    const q = fx.get(currency);
    return q ? amount / q.rate : 0;
  };
  const ownByCountry = new Map<string, { orders: number; revenueUsd: number }>();
  for (const o of orders) {
    const key = (o.shipCountry ?? "").trim().toLowerCase();
    if (!key) continue;
    const prev = ownByCountry.get(key) ?? { orders: 0, revenueUsd: 0 };
    ownByCountry.set(key, { orders: prev.orders + o._count._all, revenueUsd: prev.revenueUsd + usdOf(o._sum.total ?? 0, o.currency) });
  }

  const empty: ResolvedTariffs = { duty: null, extraDuty: null, vat: null };
  const rows: DestinationRow[] = destinations.map((d) => {
    const years = byPartnerYear.get(d.iso3);
    const sortedYears = years ? [...years.keys()].sort() : [];
    const latest = sortedYears.at(-1) ?? null;
    const prior = sortedYears.at(-2) ?? null;
    const latestValue = latest && years ? years.get(latest) ?? null : null;
    const priorValue = prior && years ? years.get(prior) ?? null : null;
    const fare = fares.find((f) => f.destination === d.hubIata) ?? null;
    const own = ownByCountry.get(d.name.toLowerCase()) ?? ownByCountry.get(d.iso2.toLowerCase()) ?? { orders: 0, revenueUsd: 0 };
    const s = stones.get(d.iso2) ?? empty;
    const dutyPct = s.duty || s.extraDuty ? (s.duty?.ratePct ?? 0) + (s.extraDuty?.ratePct ?? 0) : null;
    return {
      iso2: d.iso2, name: d.name, iso3: d.iso3, isoNumeric: d.isoNumeric, hubIata: d.hubIata, currency: d.currency, dutyBase: d.dutyBase, enabled: d.enabled,
      lkExportsUsd: latestValue,
      lkExportsYear: latest,
      lkExportsChangePct: latestValue != null && priorValue ? Math.round(((latestValue - priorValue) / priorValue) * 100) : null,
      stones: s,
      jewellery: jewellery.get(d.iso2) ?? empty,
      cheapestFare: fare ? { priceUsd: fare.priceUsd, departDate: fare.departDate, fetchedAt: fare.fetchedAt, source: fare.source } : null,
      ownOrders: own.orders,
      ownRevenueUsd: Math.round(own.revenueUsd),
      score: opportunityScore({ lkExportsUsd: latestValue, dutyPct, fareUsd: fare?.priceUsd ?? null, ownOrders: own.orders }),
    };
  });
  rows.sort((a, b) => Number(b.enabled) - Number(a.enabled) || b.score - a.score);

  return { rows, trend, statsFetchedAt, fx: fx as Map<string, FxQuote> };
}
