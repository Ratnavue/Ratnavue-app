import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PAGE_SEO } from "@/lib/seo-copy";
import { pageMetadata } from "@/lib/seo";
import Link from "@/components/ui/MarketLink";
import { getGemstones, getJewelry } from "@/lib/catalog";
import { getActivePromotionMaps } from "@/lib/promotion-items";
import { getWishlistedIds } from "@/lib/wishlist";
import { auth } from "@/lib/auth";
import { getMarket } from "@/lib/market";
import { GemResults } from "@/components/catalog/GemResults";
import { JewelryResults } from "@/components/catalog/JewelryResults";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { Pagination } from "@/components/ui/Pagination";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: PAGE_SEO.search.title,
    description: PAGE_SEO.search.description,
    noindex: true,
  });
}

// A shopper typing into the new header search (see HeaderSearch.tsx) has no
// way to know up front whether what they're after is a loose stone or a
// finished piece, so this queries both catalogs at once with the same term
// rather than making them pick a catalog first. Reuses getGemstones/getJewelry
// exactly as /gems and /jewelry do, just without any of their other filters.
export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const [sp, market] = await Promise.all([searchParams, getMarket()]);
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const [t, tCrumb] = await Promise.all([getTranslations("search"), getTranslations("breadcrumb")]);

  if (!q) {
    return (
      <div className="mx-auto max-w-3xl px-5 pb-24 pt-10 text-center sm:px-8">
        <p className="text-xs uppercase tracking-widest text-gold-deep">{t("kicker")}</p>
        <h1 className="mt-2 font-serif text-3xl text-charcoal">{t("emptyTitle")}</h1>
        <p className="mt-3 text-charcoal/60">{t("hint")}</p>
      </div>
    );
  }

  const gemPage = typeof sp.gemPage === "string" ? Number(sp.gemPage) : undefined;
  const jewelryPage = typeof sp.jewelryPage === "string" ? Number(sp.jewelryPage) : undefined;

  const session = await auth();
  const [
    { items: gems, total: gemTotal, page: gemCurrentPage, totalPages: gemTotalPages },
    { items: pieces, total: jewelryTotal, page: jewelryCurrentPage, totalPages: jewelryTotalPages },
    promotions,
    wishlistedIds,
  ] = await Promise.all([
    getGemstones({ q, sort: "newest", market, page: gemPage }),
    getJewelry({ q, sort: "newest", market, page: jewelryPage }),
    getActivePromotionMaps(market),
    getWishlistedIds(session?.user?.id),
  ]);

  const noResults = gemTotal === 0 && jewelryTotal === 0;

  return (
    <div className="mx-auto max-w-[120rem] px-5 py-12 sm:px-8 lg:px-12 xl:px-16">
      <Breadcrumbs items={[{ label: tCrumb("home"), href: "/" }, { label: tCrumb("search") }]} />
      <div className="mb-10">
        <p className="text-xs uppercase tracking-widest text-gold-deep">{t("resultsKicker")}</p>
        <h1 className="mt-2 font-serif text-4xl text-charcoal">&ldquo;{q}&rdquo;</h1>
        {!noResults && (
          <p className="mt-3 text-charcoal/65">
            {t("counts", { gems: gemTotal, jewelry: jewelryTotal })}
          </p>
        )}
      </div>

      {noResults ? (
        <p className="py-20 text-center text-charcoal/65">
          {t.rich("noResults", {
            q,
            gems: (chunks) => <Link href="/gems" className="text-gold-deep underline underline-offset-2 hover:text-charcoal">{chunks}</Link>,
            jewelry: (chunks) => <Link href="/jewelry" className="text-gold-deep underline underline-offset-2 hover:text-charcoal">{chunks}</Link>,
          })}
        </p>
      ) : (
        <div className="space-y-16">
          {gems.length > 0 && (
            <section>
              <h2 className="mb-6 font-serif text-2xl text-charcoal">{t("gems")}</h2>
              <GemResults
                gems={gems.map((gem) => ({ ...gem, promoPrice: promotions.gemstonePrices.get(gem.id) ?? null }))}
                wishlistedIds={wishlistedIds}
                isAuthenticated={!!session?.user}
              />
              <Pagination currentPage={gemCurrentPage} totalPages={gemTotalPages} searchParams={sp} paramName="gemPage" />
            </section>
          )}
          {pieces.length > 0 && (
            <section>
              <h2 className="mb-6 font-serif text-2xl text-charcoal">{t("jewelry")}</h2>
              <JewelryResults
                pieces={pieces.map((piece) => ({ ...piece, promoPrice: promotions.jewelryPrices.get(piece.id) ?? null }))}
                wishlistedIds={wishlistedIds}
                isAuthenticated={!!session?.user}
              />
              <Pagination currentPage={jewelryCurrentPage} totalPages={jewelryTotalPages} searchParams={sp} paramName="jewelryPage" />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
