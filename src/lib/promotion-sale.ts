import type { Market } from "@/lib/market-shared";

// The "sale" side of a seasonal promotion: a percentage off that covers
// many items at once (everything, or chosen gem types and jewelry types),
// and the date the whole promotion ends. Saved per theme in the seasonal
// PageContent row (see SeasonalContent.sales in lib/page-content.ts).
// Hand-picked PromotionItem prices still win over the percentage for the
// items they cover. Pure, so the admin form and the storefront can share it.

export type SaleScope = "none" | "all" | "categories";

/** How a covered item's sale price is set: a percentage off its regular
 * price, or its own Reference Price (Gemstone/JewelryPiece.price, lkrPrice
 * on /lk) when that's below the regular price. */
export type SalePriceSource = "percent" | "reference";

export interface SaleSettings {
  /** "none": only hand-picked items are on sale. "all": every listed item
   * with a price. "categories": only the gem types and jewelry types below. */
  scope: SaleScope;
  /** Percent off or each item's reference price. Ignored when scope is "none". */
  priceSource: SalePriceSource;
  /** Percent off the regular price, 1–90, when priceSource is "percent". */
  percentOff: number;
  /** Mineral ids (gem types) covered when scope is "categories". */
  mineralIds: string[];
  /** PieceType values covered when scope is "categories". */
  pieceTypes: string[];
  /** Last day of the sale, YYYY-MM-DD, Sri Lanka time. Null: no end date
   * (runs until the page is switched off) and no countdown. Applies to
   * hand-picked items too. */
  endsOn: string | null;
  /** Show every visitor (guest or signed in) a closable popup with the
   * offer and countdown, once per browser session and again after signing
   * in. See PromotionPopup. */
  popup: boolean;
}

/** What the sale popup shows — worked out in the root layout. */
export interface PromotionPopupData {
  /** sessionStorage key: closing the popup hides it until this changes
   * (a new browser session, a different sale, or signing in/out). */
  dismissKey: string;
  kicker: string;
  heading: string;
  tint: string;
  offer: { kind: "percent"; percent: number; everything: boolean } | { kind: "special" };
  endsAt: string | null;
}

export const DEFAULT_SALE_SETTINGS: SaleSettings = { scope: "none", priceSource: "percent", percentOff: 10, mineralIds: [], pieceTypes: [], endsOn: null, popup: false };

export const MAX_PERCENT_OFF = 90;

/** The sale ends at the very end of its last day in Sri Lanka (UTC+05:30),
 * where the business is, whoever is looking. */
