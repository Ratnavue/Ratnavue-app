import Image from "next/image";
import { ExternalLink, Star } from "lucide-react";
import { SOCIAL_REVIEW_PLATFORM_LABELS, type PublicSocialReview, type SocialReviewPlatform } from "@/lib/social-reviews-shared";
import { cn } from "@/lib/utils";
import { safeHref } from "@/lib/safe-url";

/** Facebook's or Instagram's mark, drawn simply (lucide has no brand icons). */
export function PlatformIcon({ platform, size = 16, className }: { platform: SocialReviewPlatform; size?: number; className?: string }) {
  if (platform === "FACEBOOK") {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden className={cn("shrink-0", className)}>
        <circle cx="12" cy="12" r="12" fill="#1877F2" />
        <path fill="#fff" d="M13.4 19.5v-6h2l.3-2.4h-2.3V9.6c0-.7.2-1.2 1.2-1.2h1.2V6.3a16 16 0 0 0-1.8-.1c-1.8 0-3 1.1-3 3.1v1.8h-2v2.4h2v6z" />
      </svg>
    );
  }
  if (platform === "INSTAGRAM") {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden className={cn("shrink-0", className)}>
        <defs>
          <linearGradient id="ig-grad" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#FEDA75" />
            <stop offset=".35" stopColor="#FA7E1E" />
            <stop offset=".6" stopColor="#D62976" />
            <stop offset="1" stopColor="#4F5BD5" />
          </linearGradient>
        </defs>
        <rect width="24" height="24" rx="6.5" fill="url(#ig-grad)" />
        <rect x="5.5" y="5.5" width="13" height="13" rx="4" fill="none" stroke="#fff" strokeWidth="1.6" />
        <circle cx="12" cy="12" r="3.1" fill="none" stroke="#fff" strokeWidth="1.6" />
        <circle cx="16.1" cy="7.9" r="1" fill="#fff" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden className={cn("shrink-0 text-charcoal/50", className)}>
      <circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M7 10h10M7 14h6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function SocialStars({ rating, size = 13 }: { rating: number; size?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star key={star} size={size} aria-hidden className={rating >= star ? "fill-gold text-gold-deep" : "text-charcoal/20"} />
      ))}
    </span>
  );
}

/** One customer's review or comment from social media, as the store shows it. */
export function SocialReviewCard({
  review,
  viewOnLabel,
  className,
}: {
  review: PublicSocialReview;
  /** "View on {platform}" in the visitor's language; {platform} is filled in. */
  viewOnLabel: string;
  className?: string;
}) {
  const platformLabel = SOCIAL_REVIEW_PLATFORM_LABELS[review.platform];
  return (
    <figure className={cn("flex h-full flex-col rounded-2xl border border-border-subtle bg-surface p-5", className)}>
      <div className="flex items-center justify-between gap-3">
        {review.rating ? <SocialStars rating={review.rating} /> : <span aria-hidden className="font-serif text-3xl leading-none text-gold-deep/50">&ldquo;</span>}
        <PlatformIcon platform={review.platform} size={20} />
      </div>
      <blockquote className="mt-3 line-clamp-[8] whitespace-pre-line text-sm leading-relaxed text-charcoal/85">{review.body}</blockquote>
      {review.screenshotUrl && (
        <a href={review.screenshotUrl} target="_blank" rel="noopener noreferrer" className="relative mt-4 block aspect-[4/3] overflow-hidden rounded-lg border border-border-subtle bg-ivory-soft">
          <Image src={review.screenshotUrl} alt={`${platformLabel} post by ${review.authorName}`} fill sizes="(min-width: 1024px) 320px, 80vw" className="object-cover object-top" />
        </a>
      )}
      <figcaption className="mt-auto flex flex-wrap items-end justify-between gap-x-3 gap-y-1 pt-4">
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-charcoal">{review.authorName}</span>
          <span className="block truncate text-xs text-charcoal/60">
            {review.authorHandle ? `@${review.authorHandle} · ` : ""}
            {platformLabel}
            {review.postedAt ? ` · ${new Date(review.postedAt).toLocaleDateString(undefined, { year: "numeric", month: "short" })}` : ""}
          </span>
        </span>
        {review.postUrl && (
          <a href={safeHref(review.postUrl)} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-xs text-charcoal/65 underline-offset-2 hover:text-gold-deep hover:underline">
            {viewOnLabel.replace("{platform}", platformLabel)} <ExternalLink size={11} aria-hidden />
          </a>
        )}
      </figcaption>
    </figure>
  );
}
