import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { hasMarketAccess, hasStaffArea } from "@/lib/rbac";
import { ThankYouCardPrinter } from "@/components/admin/ThankYouCardPrinter";
import { getCardBusiness, getThankYouTemplates } from "@/lib/thank-you-cards";

/** A card for this piece on its own — e.g. one sold in person. */
export default async function JewelryThankYouCardPage({ params }: PageProps<"/admin/jewelry/[id]/thank-you-card">) {
  const { id } = await params;
  const [piece, user, { templates, defaultId }, business, t] = await Promise.all([
    prisma.jewelryPiece.findUnique({
      where: { id },
      select: { name: true, slug: true, market: true, media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } } },
    }),
    auth().then((s) => s?.user),
    getThankYouTemplates(),
    getCardBusiness(),
    getTranslations("admin.orders.card"),
  ]);
  if (!piece || !user || !hasStaffArea(user, "catalog") || !hasMarketAccess(user, piece.market)) notFound();

  return (
    <ThankYouCardPrinter
      templates={templates}
      defaultId={defaultId}
      business={business}
      initialName=""
      items={[{ name: piece.name, imageUrl: piece.media[0]?.url ?? null }]}
      backHref={`/admin/jewelry/${id}`}
      backLabel={t("backTo", { name: piece.name })}
      canDesign={user.role === "ADMIN"}
      fileName={`thank-you-${piece.slug}`}
      cardDate={new Date().toISOString()}
      cardDateKind="today"
    />
  );
}
