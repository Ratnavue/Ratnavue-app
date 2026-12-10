import { getTranslations } from "next-intl/server";
import { getProductSocialReviews } from "@/lib/social-reviews";
import { SocialReviewCard } from "@/components/social/SocialReviewCard";

/** The Facebook/Instagram reviews an admin has tied to this gem or piece
 * (admin → Social Reviews). Nothing at all when there are none. */
export async function ProductSocialReviews({ owner }: { owner: { gemstoneId: string } | { jewelryId: string } }) {
  const reviews = await getProductSocialReviews(owner);
  if (reviews.length === 0) return null;
  const t = await getTranslations("socialReviews");
  return (
    <section className="mt-8">
      <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{t("productTitle")}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {reviews.map((review) => (
          <SocialReviewCard key={review.id} review={review} viewOnLabel={t("viewOn", { platform: "{platform}" })} />
        ))}
      </div>
    </section>
  );
}
