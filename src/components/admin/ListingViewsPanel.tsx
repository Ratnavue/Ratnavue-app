import { getListingViews, type VisitTotals } from "@/lib/visits";

// One listing's own visitor figures on its admin page (lib/visits.ts).
export async function ListingViewsPanel(props: { gemstoneId: string } | { jewelryId: string }) {
  const views = await getListingViews(props);
  const periods: [string, VisitTotals][] = [
    ["Last 7 days", views.last7],
    ["Last 30 days", views.last30],
    ["All time", views.allTime],
  ];
  return (
    <section className="mt-6 max-w-3xl rounded-xl border border-border-subtle bg-surface p-5">
      <p className="font-serif text-lg text-charcoal">Visitors</p>
      <p className="mt-0.5 text-xs text-charcoal/55">People who opened this listing on the store (staff not counted). Each person counts once however often they come back.</p>
      <div className="mt-4 grid grid-cols-3 gap-4">
        {periods.map(([label, t]) => (
          <div key={label}>
            <p className="font-serif text-2xl text-charcoal">{t.visitors.toLocaleString()}</p>
            <p className="text-xs uppercase tracking-wide text-charcoal/55">{label}</p>
            <p className="mt-0.5 text-xs text-charcoal/50">{t.views.toLocaleString()} page view{t.views === 1 ? "" : "s"}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
