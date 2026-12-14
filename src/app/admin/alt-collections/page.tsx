import { prisma } from "@/lib/prisma";
import { getPageVisibilities } from "@/lib/page-visibility";
import { getAllSubcultureContent } from "@/lib/subculture-content";
import { getCollectionItems, collectionItemLabel } from "@/lib/subculture-items";
import { getAllCollections } from "@/lib/collections";
import { SUBCULTURE_LIST } from "@/lib/subculture-collections";
import { METAL_TYPES } from "@/lib/gem-constants";
import { SubcultureContentForm } from "@/components/admin/SubcultureContentForm";
import { BackLink } from "@/components/admin/BackLink";

function pieceTypeLabel(pieceType: string): string {
  return pieceType.charAt(0) + pieceType.slice(1).toLowerCase();
}

function metalTypeLabel(metalType: string): string {
  return METAL_TYPES.find((m) => m.value === metalType)?.label ?? metalType;
}

export default async function AdminAltCollectionsPage() {
  const collections = await getAllCollections();
  const keys = collections.map((c) => c.key);
  const [contentByCollection, visibilities, gemstoneRows, jewelryRows, items] = await Promise.all([
    getAllSubcultureContent(collections),
    getPageVisibilities(keys),
    prisma.gemstone.findMany({
      select: { id: true, name: true, market: true, caratWeight: true, mineral: { select: { name: true } }, cut: { select: { name: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.jewelryPiece.findMany({
      select: { id: true, name: true, market: true, pieceType: true, metalType: true, metalPurity: true },
      orderBy: { name: "asc" },
    }),
    getCollectionItems(),
  ]);

  // Each item is tagged with its store: a collection page shows a visitor only
  // the items of their own storefront, so the same collection can hold
  // international items (shown on the main site) and Sri Lanka items (on /lk).
  const storeTag = (market: string) => (market === "lk" ? " [Sri Lanka]" : " [International]");
  const gemstones = gemstoneRows.map((g) => ({ id: g.id, name: g.name + storeTag(g.market), specs: `${g.caratWeight}ct ${g.mineral.name}, ${g.cut.name}` }));
  const jewelry = jewelryRows.map((j) => ({
    id: j.id,
    name: j.name + storeTag(j.market),
    specs: `${pieceTypeLabel(j.pieceType)}, ${metalTypeLabel(j.metalType)}${j.metalPurity ? ` ${j.metalPurity}` : ""}`,
  }));

  const itemsByCollection: Record<string, { id: string; label: string; featured: boolean }[]> = Object.fromEntries(keys.map((key) => [key, []]));
  for (const item of items) {
    const key = item.collection;
    if (!itemsByCollection[key]) continue; // ignore any row whose collection key no longer exists
    itemsByCollection[key].push({ id: item.id, label: collectionItemLabel(item), featured: item.featured });
  }

  return (
    <div>
      <BackLink href="/admin" label="Back to Dashboard" />
      <h1 className="font-serif text-3xl text-charcoal">Collections</h1>
      <p className="mt-1 text-sm text-charcoal/60">
        Themed landing pages at /collections/&lt;slug&gt;. Five come built in; create your own with{" "}
        <strong>+ New collection</strong>, picking one of the five looks for its colours and style. None appear in the
        main site navigation. A collection shows only once it is switched Live and has at least one published item
        for that store — otherwise it hides itself.
      </p>

      <div className="mt-8">
        <SubcultureContentForm
          collections={collections}
          looks={SUBCULTURE_LIST.map((l) => ({ key: l.key, label: l.label, emoji: l.emoji }))}
          contentByCollection={contentByCollection}
          visibilityByCollection={visibilities as Record<string, "HIDDEN" | "COMING_SOON" | "LIVE">}
          gemstones={gemstones}
          jewelry={jewelry}
          itemsByCollection={itemsByCollection}
        />
      </div>
    </div>
  );
}
