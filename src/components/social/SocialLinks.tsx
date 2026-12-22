import Image from "next/image";
import { ExternalLink, Globe } from "lucide-react";
import { cn } from "@/lib/utils";
import { socialHostname, socialProfileLabel, type PublicSocialPostLink, type PublicSocialProfile } from "@/lib/social-shared";
import { safeHref } from "@/lib/safe-url";

// Storefront display of a store's social profiles (footer, contact page,
// product pages) and of a product's own posts/reels/listings. No hooks, so
// usable from server and client components alike (the Footer is a client one).

function Logo({ src, size }: { src: string | null; size: number }) {
  if (!src) return <Globe size={size - 4} className="shrink-0 text-charcoal/60" aria-hidden="true" />;
  return (
    <span className="relative shrink-0 overflow-hidden rounded-sm" style={{ width: size, height: size }}>
      <Image src={src} alt="" fill className="object-contain" sizes={`${size}px`} />
    </span>
  );
}

const chip =
  "inline-flex items-center gap-2 rounded-full border border-border-subtle bg-raised px-3 py-1.5 text-xs font-medium text-charcoal/85 transition-colors hover:border-gold hover:text-charcoal";

/** A store's profiles as a row of chips. A profile with a logo but no name
 * shows just the logo (named for screen readers by its hostname). */
export function SocialProfileChips({ profiles, className }: { profiles: PublicSocialProfile[]; className?: string }) {
  if (profiles.length === 0) return null;
  return (
    <ul className={cn("flex flex-wrap gap-2", className)}>
      {profiles.map((profile) => {
        const label = socialProfileLabel(profile);
        const logoOnly = !!profile.logoUrl && !profile.name?.trim();
        return (
          <li key={profile.id}>
            <a
              href={safeHref(profile.url)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={logoOnly ? label : undefined}
              title={label}
              className={cn(chip, logoOnly && "px-2")}
            >
              <Logo src={profile.logoUrl} size={20} />
              {!logoOnly && <span>{label}</span>}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/** A store's profiles as a fuller list — logo, name and address — for the
 * contact page. */
export function SocialProfileList({ profiles }: { profiles: PublicSocialProfile[] }) {
  if (profiles.length === 0) return null;
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {profiles.map((profile) => (
        <li key={profile.id}>
          <a
            href={safeHref(profile.url)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 rounded-xl border border-border-subtle p-4 transition-colors hover:border-gold"
          >
            <Logo src={profile.logoUrl} size={32} />
            <span className="min-w-0">
              <span className="block truncate font-medium text-charcoal">{socialProfileLabel(profile)}</span>
              <span className="block truncate text-xs text-charcoal/60">{socialHostname(profile.url)}</span>
            </span>
            <ExternalLink size={14} className="ml-auto shrink-0 text-charcoal/40" aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** One product's posts/reels/listings, each as "[logo] Instagram · Reel". */
export function ProductSocialLinkChips({ links, kindLabels }: { links: PublicSocialPostLink[]; kindLabels: Record<PublicSocialPostLink["kind"], string> }) {
  if (links.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {links.map((link) => {
        const where = link.profile?.name?.trim() || socialHostname(link.url);
        return (
          <li key={link.id}>
            <a href={safeHref(link.url)} target="_blank" rel="noopener noreferrer" className={chip}>
              <Logo src={link.profile?.logoUrl ?? null} size={18} />
              <span>
                {where}
                <span className="text-charcoal/55"> · {link.label?.trim() || kindLabels[link.kind]}</span>
              </span>
              <ExternalLink size={12} className="text-charcoal/40" aria-hidden="true" />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
