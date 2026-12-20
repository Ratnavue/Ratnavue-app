import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getPageVisibility, marketVisibilityKey } from "@/lib/page-visibility";
import type { Market } from "@/lib/market-shared";
import { getSeasonalContent } from "@/lib/page-content";
import { SEASONAL_THEMES, themeName, type SeasonalThemeKey } from "@/lib/seasonal-themes";
import { SITE_CONFIG_TAG } from "@/lib/site-config-cache";
import { hasSaleEnded, percentOffPrice, referenceSalePrice, saleEndsAt, type PromotionDeal } from "@/lib/promotion-sale";

// Shared between the public /promotions page and the admin manager so
// the two can't drift out of sync with what a promoted item's card
// actually needs to render.
export const promotionItemInclude = {
  gemstone: { include: { media: { orderBy: { sortOrder: "asc" as const } } } },
  jewelry: { include: { media: { orderBy: { sortOrder: "asc" as const } } } },
} as const;

// Public page: only the one theme currently being shown. Admin page:
// every theme at once (all 5 collections are small — cheaper to fetch
// once and slice per tab client-side than round-trip on every tab
// switch), same reasoning the per-theme copy already follows.
export async function getPromotionItems(theme?: SeasonalThemeKey, market: Market = "intl") {
  return prisma.promotionItem.findMany({
    where: theme ? { theme, market } : { market },
    orderBy: { sortOrder: "asc" },
    include: promotionItemInclude,
  });
}

export function promotionItemLabel(item: { gemstone: { name: string } | null; jewelry: { name: string } | null }): string {
  return item.gemstone?.name ?? item.jewelry?.name ?? "Promotional item";
}

// Cheaper than getPromotionItems(theme) when all the hero needs to know
// is whether its "shop the collection" button has anywhere real to send
// someone — no media/product includes required just to count rows.
export async function countPromotionItems(theme: SeasonalThemeKey, market: Market = "intl"): Promise<number> {
  return prisma.promotionItem.count({ where: { theme, market } });
}

export interface ActivePromotion {
  promoPrice: number;
  themeLabel: string;
  /** ISO time the sale ends, for the countdown; null when it has no end date. */
  endsAt: string | null;
}

export interface ActivePromotionMaps {
  /** null when nothing is actually live right now (Hidden/Coming Soon, or
   * past its end date) — distinct from "Live, but nothing in it," which is
   * a live promotion with empty maps. */
  themeLabel: string | null;
  endsAt: string | null;
  /** The sale price to show for each promoted item. */
  gemstonePrices: Map<string, number>;
  jewelryPrices: Map<string, number>;
  /** The deal behind each price — what checkout applies to a cart line
   * (see promotionalUnitPrice in lib/promotion-sale.ts). */
  gemstoneDeals: Map<string, PromotionDeal>;
  jewelryDeals: Map<string, PromotionDeal>;
}

interface RawDeal extends PromotionDeal {
  gemstoneId: string | null;
  jewelryId: string | null;
}

interface PricedRow {
  showPrice: boolean;
  price: number | null;
  retailPrice: number | null;
  lkrPrice: number | null;
  lkrRetailPrice: number | null;
}

const priceSelect = { showPrice: true, price: true, retailPrice: true, lkrPrice: true, lkrRetailPrice: true } as const;

/** The regular price a shopper sees for an item in a market — the retail
 * price, else the public quote-reference price, else none (quote only).
 * Same precedence CardPrice/ProductPrice use. */
export function regularDisplayPrice(row: PricedRow, market: Market): number | null {
  const retail = market === "lk" ? row.lkrRetailPrice : row.retailPrice;
  const quote = market === "lk" ? row.lkrPrice : row.price;
  return retail ?? (row.showPrice ? quote : null);
}

/**
 * The one place that decides "what's actually on promotion right now" —
 * used for the catalog's "Promotional" filter, for badging/pricing
 * catalog cards, a product's own page (via getActivePromotion), the cart,
 * and checkout, which charges these prices. Requires the seasonal page to
 * be Live and before the active theme's end date, and only ever reflects
 * the *active* theme. Two sources, merged: the theme's hand-picked
 * PromotionItems (their own fixed price), and its sale-wide percentage off
 * (everything, or chosen gem/jewelry types) for every other priced item.
 * Each market runs its own promotion, in its own currency.
 */
