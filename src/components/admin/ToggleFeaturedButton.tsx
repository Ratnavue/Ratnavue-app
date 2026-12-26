"use client";

import { useRouter } from "next/navigation";
import { Star } from "lucide-react";
import { useTranslations } from "next-intl";
import { useBusyTransition } from "@/lib/hooks/useBusy";

// Quick per-row curation control for the homepage's Featured Gemstones /
// Featured Jewelry sections — a filled gold star toggles a single item in
// or out without opening its full edit form. Whether the section itself is
// shown at all is a separate switch, set on /admin/content/home.
//
// `store` says which homepage the star curates (the international one or the
// Sri Lanka store's) — each storefront has its own featured set.
export function ToggleFeaturedButton({
  featured,
  onToggle,
  store = "intl",
}: {
  featured: boolean;
  onToggle: (next: boolean) => Promise<unknown>;
  store?: "intl" | "lk";
}) {
  const router = useRouter();
  const t = useTranslations("admin.catalog.featured");
  const [pending, startTransition] = useBusyTransition();

  return (
    <button
      type="button"
      title={t(`${featured ? "remove" : "add"}.${store}`)}
      aria-label={t(`${featured ? "remove" : "add"}.${store}`)}
      disabled={pending}
      onClick={() => startTransition(async () => { await onToggle(!featured); router.refresh(); })}
      className="rounded p-1 text-charcoal/40 transition-colors hover:bg-charcoal/5 hover:text-gold disabled:opacity-50"
    >
      <Star size={16} className={featured ? "fill-gold text-gold" : ""} />
    </button>
  );
}
