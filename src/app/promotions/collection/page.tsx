import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { PAGE_SEO, fill } from "@/lib/seo-copy";
import { notFound } from "next/navigation";
import { getMarket, redirectInMarket } from "@/lib/market";
import Link from "@/components/ui/MarketLink";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { getPageVisibility, marketVisibilityKey } from "@/lib/page-visibility";
import { getSeasonalContent } from "@/lib/page-content";
import { getPromotionItems, getSaleCollection, type SaleCard } from "@/lib/promotion-items";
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
  const copy = content.themes[content.activeTheme];
  const sale = content.sales[content.activeTheme];
  const endsAt = saleEndsAt(sale.endsOn);
  // Everything on sale and in stock — hand-picked items and the sale-wide
  // rule alike (see getSaleCollection). Nothing to show, or the sale is
  // over: back to the hero, which says so.
  const { gems, gemTotal, jewelry, jewelryTotal } = await getSaleCollection(market);
  if ((gemTotal === 0 && jewelryTotal === 0) || hasSaleEnded(endsAt)) await redirectInMarket("/promotions");

  const offer =
    sale.scope !== "none" && sale.priceSource === "percent"
      ? `${sale.percentOff}% off ${sale.scope === "all" ? "everything" : "selected pieces"}`
      : "Special prices for a limited time";

  return (
    <div className="relative overflow-hidden" style={look.background}>
      <PromotionBackdrop theme={content.activeTheme} />

      <div className="relative z-10 mx-auto max-w-6xl px-5 pb-24 pt-28 sm:px-8 sm:pt-32">
        <Link href="/promotions" className={`inline-flex items-center gap-1.5 text-sm underline-offset-4 hover:underline ${look.body}`}>
          <ArrowLeft size={14} /> Back
        </Link>

        <header className="mx-auto mt-6 max-w-2xl text-center">
          <p className="text-xs uppercase tracking-[0.35em]" style={look.kicker}>{themeName(theme)} Sale</p>
          <h1 className={`mt-3 font-serif text-4xl leading-tight sm:text-5xl ${look.heading}`}>{copy.heading}</h1>
        </header>

        {/* The offer and countdown on a card of the site's own surface, so it
            reads the same on a dark or light seasonal hero. */}
        <div className="mx-auto mt-8 max-w-md rounded-3xl border border-gold/25 bg-surface/95 p-6 text-center shadow-[0_24px_60px_-28px_rgba(0,0,0,0.5)] backdrop-blur">
          <p className="inline-flex rounded-full bg-gold/10 px-4 py-1.5 text-sm font-medium text-gold-deep ring-1 ring-gold/20">{offer}</p>
          {endsAt && <SaleCountdown endsAt={endsAt.toISOString()} variant="tiles" className="mt-5" />}
          {(gemTotal > 0 && jewelryTotal > 0) && (
            <div className="mt-5 flex justify-center gap-2 text-sm">
              <a href="#sale-gemstones" className="rounded-full px-3 py-1.5 text-charcoal/70 ring-1 ring-border-subtle transition-colors hover:text-charcoal hover:ring-gold/40">Gemstones · {gemTotal}</a>
              <a href="#sale-jewelry" className="rounded-full px-3 py-1.5 text-charcoal/70 ring-1 ring-border-subtle transition-colors hover:text-charcoal hover:ring-gold/40">Jewelry · {jewelryTotal}</a>
            </div>
          )}
        </div>

        <SaleSection id="sale-gemstones" title="Gemstones" cards={gems} total={gemTotal} viewAllHref="/gems?promotional=1" headingClass={look.heading} bodyClass={look.body} />
        <SaleSection id="sale-jewelry" title="Jewelry" cards={jewelry} total={jewelryTotal} viewAllHref="/jewelry?promotional=1" headingClass={look.heading} bodyClass={look.body} />
      </div>
    </div>
  );
}

function SaleSection({ id, title, cards, total, viewAllHref, headingClass, bodyClass }: { id: string; title: string; cards: SaleCard[]; total: number; viewAllHref: string; headingClass: string; bodyClass: string }) {
  if (cards.length === 0) return null;
  return (
    <section id={id} className="mt-16 scroll-mt-28">
      <div className="flex items-end justify-between gap-4">
        <h2 className={`font-serif text-3xl ${headingClass}`}>{title}</h2>
        {total > cards.length && (
          <Link href={viewAllHref} className={`inline-flex items-center gap-1 text-sm underline-offset-4 hover:underline ${bodyClass}`}>
            View all {total} <ArrowRight size={14} />
          </Link>
        )}
      </div>
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4">
        {cards.map((card) => (
          <PromotionItemCard key={card.id} name={card.name} href={card.href} imageUrl={card.imageUrl} promoPrice={card.promoPrice} regularPrice={card.regularPrice} />
        ))}
      </div>
      {total > cards.length && (
        <div className="mt-8 text-center">
          <LinkButton href={viewAllHref} variant="gold">View all {total} sale {title.toLowerCase()}</LinkButton>
        </div>
      )}
    </section>
  );
}
