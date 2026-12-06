import { prisma } from "@/lib/prisma";
import { ProductSocialLinksManager } from "@/components/admin/ProductSocialLinksManager";

/** The "Social Links" section of a gem/jewelry admin page: where this item
 * appears on the store's social media (posts, reels, marketplace listings). */
export async function ProductSocialLinksSection({
  owner,
  market,
  canDelete,
}: {
  owner: { gemstoneId: string } | { jewelryId: string };
  market: string;
  canDelete: boolean;
}) {
  const [links, profiles] = await Promise.all([
    prisma.socialPostLink.findMany({
      where: owner,
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, profileId: true, kind: true, label: true, url: true },
    }),
    prisma.socialProfile.findMany({
      where: { market },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true, url: true, logoUrl: true, active: true },
    }),
  ]);

  return (
    <div className="mt-10 border-t border-border-subtle pt-8">
      <p className="font-serif text-xl text-charcoal">Social Links</p>
      <p className="mt-1 text-sm text-charcoal/60">
        Where this item appears on social media — a post, a reel, a marketplace listing. Shown on its product page.
      </p>
      <div className="mt-4">
        <ProductSocialLinksManager owner={owner} market={market} links={links} profiles={profiles} canDelete={canDelete} />
      </div>
    </div>
  );
}
