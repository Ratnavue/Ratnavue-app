// Pure social-media helpers — safe to import from client components. The
// database reads live in lib/social.ts.

export const SOCIAL_LINK_KINDS = ["POST", "REEL", "VIDEO", "LISTING", "OTHER"] as const;
export type SocialLinkKind = (typeof SOCIAL_LINK_KINDS)[number];

/** Admin-side names for each kind (the storefront uses translated ones). */
export const SOCIAL_LINK_KIND_LABELS: Record<SocialLinkKind, string> = {
  POST: "Post",
  REEL: "Reel",
  VIDEO: "Video",
  LISTING: "Marketplace listing",
  OTHER: "Other link",
};

/** What the storefront needs to show one profile. */
export interface PublicSocialProfile {
  id: string;
  name: string | null;
  url: string;
  logoUrl: string | null;
}

/** What the storefront needs to show one product link. */
export interface PublicSocialPostLink {
  id: string;
  kind: SocialLinkKind;
  label: string | null;
  url: string;
  profile: { name: string | null; logoUrl: string | null } | null;
}

/**
 * Turns what an admin typed into a safe absolute http(s) URL, or null.
 * "instagram.com/ratnavue" gets https:// added; javascript:, mailto: and
 * anything else that isn't a web address is refused, since these become
 * clickable links on the storefront.
 */
export function normalizeSocialUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed.replace(/^\/+/, "")}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** "https://www.instagram.com/ratnavue" -> "instagram.com" — the fallback
 * label for a profile or link with no name of its own. */
export function socialHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** The text to show for a profile: its name, else its link's hostname. */
export function socialProfileLabel(profile: { name: string | null; url: string }): string {
  return profile.name?.trim() || socialHostname(profile.url);
}
