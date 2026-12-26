import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/Badge";
import { LISTING_STATUSES, type ListingStatus } from "@/lib/item-number";

/** The Draft / Finished / Live picker on the gemstone and jewelry forms.
 * Submits "listingStatus"; only Live puts the item on the storefront. */
export function ListingStatusField({ defaultValue = "DRAFT" }: { defaultValue?: ListingStatus | string }) {
  const t = useTranslations("admin.catalog.listing");
  const initial = (LISTING_STATUSES as readonly string[]).includes(defaultValue) ? defaultValue : "DRAFT";
  return (
    <fieldset>
      <legend className="text-sm font-medium text-charcoal">{t("legend")}</legend>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        {LISTING_STATUSES.map((status) => (
          <label
            key={status}
            className={cn(
              "flex cursor-pointer items-start gap-2 rounded-lg border border-border-subtle bg-surface p-3 text-sm transition-colors",
              "has-[:checked]:border-gold has-[:checked]:bg-gold/10",
            )}
          >
            <input type="radio" name="listingStatus" value={status} defaultChecked={initial === status} className="mt-0.5 accent-gold" />
            <span>
              <span className="block font-medium text-charcoal">{t(`${status}.label`)}</span>
              <span className="mt-0.5 block text-xs text-charcoal/55">{t(`${status}.description`)}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export const LISTING_BADGE_STYLES: Record<ListingStatus, string> = {
  DRAFT: "bg-charcoal/5 text-charcoal/65 border-charcoal/15",
  FINISHED: "bg-sapphire-soft/15 text-sapphire border-sapphire-soft/30",
  LIVE: "bg-emerald-50 text-emerald-800 border-emerald-200",
};

export function ListingStatusBadge({ status }: { status: ListingStatus }) {
  const t = useTranslations("admin.catalog.listing");
  return <Badge className={LISTING_BADGE_STYLES[status]}>{t(`${status}.label`)}</Badge>;
}
