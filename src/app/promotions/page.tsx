import type { Metadata } from "next";
import { MAX_PAGE_DESCRIPTION_LENGTH, metaDescription, pageMetadata } from "@/lib/seo";
import { PAGE_SEO } from "@/lib/seo-copy";
import { notFound } from "next/navigation";
import Link from "@/components/ui/MarketLink";
import { getPageVisibility, marketVisibilityKey } from "@/lib/page-visibility";
import { getMarket } from "@/lib/market";
import { getSeasonalContent } from "@/lib/page-content";
import { countPromotionItems } from "@/lib/promotion-items";
import { SEASONAL_THEMES, themeLook } from "@/lib/seasonal-themes";
import { PromotionBackdrop } from "@/components/seasonal/PromotionBackdrop";
import { LinkButton } from "@/components/ui/Button";
import { RichText } from "@/components/ui/RichText";
import { SaleCountdown } from "@/components/promotions/SaleCountdown";
import { hasSaleEnded, saleEndsAt } from "@/lib/promotion-sale";

export async function generateMetadata(): Promise<Metadata> {
  const market = await getMarket();
  const visibility = await getPageVisibility(marketVisibilityKey("seasonal", market));
  if (visibility === "HIDDEN") return {};
  const content = await getSeasonalContent(market);
  const copy = content.themes[content.activeTheme];
  if (visibility === "COMING_SOON") return pageMetadata(PAGE_SEO.promotionsComingSoon);
  return pageMetadata({ title: copy.heading, description: metaDescription(copy.body, MAX_PAGE_DESCRIPTION_LENGTH) });
}

export default async function PromotionsPage() {
  const market = await getMarket();
  const visibility = await getPageVisibility(marketVisibilityKey("seasonal", market));
  // HIDDEN reads as though the route doesn't exist at all — no teaser,
  // no hint of what's coming, matching a page an admin hasn't touched yet.
  if (visibility === "HIDDEN") notFound();

  const content = await getSeasonalContent(market);
  const copy = content.themes[content.activeTheme];
  const theme = SEASONAL_THEMES[content.activeTheme];
  const look = themeLook(theme);
  const isComingSoon = visibility === "COMING_SOON";
  // Scoped to whichever theme is currently active — the same item can
  // sit in more than one theme's collection at once (see PromotionItem),
  // but a visitor only ever sees the one collection that matches what's
  // live right now. Just a count here — the full collection (with photos
  // and pricing) lives on its own page, /promotions/collection.
  const itemCount = isComingSoon ? 0 : await countPromotionItems(content.activeTheme, market);
  // The sale's end date stops every sale price on its own (see
  // getActivePromotionMaps); the page stays up, saying so, until an admin
  // switches it off.
  const sale = content.sales[content.activeTheme];
  const endsAt = saleEndsAt(sale.endsOn);
  const saleEnded = hasSaleEnded(endsAt);
  const hasSomethingToShop = itemCount > 0 || sale.scope !== "none";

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
          {isComingSoon ? "Coming Soon" : copy.kicker}
        </p>
        <h1 className={`mt-4 font-serif text-4xl leading-tight sm:text-5xl ${look.heading}`}>
          {isComingSoon ? "Something seasonal is on its way." : copy.heading}
        </h1>
        <RichText text={isComingSoon ? "Check back soon for a limited-time collection." : copy.body} className={`mt-5 ${look.body}`} />
        {/* Its own dedicated, still-animated page — never a link an
            admin typed by hand — and only shown at all once there's
            actually something in this theme's collection to send
            someone to. */}
        {!isComingSoon && saleEnded && (
          <p className={`mt-8 text-sm font-medium ${look.body}`}>This sale has ended. Thank you for shopping with us.</p>
        )}
        {!isComingSoon && !saleEnded && endsAt && (
          <SaleCountdown endsAt={endsAt.toISOString()} className={`mt-6 justify-center ${look.body}`} />
        )}
        {!isComingSoon && !saleEnded && hasSomethingToShop && (
          <div className="mt-8">
            <LinkButton href="/promotions/collection" variant="gold" size="lg">
              {copy.ctaLabel}
            </LinkButton>
          </div>
        )}
        {isComingSoon && (
          <div className="mt-8">
            <Link href="/" className={`text-sm underline underline-offset-4 ${look.body}`}>
              Back to Ratnavue
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
