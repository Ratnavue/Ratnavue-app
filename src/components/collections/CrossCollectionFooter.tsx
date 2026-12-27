import { useTranslations } from "next-intl";
import Link from "@/components/ui/MarketLink";

export interface CrossCollectionLink {
  key: string;
  emoji: string;
  shortLabel: string;
  /** Current public slug (admin-editable — see SubcultureContent.urlSlug). */
  urlSlug: string;
}

/** "Explore Another Side of the Dark" — cards to the other live
 * collections. Only ever rendered inside a hidden collection page itself
 * (never from the main site), and only links to collections that are
 * Live and have items on this storefront, per the brief's cross-discovery
 * rule. The caller leaves out the current collection. */
export function CrossCollectionFooter({ blurb, collections }: { blurb: string; collections: CrossCollectionLink[] }) {
  const t = useTranslations("collections");
  if (collections.length === 0) return null;

  return (
    <div className="border-t border-white/10 bg-black/40 py-16">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <h2 className="text-center font-serif text-2xl text-white/90 sm:text-3xl">{blurb}</h2>
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {collections.map((c) => (
            <Link
              key={c.key}
              href={`/collections/${c.urlSlug}`}
              className="group rounded-xl border border-white/10 bg-white/[0.03] p-5 text-center transition-all duration-300 hover:-translate-y-1 hover:border-white/25 hover:bg-white/[0.06]"
            >
              {c.emoji && <span className="text-2xl">{c.emoji}</span>}
              <p className="mt-2 font-serif text-lg text-white/90">{c.shortLabel}</p>
              <p className="mt-2 text-xs text-white/50 transition-colors group-hover:text-white/70">{t("enter")}</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