export function saleEndsAt(endsOn: string | null | undefined): Date | null {
  if (!endsOn || !/^\d{4}-\d{2}-\d{2}$/.test(endsOn)) return null;
  const date = new Date(`${endsOn}T23:59:59.999+05:30`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function hasSaleEnded(endsAt: Date | string | null | undefined, now: number = Date.now()): boolean {
  if (!endsAt) return false;
  return new Date(endsAt).getTime() <= now;
}

/** A theme's own last day (SeasonalThemeDef.dates), as the next date it
 * falls on from `today` — the end date the admin form suggests. Themes
 * without fixed dates suggest nothing. A range that wraps the year
 * (New Year: 12-27 to 01-05) ends in the following year. */
export function suggestedEndsOn(dates: [string, string] | undefined, today: Date = new Date()): string | null {
  if (!dates) return null;
  const [from, to] = dates;
  const year = today.getFullYear();
  const todayMmDd = `${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const wraps = to < from;
  let endYear = year;
  if (wraps) {
    // Inside the window's January part, it ends this year; otherwise next.
    endYear = todayMmDd <= to ? year : year + 1;
  } else if (todayMmDd > to) {
    endYear = year + 1;
  }
  return `${endYear}-${to}`;
}

export function roundForMarket(amount: number, market: Market): number {
  return market === "lk" ? Math.round(amount) : Math.round(amount * 100) / 100;
}

/** The sale price for a percentage off, rounded the way the store prices. */
export function percentOffPrice(regular: number, percentOff: number, market: Market): number {
  return roundForMarket(regular * (1 - percentOff / 100), market);
}

/** One item's deal in the live promotion. `price` is the sale price shown
 * on the item's own card and page; `percentOff` is set when it came from
 * the sale-wide percentage (so it can be re-applied to a live or variant
 * price); `basePrice` is the regular price `price` was worked out against,
 * when known. */
export interface PromotionDeal {
  price: number;
  percentOff: number | null;
  basePrice: number | null;
}

/** What a cart line actually costs during the promotion. A percentage is
 * re-applied to the line's live price, so a price edit can't leave a stale
 * sale price behind. A hand-picked fixed price covers the item itself; a
 * jewelry variant line gets the same proportion off its own price. Never
 * more than the regular price. */
export function promotionalUnitPrice(deal: PromotionDeal | undefined, regularUnitPrice: number, opts: { isVariant: boolean; market: Market }): number {
  if (!deal) return regularUnitPrice;
  let price: number;
  if (deal.percentOff != null) {
    price = percentOffPrice(regularUnitPrice, deal.percentOff, opts.market);
  } else if (!opts.isVariant) {
    price = deal.price;
  } else if (deal.basePrice && deal.basePrice > 0) {
    price = roundForMarket(regularUnitPrice * (deal.price / deal.basePrice), opts.market);
  } else {
    price = regularUnitPrice;
  }
  return Math.max(0, Math.min(price, regularUnitPrice));
}

/** A cart line's deal in the live promotion (getActivePromotionMaps), if it has one. */
export function dealFor(
  maps: { gemstoneDeals: Map<string, PromotionDeal>; jewelryDeals: Map<string, PromotionDeal> },
  line: { gemstoneId: string | null; jewelryId: string | null },
): PromotionDeal | undefined {
  return line.gemstoneId ? maps.gemstoneDeals.get(line.gemstoneId) : line.jewelryId ? maps.jewelryDeals.get(line.jewelryId) : undefined;
}

/** An item's reference-price sale price: the reference price, when it's
 * set and below the regular price; otherwise the item isn't on sale. */
export function referenceSalePrice(regular: number | null, reference: number | null | undefined): number | null {
  if (regular == null || reference == null || !(reference > 0) || reference >= regular) return null;
  return reference;
}

/** "Save $250 (20%)" — the amount and the whole-number percent, or null
 * when there's no honest regular price to compare against. */
export function savingsOf(regular: number | null | undefined, sale: number): { amount: number; percent: number } | null {
  if (regular == null || !(regular > sale) || regular <= 0) return null;
  const amount = regular - sale;
  return { amount, percent: Math.round((amount / regular) * 100) };
}

/** Normalises whatever is saved (or posted) into valid settings. */
export function parseSaleSettings(input: unknown): SaleSettings {
  const raw = (input && typeof input === "object" ? input : {}) as Partial<Record<keyof SaleSettings, unknown>>;
  const scope: SaleScope = raw.scope === "all" || raw.scope === "categories" ? raw.scope : "none";
  const pct = Number(raw.percentOff);
  const percentOff = Number.isFinite(pct) ? Math.min(MAX_PERCENT_OFF, Math.max(1, Math.round(pct))) : DEFAULT_SALE_SETTINGS.percentOff;
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === "string" && s.length > 0) : []);
  const endsOn = typeof raw.endsOn === "string" && saleEndsAt(raw.endsOn) ? raw.endsOn : null;
  const priceSource: SalePriceSource = raw.priceSource === "reference" ? "reference" : "percent";
  return { scope, priceSource, percentOff, mineralIds: strings(raw.mineralIds), pieceTypes: strings(raw.pieceTypes), endsOn, popup: raw.popup === true };
}
