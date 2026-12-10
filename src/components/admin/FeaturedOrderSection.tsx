import { prisma } from "@/lib/prisma";
import { getActivePromotionMaps } from "@/lib/promotion-items";
import { pricesForMarket } from "@/lib/market-pricing";
import { FEATURED_LIMIT, FEATURED_ORDER_BY } from "@/lib/featured-order";
import { SPECIALTY_TAGS_INCLUDE } from "@/lib/gem-constants";
import { pieceTypeLabel } from "@/lib/jewelry-categories";
import type { Market } from "@/lib/market-shared";
import { GemCard } from "@/components/catalog/GemCard";
import { JewelryCard } from "@/components/catalog/JewelryCard";
import { FeaturedOrderManager } from "@/components/admin/FeaturedOrderManager";

// The Featured Gemstones and Featured Jewelry rows of one store's home page:
// every featured item (live or not) in its order, and the real store cards
// for the preview — built here the same way app/page.tsx builds them.
export async function FeaturedOrderSection({ market, showGems, showJewelry }: { market: Market; showGems: boolean; showJewelry: boolean }) {
  const [rawGems, rawJewelry, { gemstonePrices, jewelryPrices }] = await Promise.all([
    prisma.gemstone.findMany({
      where: { isFeatured: true, market },
      orderBy: FEATURED_ORDER_BY,
      include: { mineral: true, cut: true, clarityGrade: true, treatment: true, origin: true, specialtyTags: SPECIALTY_TAGS_INCLUDE, media: { orderBy: { sortOrder: "asc" } } },
    }),
    prisma.jewelryPiece.findMany({
      where: { isFeatured: true, market },
      orderBy: FEATURED_ORDER_BY,
      include: { media: { orderBy: { sortOrder: "asc" } } },
    }),
    getActivePromotionMaps(market),
  ]);
  const gems = pricesForMarket(rawGems, market);
  const jewelry = pricesForMarket(rawJewelry, market);
  const photo = (media: { url: string; isPrimary: boolean; type: string }[]) =>
    (media.find((m) => m.isPrimary) ?? media.find((m) => m.type === "IMAGE") ?? media[0])?.url;

  return (
    <div className="space-y-12">
      <FeaturedOrderManager
        market={market}
        kind="gemstone"
        title="Featured Gemstones"
        limit={FEATURED_LIMIT}
        showing={showGems}
        items={gems.map((gem) => ({
          id: gem.id,
          name: gem.name,
          detail: `${gem.mineral.name} · ${gem.caratWeight} ct`,
          live: gem.isPublished,
          thumbUrl: photo(gem.media),
        }))}
        cards={Object.fromEntries(
          gems.map((gem) => [
            gem.id,
            <GemCard
              key={gem.id}
              slug={gem.slug}
              name={gem.name}
              mineralName={gem.mineral.name}
              cutSlug={gem.cut.slug}
              cutName={gem.cut.name}
              caratWeight={gem.caratWeight}
              isLot={gem.isLot}
              stoneCount={gem.stoneCount}
              pricePerCarat={gem.pricePerCarat}
              colorHue={gem.colorHue}
              colorLightness={gem.colorLightness}
              claritySlug={gem.clarityGrade.slug}
              clarityName={gem.clarityGrade.name}
              treatmentName={gem.treatment.name}
              isCeylon={gem.origin.isCeylon}
              specialties={gem.specialtyTags}
              stockStatus={gem.stockStatus}
              primaryImageUrl={gem.media.find((m) => m.isPrimary)?.url ?? gem.media[0]?.url}
              price={gem.price}
              showPrice={gem.showPrice}
              retailPrice={gem.retailPrice}
              promoPrice={gemstonePrices.get(gem.id)}
            />,
          ]),
        )}
      />
      <FeaturedOrderManager
        market={market}
        kind="jewelry"
        title="Featured Jewelry"
        limit={FEATURED_LIMIT}
        showing={showJewelry}
        items={jewelry.map((piece) => ({
          id: piece.id,
          name: piece.name,
          detail: pieceTypeLabel(piece.pieceType),
          live: piece.isPublished,
          thumbUrl: photo(piece.media),
        }))}
        cards={Object.fromEntries(
          jewelry.map((piece) => [
            piece.id,
            <JewelryCard
              key={piece.id}
              slug={piece.slug}
              name={piece.name}
              pieceType={piece.pieceType}
              metalType={piece.metalType}
              stockStatus={piece.stockStatus}
              primaryImageUrl={piece.media.find((m) => m.isPrimary)?.url ?? piece.media[0]?.url}
              price={piece.price}
              showPrice={piece.showPrice}
              retailPrice={piece.retailPrice}
              promoPrice={jewelryPrices.get(piece.id)}
            />,
          ]),
        )}
      />
    </div>
  );
}
