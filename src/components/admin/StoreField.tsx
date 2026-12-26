"use client";

import { useTranslations } from "next-intl";
import { Select, Label } from "@/components/ui/Field";

export type ListingMarket = "intl" | "lk";

// Which storefront a listing belongs to. A listing lives on exactly one — the
// international and Sri Lanka catalogs never overlap — so it's chosen when the
// listing is created and then fixed: an existing listing shows it read-only
// (moving one would strand its promotions, collections and carts on the other
// storefront). To list the same stone on both, add it once per store.
export function StoreField({
  market,
  onChange,
  locked,
  noun,
}: {
  market: ListingMarket;
  onChange: (next: ListingMarket) => void;
  locked: boolean;
  noun: "gemstone" | "piece";
}) {
  const t = useTranslations("admin.catalog.storeField");
  const ts = useTranslations("admin.store");
  return (
    <section className="rounded-xl border border-border-subtle bg-ivory-soft p-4">
      <Label htmlFor="market">{t("label")}</Label>
      {locked ? (
        <>
          <input type="hidden" name="market" value={market} />
          <p className="mt-1 text-sm font-medium text-charcoal">{ts(market)}</p>
          <p className="mt-1 text-xs text-charcoal/50">{t(`locked.${noun}`)}</p>
        </>
      ) : (
        <>
          <Select id="market" name="market" value={market} onChange={(e) => onChange(e.target.value as ListingMarket)} className="max-w-xs">
            <option value="intl">{t("intlOption")}</option>
            <option value="lk">{t("lkOption")}</option>
          </Select>
          <p className="mt-1 text-xs text-charcoal/50">{t(`choose.${noun}`)}</p>
        </>
      )}
    </section>
  );
}
