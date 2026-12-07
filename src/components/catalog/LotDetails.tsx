"use client";

import { useTranslations } from "next-intl";
import { useCurrency } from "@/components/providers/MarketProvider";
import { formatPerCarat, lotPriceBefore, type LotListing } from "@/lib/gem-lot";
import { formatPrice } from "@/lib/utils";

export function LotBadge() {
  const t = useTranslations("catalog.lot");
  return <span className="rounded-full bg-gold px-2 py-0.5 text-[10px] font-medium tracking-wide text-night sm:px-2.5 sm:text-[11px]">{t("badge")}</span>;
}

/** A card's extra details for a lot: how many stones, price per carat. */
export function LotSpecTags({ gem }: { gem: LotListing }) {
  const t = useTranslations("catalog.lot");
  const currency = useCurrency();
  return (
    <>
      {gem.stoneCount && <span>{t("stones", { count: gem.stoneCount })}</span>}
      {gem.pricePerCarat && <span>{t("perCarat", { price: formatPerCarat(gem.pricePerCarat, currency) })}</span>}
    </>
  );
}

/** Under the product page's price: how a lot's price is made up. */
export function LotPriceDetails({ gem, charged, promoted }: { gem: LotListing; charged: number | null; promoted: boolean }) {
  const t = useTranslations("catalog.lot");
  const currency = useCurrency();
  const before = promoted ? null : lotPriceBefore(gem, charged);
  return (
    <div className="mt-1 space-y-1 text-sm text-charcoal/75">
      {before !== null && (
        <p className="flex flex-wrap items-baseline gap-2">
          <span className="rounded-full bg-gold/15 px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wide text-gold-deep">{t("special")}</span>
          <span className="text-charcoal/65 line-through">{formatPrice(before, currency)}</span>
        </p>
      )}
      <p>
        {gem.pricePerCarat ? `${t("perCarat", { price: formatPerCarat(gem.pricePerCarat, currency) })} × ${gem.caratWeight} ct` : t("wholeLot")}
      </p>
    </div>
  );
}
