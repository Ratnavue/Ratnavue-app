import { formatPrice } from "@/lib/utils";

// Gem listings that are a lot: several stones sold together, whole. Pure,
// safe for client components. (Not StockLot, which is the private record of
// what the admin bought: a lot listing may or may not be mapped to one.)
//
// What checkout charges is always retailPrice/lkrRetailPrice, like any other
// gem. For a lot priced per carat that's worked out on save: the per-carat
// price times the total weight, or the special whole-lot price if one is set.

export interface LotListing {
  isLot?: boolean | null;
  stoneCount?: number | null;
  /** In the listing's own currency. Null when the lot has just one price. */
  pricePerCarat?: number | null;
  caratWeight: number;
}

/** Per-carat price times total weight, in whole dollars/rupees (as prices are
 * shown). Null unless it's a lot priced per carat. */
export function lotRegularPrice(gem: LotListing): number | null {
  return gem.isLot && gem.pricePerCarat ? Math.round(gem.pricePerCarat * gem.caratWeight) : null;
}

/** The price to strike through when the whole lot is going for less. */
export function lotPriceBefore(gem: LotListing, charged: number | null | undefined): number | null {
  const regular = lotRegularPrice(gem);
  return regular !== null && charged != null && charged < regular ? regular : null;
}

/** Keeps the cents a low per-carat price may have. */
export function formatPerCarat(amount: number, currency: "USD" | "LKR"): string {
  if (Number.isInteger(amount)) return formatPrice(amount, currency);
  const text = amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency === "LKR" ? `Rs ${text}` : `$${text}`;
}

/** The weight to draw one stone at: a lot's total would draw a giant. */
export function drawnCarats(gem: LotListing): number {
  if (!gem.isLot) return gem.caratWeight;
  return gem.stoneCount ? gem.caratWeight / gem.stoneCount : 1;
}
