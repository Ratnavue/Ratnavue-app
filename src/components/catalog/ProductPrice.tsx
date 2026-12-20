"use client";

import { formatPrice } from "@/lib/utils";
import { useCurrency } from "@/components/providers/MarketProvider";
import type { ActivePromotion } from "@/lib/promotion-items";
import { useTranslations } from "next-intl";
import { savingsOf } from "@/lib/promotion-sale";
import { SaleCountdown } from "@/components/promotions/SaleCountdown";
import { localizedThemeName } from "@/lib/seasonal-i18n";

interface ProductPriceProps {
  price: number | null;
  showPrice: boolean;
  /** The retail direct-purchase price — additive to price/showPrice, not a
   * replacement (see CardPrice's own doc comment for the full rationale).
   * Preferred for display whenever it's set. */
  retailPrice?: number | null;
  promotion: ActivePromotion | null;
}

// Same "price display is opt-in per item" rule the rest of the catalog
// follows: an active promotion always shows its own promoPrice (that's
// the point — it's what a customer would actually pay), but the regular
// price only appears struck through alongside it when the item has
// separately opted into public pricing (showPrice, or has a retailPrice)
// and that price is actually higher than the promo one.
export function ProductPrice({ price, showPrice, retailPrice, promotion }: ProductPriceProps) {
  const currency = useCurrency();
  const t = useTranslations("sale");
  const themes = useTranslations("seasonalThemes");
  const displayPrice = retailPrice ?? price;
  const displayable = retailPrice != null || showPrice;

  if (promotion) {
    const savings = displayable ? savingsOf(displayPrice, promotion.promoPrice) : null;
    return (
      <div className="mt-2">
        <div className="flex flex-wrap items-baseline gap-3">
          <p className="font-serif text-2xl text-gold-deep">{formatPrice(promotion.promoPrice, currency)}</p>
          {savings && <p className="text-lg text-charcoal/65 line-through">{formatPrice(displayPrice!, currency)}</p>}
          <span className="rounded-full bg-gold/15 px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wide text-gold-deep">
            {t("saleLabel", { theme: promotion.themeKey ? localizedThemeName(promotion.themeKey, themes) : promotion.themeLabel })}
          </span>
        </div>
        {savings && (
          <p className="mt-1 text-sm font-medium text-gold-deep">
            {t("savePercent", { amount: formatPrice(savings.amount, currency), percent: savings.percent })}
          </p>
        )}
        {promotion.endsAt && <SaleCountdown endsAt={promotion.endsAt} className="mt-2 text-charcoal/70" />}
      </div>
    );
  }

  if (displayable && displayPrice != null) {
    return <p className="mt-2 font-serif text-2xl text-gold-deep">{formatPrice(displayPrice, currency)}</p>;
  }

  return null;
}
