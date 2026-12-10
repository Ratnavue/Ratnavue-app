import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import type { Market } from "@/lib/market-shared";
import type { PublicSocialReview } from "@/lib/social-reviews-shared";

// unstable_cache stores JSON, so a cached postedAt comes back as a string —
// readers wrap it in new Date().
//
// Read on every home page view and changed only from the admin, so cached
// and dropped the moment an admin changes one (actions/social-reviews.ts).
export const SOCIAL_REVIEWS_TAG = "social-reviews";

/** How many the home page shows. */
export const HOME_SOCIAL_REVIEWS_LIMIT = 12;

const PUBLIC_SELECT = {
  id: true,
  platform: true,
  authorName: true,
  authorHandle: true,
  body: true,
  rating: true,
  postUrl: true,
  screenshotUrl: true,
  postedAt: true,
} as const;

const ORDER = [{ sortOrder: "asc" as const }, { createdAt: "desc" as const }];

export const getCachedHomeSocialReviews = unstable_cache(
  (market: Market): Promise<PublicSocialReview[]> =>
    prisma.socialReview.findMany({ where: { market, active: true }, orderBy: ORDER, take: HOME_SOCIAL_REVIEWS_LIMIT, select: PUBLIC_SELECT }),
  ["social-reviews-home"],
  { revalidate: 300, tags: [SOCIAL_REVIEWS_TAG] },
);

/** The social reviews tied to one gem or piece, for its own page. */
export function getProductSocialReviews(owner: { gemstoneId: string } | { jewelryId: string }): Promise<PublicSocialReview[]> {
  return prisma.socialReview.findMany({ where: { ...owner, active: true }, orderBy: ORDER, select: PUBLIC_SELECT });
}
