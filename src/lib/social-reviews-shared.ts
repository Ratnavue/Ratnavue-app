// Social Reviews: customers' Facebook/Instagram reviews and comments, copied
// in by an admin. Types and labels usable from both server and client code.

export const SOCIAL_REVIEW_PLATFORMS = ["FACEBOOK", "INSTAGRAM", "OTHER"] as const;
export type SocialReviewPlatform = (typeof SOCIAL_REVIEW_PLATFORMS)[number];

export const SOCIAL_REVIEW_PLATFORM_LABELS: Record<SocialReviewPlatform, string> = {
  FACEBOOK: "Facebook",
  INSTAGRAM: "Instagram",
  OTHER: "Other",
};

export function isSocialReviewPlatform(value: unknown): value is SocialReviewPlatform {
  return typeof value === "string" && (SOCIAL_REVIEW_PLATFORMS as readonly string[]).includes(value);
}

/** The platform a pasted link is on, if it's one we know — so pasting the
 * post's link can pick Facebook/Instagram for the admin. */
export function platformFromUrl(url: string): SocialReviewPlatform | null {
  try {
    const host = new URL(url).hostname.replace(/^www\.|^m\.|^web\./, "");
    if (host === "facebook.com" || host === "fb.com" || host === "fb.me" || host.endsWith(".facebook.com")) return "FACEBOOK";
    if (host === "instagram.com" || host === "instagr.am") return "INSTAGRAM";
  } catch {
    // not a full URL yet
  }
  return null;
}

/** A social review as the storefront shows it. */
export interface PublicSocialReview {
  id: string;
  platform: SocialReviewPlatform;
  authorName: string;
  authorHandle: string | null;
  body: string;
  rating: number | null;
  postUrl: string | null;
  screenshotUrl: string | null;
  postedAt: Date | null;
}
