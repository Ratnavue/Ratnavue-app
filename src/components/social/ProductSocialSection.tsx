import { getTranslations } from "next-intl/server";
import { ProductSocialLinkChips, SocialProfileChips } from "@/components/social/SocialLinks";
import type { PublicSocialPostLink, PublicSocialProfile } from "@/lib/social-shared";

/** On a gem/jewelry page: this item's own posts/reels/listings, then the
 * store's profiles to follow. Renders nothing when there's neither. */
export async function ProductSocialSection({ links, profiles }: { links: PublicSocialPostLink[]; profiles: PublicSocialProfile[] }) {
  if (links.length === 0 && profiles.length === 0) return null;
  const t = await getTranslations("product.social");
  const kindLabels = {
    POST: t("kind.POST"),
    REEL: t("kind.REEL"),
    VIDEO: t("kind.VIDEO"),
    LISTING: t("kind.LISTING"),
    OTHER: t("kind.OTHER"),
  };

  return (
    <div className="mt-8 space-y-5 border-t border-border-subtle pt-6">
      {links.length > 0 && (
        <div>
          <p className="text-xs uppercase tracking-wide text-charcoal/65">{t("title")}</p>
          <div className="mt-2.5">
            <ProductSocialLinkChips links={links} kindLabels={kindLabels} />
          </div>
        </div>
      )}
      {profiles.length > 0 && (
        <div>
          <p className="text-xs uppercase tracking-wide text-charcoal/65">{t("follow")}</p>
          <SocialProfileChips profiles={profiles} className="mt-2.5" />
        </div>
      )}
    </div>
  );
}
