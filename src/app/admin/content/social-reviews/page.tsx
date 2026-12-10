import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasStaffArea, marketFilterFor } from "@/lib/rbac";
import { getHomeContent } from "@/lib/page-content";
import { BackLink } from "@/components/admin/BackLink";
import { MarketTabs, parseAdminMarket } from "@/components/admin/MarketTabs";
import { SocialReviewsManager } from "@/components/admin/SocialReviewsManager";

export const metadata: Metadata = { title: "Social Reviews" };

export default async function AdminSocialReviewsPage({ searchParams }: PageProps<"/admin/content/social-reviews">) {
  const user = (await auth())?.user;
  if (!user || !hasStaffArea(user, "content")) notFound();
  const scopedMarket = marketFilterFor(user);
  const market = scopedMarket ?? parseAdminMarket((await searchParams).market);

  const [reviews, gems, jewelry, home] = await Promise.all([
    prisma.socialReview.findMany({
      where: { market },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      include: { gemstone: { select: { name: true, itemNumber: true } }, jewelry: { select: { name: true, itemNumber: true } } },
    }),
    prisma.gemstone.findMany({ where: { market }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, itemNumber: true } }),
    prisma.jewelryPiece.findMany({ where: { market }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, itemNumber: true } }),
    getHomeContent(market),
  ]);

  return (
    <div>
      {user.role === "ADMIN" && <BackLink href="/admin" label="Back to Dashboard" />}
      <h1 className="font-serif text-3xl text-charcoal">Social Reviews</h1>
      <p className="mt-1 max-w-3xl text-sm text-charcoal/60">
        Show what customers say about you on Facebook and Instagram. Copy in their review or comment, add a link to
        the original post and, if you like, a screenshot of it. They appear on this store&apos;s home page under
        &ldquo;What customers are saying&rdquo; and, if you tie one to a gem or jewelry piece, on that product&apos;s page too.
      </p>
      <p className="mt-2 max-w-3xl text-xs text-charcoal/55">
        Only add comments that were posted publicly, and keep them word for word. If someone asks for theirs to be
        removed, hide or delete it here.
      </p>
      {!home.showSocialReviews && (
        <p className="mt-3 max-w-3xl rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          The section is switched off on this store&apos;s home page. Turn it on in{" "}
          <Link href={`/admin/content/home${market === "lk" ? "?market=lk" : ""}`} className="underline">Home Page → Text → Sections</Link>.
        </p>
      )}

      {!scopedMarket && <MarketTabs basePath="/admin/content/social-reviews" current={market} />}

      <div className="mt-6">
        <SocialReviewsManager
          market={market}
          canDelete={user.role === "ADMIN"}
          products={[
            ...gems.map((g) => ({ value: `g:${g.id}`, label: `${g.itemNumber} · ${g.name}`, group: "Gemstones" as const })),
            ...jewelry.map((j) => ({ value: `j:${j.id}`, label: `${j.itemNumber} · ${j.name}`, group: "Jewelry" as const })),
          ]}
          reviews={reviews.map((r) => ({
            id: r.id,
            platform: r.platform,
            authorName: r.authorName,
            authorHandle: r.authorHandle,
            body: r.body,
            rating: r.rating,
            postUrl: r.postUrl,
            screenshotUrl: r.screenshotUrl,
            postedAt: r.postedAt ? r.postedAt.toISOString().slice(0, 10) : "",
            active: r.active,
            item: r.gemstoneId ? `g:${r.gemstoneId}` : r.jewelryId ? `j:${r.jewelryId}` : "",
            itemLabel: r.gemstone ? `${r.gemstone.itemNumber} · ${r.gemstone.name}` : r.jewelry ? `${r.jewelry.itemNumber} · ${r.jewelry.name}` : null,
          }))}
        />
      </div>
    </div>
  );
}
