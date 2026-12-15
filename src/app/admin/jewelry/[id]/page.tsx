import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { hasStaffArea, hasMarketAccess } from "@/lib/rbac";
import { JewelryForm } from "@/components/admin/JewelryForm";
import { MediaManager } from "@/components/admin/MediaManager";
import { ArModelUploader } from "@/components/admin/ArModelUploader";
import { GemstoneLinkManager } from "@/components/admin/GemstoneLinkManager";
import { VariantManager } from "@/components/admin/VariantManager";
import { getActiveShippingWeightTiers } from "@/lib/shipping";
import { BackLink } from "@/components/admin/BackLink";
import { ListingRecords } from "@/components/admin/ledger/ItemRecords";
import { PieceMaking } from "@/components/admin/ledger/PieceMaking";
import { getListingLedger } from "@/lib/trade";
import { ItemQrPanel } from "@/components/admin/ItemQrPanel";
import { ListingStatusBadge } from "@/components/admin/ListingStatusField";
import { ProductSocialLinksSection } from "@/components/admin/ProductSocialLinksSection";
import { ListingViewsPanel } from "@/components/admin/ListingViewsPanel";
import Link from "next/link";
import { ScaledThankYouCard } from "@/components/admin/ThankYouCard";
import { getCardBusiness, getThankYouTemplates } from "@/lib/thank-you-cards";
import { pickTemplate } from "@/lib/thank-you-cards-shared";
import { getCollectionPickerData } from "@/lib/collection-membership";

export default async function EditJewelryPage({ params }: PageProps<"/admin/jewelry/[id]">) {
  const { id } = await params;
  const [piece, gemstones, shippingWeightTiers] = await Promise.all([
    prisma.jewelryPiece.findUnique({
      where: { id },
      include: {
        media: { orderBy: { sortOrder: "asc" } },
        gemstones: { include: { gemstone: true } },
        variants: { orderBy: { sortOrder: "asc" } },
      },
    }),
    prisma.gemstone.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    getActiveShippingWeightTiers(),
  ]);

  const user = (await auth())?.user;
  if (!piece || !user || !hasStaffArea(user, "catalog") || !hasMarketAccess(user, piece.market)) notFound();
  const staff = user.role === "STAFF";
  // Cost prices (the piece's, its variants', and any linked gemstone's)
  // never reach a STAFF member's browser, not even hidden.
  const initial = staff ? { ...piece, costPrice: null } : piece;
  const ledger = user.role === "ADMIN" ? await getListingLedger({ jewelryId: id }) : undefined;
  const collections = user.role === "ADMIN" ? await getCollectionPickerData({ jewelryId: id }) : undefined;
  const variants = staff ? piece.variants.map((v) => ({ ...v, costPrice: null })) : piece.variants;
  const [{ templates, defaultId }, cardBusiness] = await Promise.all([getThankYouTemplates(), getCardBusiness()]);
  // Today's card: a seasonal template when one is in season, else the default.
  const cardTemplate = pickTemplate(templates, defaultId, new Date()).template;
  const cardPhoto = piece.media.find((m) => m.type === "IMAGE")?.url ?? null;
  const links = staff ? piece.gemstones.map((l) => ({ ...l, gemstone: l.gemstone && { ...l.gemstone, costPrice: null } })) : piece.gemstones;

  return (
    <div>
      <BackLink href="/admin/jewelry" label="Back to Jewelry" />
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-serif text-3xl text-charcoal">{piece.name}</h1>
        <ListingStatusBadge status={piece.listingStatus} />
      </div>

      <section className="mt-6 max-w-3xl rounded-xl border border-border-subtle bg-surface p-5">
        <p className="font-serif text-xl text-charcoal">Item Number &amp; QR Code</p>
        <div className="mt-4">
          <ItemQrPanel kind="jewelry" id={piece.id} itemNumber={piece.itemNumber} live={piece.listingStatus === "LIVE"} />
        </div>
      </section>

      <ListingViewsPanel jewelryId={piece.id} />

      <div className="mt-6">
        <JewelryForm initial={initial} media={piece.media.map((m) => ({ url: m.url, type: m.type }))} shippingWeightTiers={shippingWeightTiers} staff={staff} ledger={ledger} collections={collections} />
      </div>

      <div className="mt-10 max-w-2xl border-t border-border-subtle pt-8">
        <p className="font-serif text-xl text-charcoal">Media</p>
        <div className="mt-4">
          <MediaManager media={piece.media} jewelryId={piece.id} canDelete={!staff} />
        </div>
      </div>

      <ProductSocialLinksSection owner={{ jewelryId: piece.id }} market={piece.market} canDelete={!staff} />

      {(piece.pieceType === "NECKLACE" || piece.pieceType === "PENDANT") && (
        <div className="mt-10 max-w-2xl border-t border-border-subtle pt-8">
          <p className="font-serif text-xl text-charcoal">Mobile AR Try-On</p>
          <p className="mt-1 text-sm text-charcoal/60">
            Upload a 3D model to let shoppers see this piece on their own neck via their phone&apos;s camera. Pilot
            feature — only necklaces and pendants get this section.
          </p>
          <div className="mt-4">
            <ArModelUploader jewelryId={piece.id} modelUrl={piece.arModelUrl} pieceName={piece.name} />
          </div>
        </div>
      )}

      <div className="mt-10 max-w-2xl border-t border-border-subtle pt-8">
        <p className="font-serif text-xl text-charcoal">Gemstones Set In This Piece</p>
        <div className="mt-4">
          <GemstoneLinkManager jewelryId={piece.id} links={links} gemstones={gemstones} />
        </div>
      </div>

      <div className="mt-10 max-w-3xl border-t border-border-subtle pt-8">
        <p className="font-serif text-xl text-charcoal">Style / Size Variants</p>
        <p className="mt-1 text-sm text-charcoal/60">
          Optional — add one per size/style this piece comes in (e.g. &ldquo;Size 7&rdquo;, &ldquo;18-inch chain&rdquo;), each
          with its own stock. Leave empty and this piece keeps selling as a single item with the Stock Status above.
        </p>
        <div className="mt-4">
          <VariantManager jewelryId={piece.id} variants={variants} lk={piece.market === "lk"} staff={staff} />
        </div>
      </div>

      <div className="mt-10 max-w-3xl border-t border-border-subtle pt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <p className="font-serif text-xl text-charcoal">Thank-you Card</p>
          <div className="flex gap-4 text-sm">
            <Link href={`/admin/jewelry/${piece.id}/thank-you-card`} className="text-gold-deep underline">Print a card</Link>
            {user.role === "ADMIN" && <Link href="/admin/thank-you-cards" className="text-gold-deep underline">Design templates</Link>}
          </div>
        </div>
        <p className="mt-1 text-sm text-charcoal/60">
          How the {cardTemplate.name} card looks for this piece (sample customer &ldquo;Amaya&rdquo;). Orders with this
          piece print it from the order&apos;s Thank-you card button.
        </p>
        <div className="mt-4 overflow-x-auto rounded-xl bg-charcoal/5 p-5">
          <ScaledThankYouCard scale={0.8} template={cardTemplate} business={cardBusiness} recipientName="Amaya" items={[{ name: piece.name, imageUrl: cardPhoto }]} />
        </div>
      </div>

      {user.role === "ADMIN" && (
        <div className="max-w-3xl">
          <PieceMaking piece={piece} />
        </div>
      )}
      {user.role === "ADMIN" && <ListingRecords listing={{ jewelryId: piece.id }} />}
    </div>
  );
}
