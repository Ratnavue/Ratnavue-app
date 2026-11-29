import Link from "next/link";
import { notFound } from "next/navigation";
import { CircleAlert } from "lucide-react";
import { auth } from "@/lib/auth";
import { hasStaffArea } from "@/lib/rbac";
import { getExportOverview } from "@/lib/export-intel/overview";
import { failingJobs, JOB_LABELS } from "@/lib/export-intel/runner";
import { freshness } from "@/lib/export-intel/rates";
import { ExportTrendChart } from "@/components/admin/export/ExportTrendChart";
import { OpportunityMap } from "@/components/admin/export/OpportunityMap";
import { AsOf, RateSource } from "@/components/admin/export/Badges";
import { CARD_TABLE, CARD_THEAD, CARD_TBODY, CARD_TR, CARD_TD, CARD_FIRST } from "@/components/admin/responsive-table";
import { formatPrice } from "@/lib/utils";

export const metadata = { title: "Export Overview" };

function compactUsd(value: number | null): string {
  if (value == null) return "—";
  if (value >= 1e6) return `$${(value / 1e6).toFixed(1)}M`;
  if (value >= 1e3) return `$${Math.round(value / 1e3)}K`;
  return `$${Math.round(value)}`;
}

function pct(value: number | null | undefined): string {
  return value == null ? "—" : `${Number(value.toFixed(2))}%`;
}

