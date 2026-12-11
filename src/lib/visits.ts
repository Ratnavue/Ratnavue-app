import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { Market } from "@/lib/market-shared";
import { visitDay, type TrackedPath } from "@/lib/visits-shared";

// Visitor counting: one SiteVisit row per (day, visitor, page) — see the
// model's schema comment. Written by app/api/track, read by the admin.

/**
 * Counts one page view. The first view of a page by a visitor on a day adds
 * a row; every later one that day only bumps `views` — one atomic statement,
 * so two tabs opening at once can't race into a duplicate-key error.
 */
export async function recordVisit(visitorId: string, tracked: TrackedPath, now = new Date()): Promise<void> {
  let gemstoneId: string | null = null;
  let jewelryId: string | null = null;
  if (tracked.listing?.kind === "gem") {
    const gem = await prisma.gemstone.findFirst({ where: { slug: tracked.listing.slug, market: tracked.market, isPublished: true }, select: { id: true } });
    if (!gem) return; // not a real listing: don't store the made-up path
    gemstoneId = gem.id;
  } else if (tracked.listing?.kind === "jewelry") {
    const piece = await prisma.jewelryPiece.findFirst({ where: { slug: tracked.listing.slug, market: tracked.market, isPublished: true }, select: { id: true } });
    if (!piece) return;
    jewelryId = piece.id;
  }

  const id = crypto.randomUUID();
  await prisma.$executeRaw`
    INSERT INTO "SiteVisit" (id, day, "visitorId", market, path, "gemstoneId", "jewelryId", views, "firstAt", "lastAt")
    VALUES (${id}, ${visitDay(now)}::date, ${visitorId}, ${tracked.market}, ${tracked.path}, ${gemstoneId}, ${jewelryId}, 1, ${now}, ${now})
    ON CONFLICT (day, "visitorId", path, market) DO UPDATE SET
      views = "SiteVisit".views + 1,
      "lastAt" = EXCLUDED."lastAt"
  `;
}

export interface VisitTotals {
  visitors: number;
  views: number;
}

export interface VisitorSummary extends VisitTotals {
  /** How many different listings were opened at least once. */
  listingsViewed: number;
  daily: ({ day: string } & VisitTotals)[];
  topPages: ({ path: string; market: Market } & VisitTotals)[];
  topListings: ({ kind: "gem" | "jewelry"; id: string; name: string; itemNumber: string; market: Market } & VisitTotals)[];
}

const num = (v: bigint | number | null) => Number(v ?? 0);

/** Site-wide figures for the days `from`..`to` (inclusive), optionally one store only. */
export async function getVisitorSummary({ from, to, market }: { from: Date; to: Date; market?: Market | null }): Promise<VisitorSummary> {
  const where = Prisma.sql`day BETWEEN ${visitDay(from)}::date AND ${visitDay(to)}::date ${market ? Prisma.sql`AND market = ${market}` : Prisma.empty}`;

  type Row = { visitors: bigint; views: bigint | null };
  type TotalsRow = Row & { listings: bigint };
  const [totals, daily, topPages, topListingRows] = await Promise.all([
    prisma.$queryRaw<TotalsRow[]>(
      Prisma.sql`SELECT COUNT(DISTINCT "visitorId") AS visitors, SUM(views) AS views, COUNT(DISTINCT COALESCE("gemstoneId", "jewelryId")) AS listings FROM "SiteVisit" WHERE ${where}`,
    ),
    prisma.$queryRaw<(Row & { day: Date })[]>(
      Prisma.sql`SELECT day, COUNT(DISTINCT "visitorId") AS visitors, SUM(views) AS views FROM "SiteVisit" WHERE ${where} GROUP BY day ORDER BY day`,
    ),
    prisma.$queryRaw<(Row & { path: string; market: Market })[]>(
      Prisma.sql`SELECT path, market, COUNT(DISTINCT "visitorId") AS visitors, SUM(views) AS views FROM "SiteVisit" WHERE ${where}
        GROUP BY path, market ORDER BY visitors DESC, views DESC LIMIT 15`,
    ),
    prisma.$queryRaw<(Row & { gemstoneId: string | null; jewelryId: string | null })[]>(
      Prisma.sql`SELECT "gemstoneId", "jewelryId", COUNT(DISTINCT "visitorId") AS visitors, SUM(views) AS views FROM "SiteVisit"
        WHERE ${where} AND ("gemstoneId" IS NOT NULL OR "jewelryId" IS NOT NULL)
        GROUP BY "gemstoneId", "jewelryId" ORDER BY visitors DESC, views DESC LIMIT 20`,
    ),
  ]);

  const gemIds = topListingRows.flatMap((r) => (r.gemstoneId ? [r.gemstoneId] : []));
  const jewelryIds = topListingRows.flatMap((r) => (r.jewelryId ? [r.jewelryId] : []));
  const [gems, pieces] = await Promise.all([
    gemIds.length ? prisma.gemstone.findMany({ where: { id: { in: gemIds } }, select: { id: true, name: true, itemNumber: true, market: true } }) : [],
    jewelryIds.length ? prisma.jewelryPiece.findMany({ where: { id: { in: jewelryIds } }, select: { id: true, name: true, itemNumber: true, market: true } }) : [],
  ]);
  const gemById = new Map(gems.map((g) => [g.id, g]));
  const pieceById = new Map(pieces.map((p) => [p.id, p]));

  return {
    visitors: num(totals[0]?.visitors),
    views: num(totals[0]?.views),
    listingsViewed: num(totals[0]?.listings),
    daily: daily.map((r) => ({ day: r.day.toISOString().slice(0, 10), visitors: num(r.visitors), views: num(r.views) })),
    topPages: topPages.map((r) => ({ path: r.path, market: r.market, visitors: num(r.visitors), views: num(r.views) })),
    topListings: topListingRows.flatMap((r) => {
      const item = r.gemstoneId ? gemById.get(r.gemstoneId) : r.jewelryId ? pieceById.get(r.jewelryId) : undefined;
      if (!item) return []; // deleted since
      return [{ kind: r.gemstoneId ? ("gem" as const) : ("jewelry" as const), id: item.id, name: item.name, itemNumber: item.itemNumber, market: item.market as Market, visitors: num(r.visitors), views: num(r.views) }];
    }),
  };
}

