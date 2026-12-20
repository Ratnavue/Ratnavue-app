import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { PAGE_SEO, fill } from "@/lib/seo-copy";
import { notFound } from "next/navigation";
import { getMarket, redirectInMarket } from "@/lib/market";
import Link from "@/components/ui/MarketLink";
import { ArrowLeft } from "lucide-react";
import { getPageVisibility, marketVisibilityKey } from "@/lib/page-visibility";
import { getSeasonalContent } from "@/lib/page-content";
import { getPromotionItems, promotionItemLabel, regularDisplayPrice } from "@/lib/promotion-items";
import { hasSaleEnded, saleEndsAt } from "@/lib/promotion-sale";
import { SaleCountdown } from "@/components/promotions/SaleCountdown";
import { LinkButton } from "@/components/ui/Button";
import { SEASONAL_THEMES, themeLook, themeName } from "@/lib/seasonal-themes";
import { PromotionBackdrop } from "@/components/seasonal/PromotionBackdrop";
import { PromotionItemCard } from "@/components/promotions/PromotionItemCard";

export async function generateMetadata(): Promise<Metadata> {
  const market = await getMarket();
  const visibility = await getPageVisibility(marketVisibilityKey("seasonal", market));
  if (visibility !== "LIVE") return {};
  const content = await getSeasonalContent(market);
  // An empty collection redirects to /promotions (see the page below) — and
  // because the page streams, that redirect happens client-side after a 200.
  // Keep it out of the index so the empty URL never ranks on its own.
  const sale = content.sales[content.activeTheme];
  const empty = sale.scope === "none" && (await getPromotionItems(content.activeTheme, market)).length === 0;
  if (empty || hasSaleEnded(saleEndsAt(sale.endsOn))) return { robots: { index: false, follow: true } };
  const label = themeName(SEASONAL_THEMES[content.activeTheme]);
  return pageMetadata({
    title: fill(PAGE_SEO.promotionsCollection.title, { label }),
    description: fill(PAGE_SEO.promotionsCollection.description, { label }),
  });
}

export default async function PromotionsCollectionPage() {
  const market = await getMarket();
  const visibility = await getPageVisibility(marketVisibilityKey("seasonal", market));
  // Hidden reads as though this route doesn't exist either — same rule
  // as /promotions itself.
  if (visibility === "HIDDEN") notFound();
  // Coming Soon means there's genuinely nothing to browse yet — send
  // back to the hero's own teaser rather than an empty animated page.
  if (visibility === "COMING_SOON") await redirectInMarket("/promotions");

  const content = await getSeasonalContent(market);
  const theme = SEASONAL_THEMES[content.activeTheme];
  const look = themeLook(theme);
  const items = await getPromotionItems(content.activeTheme, market);
  // Reachable directly (a bookmarked link, back-button after an admin
  // clears the collection) even when /promotions' own button wouldn't
  // currently show — same "nothing here to show" redirect as Coming Soon.
  // A sale-wide percentage counts as something to shop too, even with no
  // hand-picked items. Once the sale has ended there's nothing on sale.
  const sale = content.sales[content.activeTheme];
  const endsAt = saleEndsAt(sale.endsOn);
  const saleGems = sale.scope === "all" || (sale.scope === "categories" && sale.mineralIds.length > 0);
  const saleJewelry = sale.scope === "all" || (sale.scope === "categories" && sale.pieceTypes.length > 0);
  if ((items.length === 0 && !saleGems && !saleJewelry) || hasSaleEnded(endsAt)) await redirectInMarket("/promotions");

  return (
    // No forced min-h-dvh here — this is a content page, not a hero, so
    // its height follows the actual collection (a min-h-dvh with two
    // cards left the animated background stretching across a mostly
    // empty screen, which read as broken rather than intentional). The
    // background still covers however tall that content turns out to be.
    <div className="relative overflow-hidden" style={look.background}>
      <PromotionBackdrop theme={content.activeTheme} />

      <div className="relative z-10 mx-auto max-w-6xl px-5 pb-28 pt-28 sm:px-8 sm:pt-32">
        <Link
          href="/promotions"
          className={`inline-flex items-center gap-1.5 text-sm underline-offset-4 hover:underline ${look.body}`}
        >
          <ArrowLeft size={14} /> Back
        </Link>

        <div className="mt-6 text-center">
          <p className="text-xs uppercase tracking-[0.35em]" style={look.kicker}>{themeName(theme)} Collection</p>
          <h1 className={`mt-3 font-serif text-4xl leading-tight sm:text-5xl ${look.heading}`}>
            Featured at a Special Price
          </h1>
          {endsAt && <SaleCountdown endsAt={endsAt.toISOString()} className={`mt-4 justify-center ${look.body}`} />}
          {(saleGems || saleJewelry) && (
            <div className="mt-6">
              <p className={`text-lg ${look.body}`}>
                {sale.priceSource === "reference" ? "Special prices on" : `${sale.percentOff}% off`} {sale.scope === "all" ? "everything" : "selected pieces"} for a limited time.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-3">
                {saleGems && <LinkButton href="/gems?promotional=1" variant="gold">Shop sale gemstones</LinkButton>}
                {saleJewelry && <LinkButton href="/jewelry?promotional=1" variant="gold">Shop sale jewelry</LinkButton>}
              </div>
            </div>
          )}
        </div>

        {/* Centered flex-wrap with fixed-ish card widths, not a strict
            grid — a strict grid left two or three cards stranded in the
            first column(s) with a wide empty track beside them. This
            centers whatever number of cards there are as its own group,
            and still wraps into tidy rows once there are enough to fill
            them. */}
        <div className="mt-12 flex flex-wrap justify-center gap-6">
          {items.map((item) => {
            const media = item.gemstone?.media ?? item.jewelry?.media ?? [];
            const product = item.gemstone ?? item.jewelry;
            const href = item.gemstone ? `/gems/${item.gemstone.slug}` : `/jewelry/${item.jewelry!.slug}`;
            const regularPrice = product ? regularDisplayPrice(product, market) : null;
            return (
              <div key={item.id} className="w-[46%] min-w-[150px] sm:w-56 lg:w-64">
                <PromotionItemCard
                  name={promotionItemLabel(item)}
                  href={href}
                  imageUrl={media[0]?.url}
                  promoPrice={item.promoPrice}
                  regularPrice={regularPrice}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
