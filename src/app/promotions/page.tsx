import type { Metadata } from "next";
import { MAX_PAGE_DESCRIPTION_LENGTH, metaDescription, pageMetadata } from "@/lib/seo";
import { PAGE_SEO } from "@/lib/seo-copy";
import { notFound } from "next/navigation";
import Link from "@/components/ui/MarketLink";
import { getPageVisibility, marketVisibilityKey } from "@/lib/page-visibility";
import { getMarket } from "@/lib/market";
import { getSeasonalContent } from "@/lib/page-content";
import { getActivePromotionMaps } from "@/lib/promotion-items";
import { SEASONAL_THEMES, themeLook } from "@/lib/seasonal-themes";
import { PromotionBackdrop } from "@/components/seasonal/PromotionBackdrop";
import { RichText } from "@/components/ui/RichText";
import { ArrowRight } from "lucide-react";
import { SaleOfferCard, saleOfferLabel } from "@/components/promotions/SaleOfferCard";
import { hasSaleEnded, saleEndsAt } from "@/lib/promotion-sale";
import { localizedTheme } from "@/lib/seasonal-i18n";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const market = await getMarket();
  const visibility = await getPageVisibility(marketVisibilityKey("seasonal", market));
  if (visibility === "HIDDEN") return {};
  const content = await getSeasonalContent(market);
  const copy = localizedTheme(content.activeTheme, content.themes[content.activeTheme], await getTranslations("seasonalThemes"));
  if (visibility === "COMING_SOON") return pageMetadata(PAGE_SEO.promotionsComingSoon);
  return pageMetadata({ title: copy.heading, description: metaDescription(copy.body, MAX_PAGE_DESCRIPTION_LENGTH) });
}

export default async function PromotionsPage() {
  const market = await getMarket();
  const visibility = await getPageVisibility(marketVisibilityKey("seasonal", market));
  // HIDDEN reads as though the route doesn't exist at all — no teaser,
  // no hint of what's coming, matching a page an admin hasn't touched yet.
  if (visibility === "HIDDEN") notFound();

  const [content, themeT, t, saleT] = await Promise.all([getSeasonalContent(market), getTranslations("seasonalThemes"), getTranslations("promotions"), getTranslations("sale")]);
  // The predefined copy in the visitor's language; an admin's own wording as typed.
  const copy = localizedTheme(content.activeTheme, content.themes[content.activeTheme], themeT);
  const theme = SEASONAL_THEMES[content.activeTheme];
  const look = themeLook(theme);
  const isComingSoon = visibility === "COMING_SOON";
  // The sale's end date stops every sale price on its own (see
  // getActivePromotionMaps); the page stays up, saying so, until an admin
  // switches it off.
  const sale = content.sales[content.activeTheme];
  const endsAt = saleEndsAt(sale.endsOn);
  const saleEnded = hasSaleEnded(endsAt);
  // Anything on sale right now (hand-picked or the sale-wide rule) — the
  // full collection, with photos and prices, is /promotions/collection.
  const promotions = isComingSoon ? null : await getActivePromotionMaps(market);
  const hasSomethingToShop = !!promotions && promotions.gemstonePrices.size + promotions.jewelryPrices.size > 0;

  return (
    // min-h-dvh (not a fixed height) — fills exactly one screen on both
    // desktop and mobile with the fixed Navbar overlapping its top edge,
    // same full-bleed treatment as the homepage hero, but grows instead
    // of clipping if an admin's own copy ever runs long on a short
    // viewport.
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden" style={look.background}>
      <PromotionBackdrop theme={content.activeTheme} />

      <div className="relative z-10 mx-auto max-w-xl px-5 py-24 text-center sm:px-8">
        <p className="text-xs uppercase tracking-[0.35em]" style={look.kicker}>
          {isComingSoon ? t("comingSoonKicker") : copy.kicker}
        </p>
        <h1 className={`mt-4 font-serif text-4xl leading-tight sm:text-5xl ${look.heading}`}>
          {isComingSoon ? t("comingSoonHeading") : copy.heading}
        </h1>
        <RichText text={isComingSoon ? t("comingSoonBody") : copy.body} className={`mt-5 ${look.body}`} />
        {/* The same offer card as /promotions/collection: offer, countdown
            tiles and a button to the collection — only when something is
            actually on sale. Once the sale ends, a card saying so instead. */}
        {!isComingSoon && saleEnded && (
          <div className="mx-auto mt-10 max-w-md rounded-3xl border border-gold/25 bg-surface/95 p-6 text-center shadow-[0_24px_60px_-28px_rgba(0,0,0,0.5)] backdrop-blur">
            <p className="font-serif text-2xl text-charcoal">{t("endedTitle")}</p>
            <p className="mt-2 text-sm text-charcoal/65">{t("endedBody")}</p>
            <Link href="/gems" className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-gold-deep underline-offset-4 hover:underline">
              {t("browseGems")} <ArrowRight size={14} aria-hidden />
            </Link>
          </div>
        )}
        {!isComingSoon && !saleEnded && hasSomethingToShop && (
          <SaleOfferCard offer={saleOfferLabel(sale, saleT)} endsAt={endsAt} className="mt-10">
            <Link
              href="/promotions/collection"
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gold px-6 py-3 text-sm font-medium text-night shadow-[0_12px_30px_-12px_var(--color-gold)] transition-colors hover:bg-gold-soft"
            >
              {copy.ctaLabel}
              <ArrowRight size={16} aria-hidden />
            </Link>
          </SaleOfferCard>
        )}
        {isComingSoon && (
          <div className="mt-8">
            <Link href="/" className={`text-sm underline underline-offset-4 ${look.body}`}>
              {t("backHome")}
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
