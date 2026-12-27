import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { ThankYouCardDesigner } from "@/components/admin/ThankYouCardDesigner";
import { getCardBusiness, getThankYouTemplates } from "@/lib/thank-you-cards";

export default async function ThankYouCardsPage() {
  const [{ templates, defaultId }, business, sample] = await Promise.all([
    getThankYouTemplates(),
    getCardBusiness(),
    // A real piece with a photo makes the preview look like the real thing.
    prisma.jewelryPiece.findFirst({
      where: { media: { some: { type: "IMAGE" } } },
      orderBy: { createdAt: "desc" },
      select: { name: true, media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } } },
    }),
  ]);
  const t = await getTranslations("admin.cards");

  return (
    <div>
      <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>
      <p className="mt-1 max-w-2xl text-sm text-charcoal/60">{t("intro")}</p>
      <div className="mt-8">
        <ThankYouCardDesigner
          templates={templates}
          defaultId={defaultId}
          business={business}
          sample={{ name: sample?.name ?? "Blue Sapphire Ring", imageUrl: sample?.media[0]?.url ?? null }}
        />
      </div>
    </div>
  );
}