// Only the raw (plain-object, serializable) fetch is cached — a Map isn't
// a safe thing to return from unstable_cache, so getActivePromotionMaps
// rebuilds its Maps from this on every call, and checks the end date there
// too, so a sale stops at its end time rather than up to a minute later.
// Tagged into SITE_CONFIG_TAG, which every promotion/seasonal admin edit
// invalidates. A regular-price edit shows on the card within the minute;
// checkout re-applies a percentage to the live price regardless.
const getActivePromotionRaw = unstable_cache(
  async (market: Market): Promise<{ themeLabel: string | null; endsAt: string | null; items: RawDeal[] }> => {
    const visibility = await getPageVisibility(marketVisibilityKey("seasonal", market));
    if (visibility !== "LIVE") return { themeLabel: null, endsAt: null, items: [] };

    const content = await getSeasonalContent(market);
    const sale = content.sales[content.activeTheme];
    const endsAt = saleEndsAt(sale.endsOn)?.toISOString() ?? null;

    const picked = await prisma.promotionItem.findMany({
      where: { theme: content.activeTheme, market },
      select: { gemstoneId: true, jewelryId: true, promoPrice: true, gemstone: { select: priceSelect }, jewelry: { select: priceSelect } },
    });
    const items: RawDeal[] = picked.map((p) => {
      const product = p.gemstone ?? p.jewelry;
      return { gemstoneId: p.gemstoneId, jewelryId: p.jewelryId, price: p.promoPrice, percentOff: null, basePrice: product ? regularDisplayPrice(product, market) : null };
    });

    if (sale.scope !== "none") {
      const all = sale.scope === "all";
      const pickedGems = new Set(picked.map((p) => p.gemstoneId).filter(Boolean));
      const pickedJewelry = new Set(picked.map((p) => p.jewelryId).filter(Boolean));
      const [gems, pieces] = await Promise.all([
        all || sale.mineralIds.length > 0
          ? prisma.gemstone.findMany({ where: { market, isPublished: true, ...(all ? {} : { mineralId: { in: sale.mineralIds } }) }, select: { id: true, ...priceSelect } })
          : [],
        all || sale.pieceTypes.length > 0
          ? prisma.jewelryPiece.findMany({ where: { market, isPublished: true, ...(all ? {} : { pieceType: { in: sale.pieceTypes as never[] } }) }, select: { id: true, ...priceSelect } })
          : [],
      ]);
      // Only items with a price to discount — a quote-only item has none.
      // A hand-picked price wins over this. With the reference-price option,
      // an item is on sale only when its reference price is below its
      // regular price, and then at exactly that price (a fixed deal).
      const dealOf = (row: PricedRow): PromotionDeal | null => {
        const base = regularDisplayPrice(row, market);
        if (base == null) return null;
        if (sale.priceSource === "reference") {
          const price = referenceSalePrice(base, market === "lk" ? row.lkrPrice : row.price);
          return price == null ? null : { price, percentOff: null, basePrice: base };
        }
        return { price: percentOffPrice(base, sale.percentOff, market), percentOff: sale.percentOff, basePrice: base };
      };
      for (const g of gems) {
        const deal = pickedGems.has(g.id) ? null : dealOf(g);
        if (deal) items.push({ gemstoneId: g.id, jewelryId: null, ...deal });
      }
      for (const j of pieces) {
        const deal = pickedJewelry.has(j.id) ? null : dealOf(j);
        if (deal) items.push({ gemstoneId: null, jewelryId: j.id, ...deal });
      }
    }

    return { themeLabel: themeName(SEASONAL_THEMES[content.activeTheme]), endsAt, items };
  },
  ["active-promotion-raw-v2"],
  { revalidate: 60, tags: [SITE_CONFIG_TAG] },
);

export async function getActivePromotionMaps(market: Market = "intl"): Promise<ActivePromotionMaps> {
  const raw = await getActivePromotionRaw(market);
  const ended = hasSaleEnded(raw.endsAt);

  const maps: ActivePromotionMaps = {
    themeLabel: ended ? null : raw.themeLabel,
    endsAt: ended ? null : raw.endsAt,
    gemstonePrices: new Map(),
    jewelryPrices: new Map(),
    gemstoneDeals: new Map(),
    jewelryDeals: new Map(),
  };
  if (ended) return maps;
  for (const { gemstoneId, jewelryId, ...deal } of raw.items) {
    if (gemstoneId) {
      maps.gemstonePrices.set(gemstoneId, deal.price);
      maps.gemstoneDeals.set(gemstoneId, deal);
    }
    if (jewelryId) {
      maps.jewelryPrices.set(jewelryId, deal.price);
      maps.jewelryDeals.set(jewelryId, deal);
    }
  }
  return maps;
}

/** Called from a single product's own detail page — see
 * getActivePromotionMaps for what "active" actually means here. */
export async function getActivePromotion(input: { gemstoneId?: string; jewelryId?: string }, market: Market = "intl"): Promise<ActivePromotion | null> {
  const maps = await getActivePromotionMaps(market);
  if (!maps.themeLabel) return null;

  const promoPrice = input.gemstoneId ? maps.gemstonePrices.get(input.gemstoneId) : maps.jewelryPrices.get(input.jewelryId!);
  if (promoPrice == null) return null;

  return { promoPrice, themeLabel: maps.themeLabel, endsAt: maps.endsAt };
}
