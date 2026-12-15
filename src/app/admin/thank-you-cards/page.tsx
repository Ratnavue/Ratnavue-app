import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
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

  return (
    <div>
      <BackLink href="/admin" label="Back to Dashboard" />
      <h1 className="font-serif text-3xl text-charcoal">Thank-you cards</h1>
      <p className="mt-1 max-w-2xl text-sm text-charcoal/60">
        Design the cards you print for customers. Print one from any order (its page has a Thank-you card button) or
        from a jewelry piece&apos;s page. The default template is the one picked first.
      </p>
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
