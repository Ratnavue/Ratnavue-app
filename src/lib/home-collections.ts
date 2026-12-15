import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getAllCollections } from "@/lib/collections";
import { getAllSubcultureContent } from "@/lib/subculture-content";
import { getPageVisibilities } from "@/lib/page-visibility";
import type { Market } from "@/lib/market-shared";

export interface HomeCollectionTile {
  key: string;
  label: string;
  emoji: string;
  blurb: string;
  href: string;
  /** The collection's hero photo, else its first item's photo. */
  image: string | null;
  /** Published items on this storefront. */
  count: number;
}

/**
 * The home page's Collections row: every collection that is Live, switched
 * on for the home page (Admin → Collections), and has at least one
 * published item on this storefront — a tap never lands on an empty page.
 */
export async function getHomeCollections(market: Market): Promise<HomeCollectionTile[]> {
  const defs = await getAllCollections();
  const keys = defs.map((d) => d.key);
  const [content, visibility, rows] = await Promise.all([
    getAllSubcultureContent(defs),
    getPageVisibilities(keys),
    prisma.subcultureCollectionItem.findMany({
      where: {
        collection: { in: keys },
        OR: [{ gemstone: { isPublished: true, market } }, { jewelry: { isPublished: true, market } }],
      },
      orderBy: [{ featured: "desc" }, { sortOrder: "asc" }],
      select: {
        collection: true,
        gemstone: { select: { media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } } } },
        jewelry: { select: { media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } } } },
      },
    }),
  ]);

  const stats = new Map<string, { count: number; image: string | null }>();
  for (const row of rows) {
    const s = stats.get(row.collection) ?? { count: 0, image: null };
    s.count += 1;
    s.image ??= (row.gemstone ?? row.jewelry)?.media[0]?.url ?? null;
    stats.set(row.collection, s);
  }

  return defs.flatMap((def) => {
    const c = content[def.key];
    const s = stats.get(def.key);
    if (!c || !s || !c.showOnHome || visibility[def.key] !== "LIVE") return [];
    return [{ key: def.key, label: def.label, emoji: def.emoji, blurb: c.heroSubtext, href: `/collections/${c.urlSlug}`, image: c.heroImage || s.image, count: s.count }];
  });
}

/** Cached per storefront; every change that affects the row calls
 * revalidateTag("home-collections"). */
export const getCachedHomeCollections = unstable_cache(getHomeCollections, ["home-collections"], { revalidate: 60, tags: ["home-collections"] });
