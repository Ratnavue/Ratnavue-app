import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import type { Market } from "@/lib/market-shared";
import type { PublicSocialPostLink, PublicSocialProfile } from "@/lib/social-shared";

// The storefront reads a store's social profiles on every page (the footer),
// and they only change when an admin edits them — so cached, and dropped
// the moment an admin changes one (actions/social.ts revalidates this tag).
export const SOCIAL_PROFILES_TAG = "social-profiles";

async function getActiveSocialProfiles(market: Market): Promise<PublicSocialProfile[]> {
  return prisma.socialProfile.findMany({
    where: { market, active: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, name: true, url: true, logoUrl: true },
  });
}

export const getCachedSocialProfiles = unstable_cache(getActiveSocialProfiles, ["social-profiles-active"], {
  revalidate: 300,
  tags: [SOCIAL_PROFILES_TAG],
});

/** A product's social links, for its storefront page. Hiding a profile only
 * takes it out of the footer/contact lists: a product's own post on that
 * account still shows, with the account's name and logo. */
export async function getProductSocialLinks(owner: { gemstoneId: string } | { jewelryId: string }): Promise<PublicSocialPostLink[]> {
  return prisma.socialPostLink.findMany({
    where: owner,
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, kind: true, label: true, url: true, profile: { select: { name: true, logoUrl: true } } },
  });
}