type ListingRef = { gemstoneId: string } | { jewelryId: string };

function listingColumn(ref: ListingRef) {
  return "gemstoneId" in ref ? Prisma.sql`"gemstoneId" = ${ref.gemstoneId}` : Prisma.sql`"jewelryId" = ${ref.jewelryId}`;
}

/** One listing's figures: the last 7 and 30 days and all time. */
export async function getListingViews(ref: ListingRef, now = new Date()): Promise<{ last7: VisitTotals; last30: VisitTotals; allTime: VisitTotals }> {
  const daysAgo = (n: number) => visitDay(new Date(now.getTime() - n * 86_400_000));
  const rows = await prisma.$queryRaw<{ v7: bigint; p7: bigint | null; v30: bigint; p30: bigint | null; vall: bigint; pall: bigint | null }[]>(Prisma.sql`
    SELECT
      COUNT(DISTINCT "visitorId") FILTER (WHERE day > ${daysAgo(7)}::date) AS v7,
      SUM(views) FILTER (WHERE day > ${daysAgo(7)}::date) AS p7,
      COUNT(DISTINCT "visitorId") FILTER (WHERE day > ${daysAgo(30)}::date) AS v30,
      SUM(views) FILTER (WHERE day > ${daysAgo(30)}::date) AS p30,
      COUNT(DISTINCT "visitorId") AS vall,
      SUM(views) AS pall
    FROM "SiteVisit" WHERE ${listingColumn(ref)}
  `);
  const r = rows[0];
  return {
    last7: { visitors: num(r?.v7), views: num(r?.p7) },
    last30: { visitors: num(r?.v30), views: num(r?.p30) },
    allTime: { visitors: num(r?.vall), views: num(r?.pall) },
  };
}

/** Unique visitors in the last 30 days for each of these listings (the admin lists' column). */
export async function getListingVisitorCounts(kind: "gem" | "jewelry", ids: string[], now = new Date()): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  const since = visitDay(new Date(now.getTime() - 30 * 86_400_000));
  const column = kind === "gem" ? Prisma.raw(`"gemstoneId"`) : Prisma.raw(`"jewelryId"`);
  const rows = await prisma.$queryRaw<{ id: string; visitors: bigint }[]>(Prisma.sql`
    SELECT ${column} AS id, COUNT(DISTINCT "visitorId") AS visitors FROM "SiteVisit"
    WHERE ${column} IN (${Prisma.join(ids)}) AND day > ${since}::date
    GROUP BY ${column}
  `);
  return new Map(rows.map((r) => [r.id, Number(r.visitors)]));
}
