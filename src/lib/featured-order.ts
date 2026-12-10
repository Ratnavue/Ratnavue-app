import { prisma } from "@/lib/prisma";

export type FeaturedKind = "gemstone" | "jewelry";

/** How the home page orders a store's featured items: the admin's order
 * (Gemstone/JewelryPiece.featuredOrder), then newest first for ties — so a
 * store whose order was never set keeps the old newest-first order. */
export const FEATURED_ORDER_BY = [{ featuredOrder: "asc" as const }, { createdAt: "desc" as const }];

/** How many featured items each home page section shows. */
export const FEATURED_LIMIT = 8;

/** The featuredOrder that puts an item at the front of its store's featured
 * list: one before the current first. A newly featured item goes first, as it
 * did when the section was simply newest first, so it is never left past the
 * cut-off unseen. */
export async function frontFeaturedOrder(kind: FeaturedKind, market: string, excludeId?: string): Promise<number> {
  const where = { isFeatured: true, market, ...(excludeId ? { id: { not: excludeId } } : {}) };
  const agg =
    kind === "gemstone"
      ? await prisma.gemstone.aggregate({ where, _min: { featuredOrder: true } })
      : await prisma.jewelryPiece.aggregate({ where, _min: { featuredOrder: true } });
  return agg._min.featuredOrder === null ? 0 : agg._min.featuredOrder - 1;
}
