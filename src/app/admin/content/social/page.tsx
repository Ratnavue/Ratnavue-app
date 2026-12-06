import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasStaffArea, marketFilterFor } from "@/lib/rbac";
import { BackLink } from "@/components/admin/BackLink";
import { MarketTabs, parseAdminMarket } from "@/components/admin/MarketTabs";
import { SocialProfilesManager } from "@/components/admin/SocialProfilesManager";

export const metadata: Metadata = { title: "Social Profiles" };

export default async function AdminSocialProfilesPage({ searchParams }: PageProps<"/admin/content/social">) {
  const user = (await auth())?.user;
  if (!user || !hasStaffArea(user, "content")) notFound();
  // A STAFF member scoped to one store only ever sees that store's profiles.
  const scopedMarket = marketFilterFor(user);
  const market = scopedMarket ?? parseAdminMarket((await searchParams).market);

  const profiles = await prisma.socialProfile.findMany({
    where: { market },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, name: true, url: true, logoUrl: true, active: true, _count: { select: { links: true } } },
  });

  return (
    <div>
      {user.role === "ADMIN" && <BackLink href="/admin" label="Back to Dashboard" />}
      <h1 className="font-serif text-3xl text-charcoal">Social Profiles</h1>
      <p className="mt-1 max-w-3xl text-sm text-charcoal/60">
        Your social media accounts on any site — add each one&apos;s link, plus a logo and/or a name. They show in this
        store&apos;s footer, on the Contact page and on every product page. To link a product to its own posts, reels or
        marketplace listings, open that gem or jewelry piece and use its <strong>Social Links</strong> section.
      </p>

      {!scopedMarket && <MarketTabs basePath="/admin/content/social" current={market} />}

      <div className="mt-6">
        <SocialProfilesManager
          market={market}
          profiles={profiles.map(({ _count, ...p }) => ({ ...p, linkCount: _count.links }))}
          canDelete={user.role === "ADMIN"}
        />
      </div>
    </div>
  );
}
