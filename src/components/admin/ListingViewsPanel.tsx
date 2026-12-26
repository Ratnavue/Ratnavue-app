import { getLocale, getTranslations } from "next-intl/server";
import { getListingViews, type VisitTotals } from "@/lib/visits";

// One listing's own visitor figures on its admin page (lib/visits.ts).
export async function ListingViewsPanel(props: { gemstoneId: string } | { jewelryId: string }) {
  const [views, t, locale] = await Promise.all([getListingViews(props), getTranslations("admin.catalog.views"), getLocale()]);
  const periods: [string, VisitTotals][] = [
    [t("last7"), views.last7],
    [t("last30"), views.last30],
    [t("allTime"), views.allTime],
  ];
  return (
    <section className="mt-6 max-w-3xl rounded-xl border border-border-subtle bg-surface p-5">
      <p className="font-serif text-lg text-charcoal">{t("title")}</p>
      <p className="mt-0.5 text-xs text-charcoal/55">{t("intro")}</p>
      <div className="mt-4 grid grid-cols-3 gap-4">
        {periods.map(([label, n]) => (
          <div key={label}>
            <p className="font-serif text-2xl text-charcoal">{n.visitors.toLocaleString(locale)}</p>
            <p className="text-xs uppercase tracking-wide text-charcoal/55">{label}</p>
            <p className="mt-0.5 text-xs text-charcoal/50">{t("pageViews", { count: n.views, formatted: n.views.toLocaleString(locale) })}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
