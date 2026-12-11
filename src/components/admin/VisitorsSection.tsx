import Link from "next/link";
import { BarChart } from "@/components/admin/charts/BarChart";
import { withMarket } from "@/lib/market-shared";
import type { VisitorSummary } from "@/lib/visits";

const DAILY_CHART_DAYS = 31;

// Admin → Analytics: how many people visit the storefront, which pages they
// open and which listings draw the most of them (lib/visits.ts).
export function VisitorsSection({ summary, showStore }: { summary: VisitorSummary; showStore: boolean }) {
  const daily = summary.daily.slice(-DAILY_CHART_DAYS).map((d) => ({
    label: new Date(`${d.day}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" }),
    value: d.visitors,
  }));
  const viewsPerVisitor = summary.visitors ? (summary.views / summary.visitors).toFixed(1) : "—";

  return (
    <section className="mt-10">
      <h2 className="font-serif text-2xl text-charcoal">Visitors</h2>
      <p className="mt-1 text-sm text-charcoal/60">
        Unique visitors are counted once each however many pages they open; page views count every page opened. Staff browsing and search-engine crawlers are left out.
      </p>

      <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Unique Visitors" value={summary.visitors.toLocaleString()} />
        <Stat label="Page Views" value={summary.views.toLocaleString()} />
        <Stat label="Pages per Visitor" value={viewsPerVisitor} />
        <Stat label="Listings Viewed" value={summary.listingsViewed.toLocaleString()} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-border-subtle bg-surface p-5 lg:col-span-2">
          <p className="font-serif text-lg text-charcoal">
            Unique Visitors per Day{summary.daily.length > DAILY_CHART_DAYS ? ` (last ${DAILY_CHART_DAYS} days of the range)` : ""}
          </p>
          <div className="mt-4"><BarChart data={daily} /></div>
        </div>

        <div className="rounded-xl border border-border-subtle bg-surface p-5">
          <p className="font-serif text-lg text-charcoal">Most-Viewed Listings</p>
          <VisitTable
            rows={summary.topListings.map((l) => ({
              key: `${l.kind}:${l.id}`,
              label: (
                <Link href={`/admin/${l.kind === "gem" ? "gems" : "jewelry"}/${l.id}`} className="hover:underline">
                  <span className="font-mono text-xs text-charcoal/55">{l.itemNumber}</span> {l.name}
                </Link>
              ),
              store: l.market,
              visitors: l.visitors,
              views: l.views,
            }))}
            showStore={showStore}
            empty="No listing views yet."
          />
        </div>

        <div className="rounded-xl border border-border-subtle bg-surface p-5">
          <p className="font-serif text-lg text-charcoal">Top Pages</p>
          <VisitTable
            rows={summary.topPages.map((p) => ({
              key: `${p.market}:${p.path}`,
              label: (
                <a href={withMarket(p.path, p.market)} target="_blank" rel="noreferrer" className="break-all hover:underline">
                  {p.path === "/" ? "Home" : p.path}
                </a>
              ),
              store: p.market,
              visitors: p.visitors,
              views: p.views,
            }))}
            showStore={showStore}
            empty="No page views yet."
          />
        </div>
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border-subtle bg-surface p-5">
      <p className="font-serif text-2xl text-charcoal">{value}</p>
      <p className="mt-1 text-xs uppercase tracking-wide text-charcoal/55">{label}</p>
    </div>
  );
}

function VisitTable({
  rows,
  showStore,
  empty,
}: {
  rows: { key: string; label: React.ReactNode; store: string; visitors: number; views: number }[];
  showStore: boolean;
  empty: string;
}) {
  if (rows.length === 0) return <p className="mt-4 text-sm text-charcoal/50">{empty}</p>;
  return (
    <table className="mt-4 w-full text-sm">
      <thead>
        <tr className="text-left text-xs uppercase tracking-wide text-charcoal/55">
          <th className="pb-2 font-normal">Page</th>
          {showStore && <th className="pb-2 font-normal">Store</th>}
          <th className="pb-2 text-right font-normal">Visitors</th>
          <th className="pb-2 text-right font-normal">Views</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key} className="border-t border-border-subtle">
            <td className="py-2 pr-3 text-charcoal">{r.label}</td>
            {showStore && <td className="py-2 pr-3 text-charcoal/65">{r.store === "lk" ? "Sri Lanka" : "Intl"}</td>}
            <td className="py-2 text-right text-charcoal">{r.visitors.toLocaleString()}</td>
            <td className="py-2 text-right text-charcoal/65">{r.views.toLocaleString()}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
