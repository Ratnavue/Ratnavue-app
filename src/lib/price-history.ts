import { prisma } from "@/lib/prisma";
import { actorName, logActivity } from "@/lib/activity";
import type { ListingRef } from "@/lib/stock";

type Prices = Partial<Record<"price" | "retailPrice" | "lkrPrice" | "lkrRetailPrice" | "costPrice" | "pricePerCarat", number | null>>;

const LABELS = { retailPrice: "Price", lkrRetailPrice: "Price", price: "Quote price", lkrPrice: "Quote price", pricePerCarat: "Price per carat", costPrice: "Cost" } as const;

/** Keeps the old and new value of every price that differs. `market` decides
 * the currency. `variant` names a size or style of a piece. */
export async function recordPriceChanges(user: { id?: string; name?: string | null; email?: string | null }, listing: ListingRef, item: { name: string; market: string; variant?: string }, before: Prices, after: Prices): Promise<void> {
  const changed = (Object.keys(LABELS) as (keyof typeof LABELS)[]).filter((key) => key in after && (before[key] ?? null) !== (after[key] ?? null));
  if (changed.length === 0) return;
  const currency = item.market === "lk" ? "LKR" : "USD";
  const what = item.variant ? ` (${item.variant})` : "";
  await prisma.priceChange.createMany({
    data: changed.map((key) => ({ ...listing, label: `${LABELS[key]}${what}`, oldAmount: before[key] ?? null, newAmount: after[key] ?? null, currency, byName: actorName(user) })),
  });
  await logActivity(user, `Changed the ${changed.map((k) => LABELS[k].toLowerCase()).join(" and ")} of ${item.name}${what}`, "gemstoneId" in listing ? `/admin/gems/${listing.gemstoneId}` : `/admin/jewelry/${listing.jewelryId}`);
}