export default async function ExportOverviewPage() {
  const user = (await auth())?.user;
  if (!user || !hasStaffArea(user, "export")) notFound();

  const [{ rows, trend, statsFetchedAt, fx }, failing] = await Promise.all([getExportOverview(), failingJobs()]);
  const lkr = fx.get("LKR");
  const latestTrend = trend.at(-1);
  const priorTrend = trend.at(-2);
  const latestTotal = latestTrend ? latestTrend["7103"] + latestTrend["7113"] : null;
  const priorTotal = priorTrend ? priorTrend["7103"] + priorTrend["7113"] : null;

  return (
    <div className="max-w-7xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">Export Overview</h1>
          <p className="mt-1 text-sm text-charcoal/60">Where to sell abroad: Sri Lanka&apos;s exports by country, import duty and VAT, fares from Colombo, and your own sales.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/export/profit" className="rounded-full bg-gold px-4 py-2 text-sm font-semibold text-night hover:bg-gold-soft">Profit check</Link>
          <Link href="/admin/export/data" className="rounded-full border border-charcoal/30 px-4 py-2 text-sm text-charcoal hover:border-charcoal">Data &amp; sources</Link>
        </div>
      </div>

      {failing.length > 0 && (
        <div className="mt-4 flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
          <p>
            These sources have failed three times in a row, so their figures may be out of date: {failing.map((j) => JOB_LABELS[j]).join(", ")}.{" "}
            <Link href="/admin/export/data" className="underline">See Data &amp; sources</Link>.
          </p>
        </div>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border-subtle bg-surface p-4">
          <p className="text-xs uppercase tracking-wide text-charcoal/60">USD → LKR</p>
          <p className="mt-1 font-serif text-2xl text-charcoal">{lkr ? `Rs ${lkr.rate.toFixed(2)}` : "—"}</p>
          {lkr && <AsOf date={lkr.asOf} level={freshness(lkr.asOf, "fx")} prefix={`${lkr.source} · `} />}
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface p-4">
          <p className="text-xs uppercase tracking-wide text-charcoal/60">Sri Lanka gem &amp; jewellery exports{latestTrend ? `, ${latestTrend.period}` : ""}</p>
          <p className="mt-1 font-serif text-2xl text-charcoal">{compactUsd(latestTotal)}</p>
          <p className="text-[11px] text-charcoal/60">
            {latestTotal != null && priorTotal ? `${latestTotal >= priorTotal ? "+" : ""}${Math.round(((latestTotal - priorTotal) / priorTotal) * 100)}% on ${priorTrend!.period} · ` : ""}UN Comtrade, recorded trade only
          </p>
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface p-4">
          <p className="text-xs uppercase tracking-wide text-charcoal/60">Destinations tracked</p>
          <p className="mt-1 font-serif text-2xl text-charcoal">{rows.filter((r) => r.enabled).length}</p>
          <p className="text-[11px] text-charcoal/60">Add more under Data &amp; sources</p>
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
        <OpportunityMap rows={rows} />
      </div>

      <div className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
        <ExportTrendChart points={trend} title="Sri Lanka's recorded gem & jewellery exports, by year (USD)" />
        {statsFetchedAt && <p className="mt-2"><AsOf date={statsFetchedAt} level="fresh" prefix="Fetched " /></p>}
      </div>

      <div className="mt-6 overflow-x-auto rounded-xl border border-border-subtle bg-surface">
        <table className={CARD_TABLE}>
          <thead className={CARD_THEAD}>
            <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
              <th className="px-4 py-3">Country</th>
              <th className="px-4 py-3">Score</th>
              <th className="px-4 py-3">Sri Lanka&apos;s exports there</th>
              <th className="px-4 py-3">Duty · loose stones</th>
              <th className="px-4 py-3">Duty · jewellery</th>
              <th className="px-4 py-3">VAT / GST</th>
              <th className="px-4 py-3">Cheapest fare from CMB</th>
              <th className="px-4 py-3">Your sales there</th>
            </tr>
          </thead>
          <tbody className={CARD_TBODY}>
            {rows.map((r) => {
              const stoneDuty = r.stones.duty || r.stones.extraDuty ? (r.stones.duty?.ratePct ?? 0) + (r.stones.extraDuty?.ratePct ?? 0) : null;
              const jewelDuty = r.jewellery.duty || r.jewellery.extraDuty ? (r.jewellery.duty?.ratePct ?? 0) + (r.jewellery.extraDuty?.ratePct ?? 0) : null;
              const vat = r.stones.vat ?? r.jewellery.vat;
              return (
                <tr key={r.iso2} className={`${CARD_TR} ${r.enabled ? "" : "opacity-50"}`}>
                  <td className={CARD_FIRST}>
                    <Link href={`/admin/export/${r.iso2}`} className="text-charcoal hover:text-gold-deep">{r.name}</Link>
                    <span className="block text-[11px] text-charcoal/55">{r.hubIata ?? "no hub"} · {r.currency} · duty on {r.dutyBase}</span>
                  </td>
                  <td data-label="Score" className={CARD_TD}><span className="font-medium text-charcoal">{r.score}</span><span className="text-charcoal/45">/100</span></td>
                  <td data-label="Sri Lanka's exports" className={CARD_TD}>
                    {compactUsd(r.lkExportsUsd)}
                    {r.lkExportsYear && (
                      <span className="block text-[11px] text-charcoal/55">
                        {r.lkExportsYear}
                        {r.lkExportsChangePct != null && ` · ${r.lkExportsChangePct >= 0 ? "+" : ""}${r.lkExportsChangePct}%`}
                      </span>
                    )}
                  </td>
                  <td data-label="Duty · stones" className={CARD_TD}>
                    {pct(stoneDuty)}
                    {r.stones.extraDuty && <span className="block text-[11px] text-charcoal/55">incl. {pct(r.stones.extraDuty.ratePct)} extra</span>}
                    {r.stones.duty && <span className="block"><RateSource source={r.stones.duty.source} year={r.stones.duty.year} verifiedAt={r.stones.duty.verifiedAt} /></span>}
                  </td>
                  <td data-label="Duty · jewellery" className={CARD_TD}>
                    {pct(jewelDuty)}
                    {r.jewellery.duty && <span className="block"><RateSource source={r.jewellery.duty.source} year={r.jewellery.duty.year} verifiedAt={r.jewellery.duty.verifiedAt} /></span>}
                  </td>
                  <td data-label="VAT / GST" className={CARD_TD}>
                    {pct(vat?.ratePct)}
                    {vat && <span className="block"><RateSource source={vat.source} verifiedAt={vat.verifiedAt} /></span>}
                  </td>
                  <td data-label="Cheapest fare" className={CARD_TD}>
                    {r.cheapestFare ? (
                      <>
                        {formatPrice(r.cheapestFare.priceUsd)}
                        <span className="block text-[11px] text-charcoal/55">{r.cheapestFare.departDate.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · {r.cheapestFare.source}</span>
                      </>
                    ) : (
                      <span className="text-charcoal/45">—</span>
                    )}
                  </td>
                  <td data-label="Your sales" className={CARD_TD}>
                    {r.ownOrders > 0 ? (
                      <>
                        {formatPrice(r.ownRevenueUsd)}
                        <span className="block text-[11px] text-charcoal/55">{r.ownOrders} order{r.ownOrders === 1 ? "" : "s"}</span>
                      </>
                    ) : (
                      <span className="text-charcoal/45">None yet</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-charcoal/55">
        Score (0–100): market size — Sri Lanka&apos;s recorded exports there — up to 50; low duty on loose stones up to 30; a cheap fare from Colombo up to 10; 10 if you&apos;ve already sold there.
        A guide, not a verdict. Duty and VAT marked Unverified come from desk research: confirm them with a customs agent before shipping.
      </p>
    </div>
  );
}
