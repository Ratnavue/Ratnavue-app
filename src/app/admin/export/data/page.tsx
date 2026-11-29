import { notFound } from "next/navigation";
import { CheckCircle2, CircleAlert, MinusCircle } from "lucide-react";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasStaffArea } from "@/lib/rbac";
import { INGEST_JOBS, JOB_LABELS } from "@/lib/export-intel/runner";
import { ageLabel, freshness, latestFxRates } from "@/lib/export-intel/rates";
import { addDestination, runIngestJobNow } from "@/actions/export-intel";
import { BackLink } from "@/components/admin/BackLink";
import { AsOf } from "@/components/admin/export/Badges";
import { ActionForm, RunJobButton } from "@/components/admin/export/ExportForms";
import { Input, Label } from "@/components/ui/Field";

export const metadata = { title: "Export Data & Sources" };

const selectClass = "w-full rounded-md border border-border-subtle bg-surface px-3 py-2.5 text-sm text-charcoal";

// What each source needs, and how often it really changes — shown so
// nobody expects "live" where the source itself publishes yearly.
const SOURCE_NOTES: Record<(typeof INGEST_JOBS)[number], { rhythm: string; key: string | null; keyNote: string }> = {
  fx: { rhythm: "Daily", key: null, keyNote: "No key needed." },
  comtrade: { rhythm: "Yearly, 6–18 months behind", key: "COMTRADE_KEY", keyNote: "Optional — works without one (public preview)." },
  wits: { rhythm: "Yearly, 2–3 years behind; a few lines per run", key: null, keyNote: "No key needed. Slow: refreshes over about two weeks." },
  fares: { rhythm: "Daily (cached fares, 2–7 days old)", key: "TRAVELPAYOUTS_TOKEN", keyNote: "Needed — free Travelpayouts affiliate token." },
};

export default async function ExportDataPage() {
  const user = (await auth())?.user;
  if (!user || !hasStaffArea(user, "export")) notFound();

  const [lastRuns, fx, counts] = await Promise.all([
    Promise.all(INGEST_JOBS.map((job) => prisma.ingestRun.findFirst({ where: { job, finishedAt: { not: null } }, orderBy: { startedAt: "desc" } }))),
    latestFxRates(),
    Promise.all([prisma.exportStat.count(), prisma.tariffRate.count(), prisma.fareQuote.count(), prisma.marketPrice.count(), prisma.exportDestination.count()]),
  ]);
  const [statCount, tariffCount, fareCount, priceCount, destCount] = counts;
  const cronReady = !!process.env.CRON_SECRET;

  return (
    <div className="max-w-6xl">
      <BackLink href="/admin/export" label="Back to Export Overview" />
      <h1 className="font-serif text-3xl text-charcoal">Data &amp; sources</h1>
      <p className="mt-1 text-sm text-charcoal/60">
        Where every figure on the export screens comes from, when it was last fetched, and what you keep by hand. Outside data is fetched once a day; nothing is fetched while a page loads.
      </p>

      {!cronReady && (
        <div className="mt-4 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
          <p>The daily sync isn&apos;t switched on yet: set <code>CRON_SECRET</code> in the hosting environment. Until then, use Fetch now below.</p>
        </div>
      )}

      <section className="mt-6 overflow-hidden rounded-xl border border-border-subtle bg-surface">
        <p className="border-b border-border-subtle px-5 py-3 text-xs font-medium uppercase tracking-wide text-charcoal/65">Fetched sources</p>
        <ul className="divide-y divide-border-subtle">
          {INGEST_JOBS.map((job, i) => {
            const run = lastRuns.at(i);
            const note = SOURCE_NOTES[job];
            const keySet = note.key ? !!process.env[note.key] : true;
            const StatusIcon = !run ? MinusCircle : run.status === "SUCCESS" ? CheckCircle2 : run.status === "SKIPPED" ? MinusCircle : CircleAlert;
            const statusClass = !run ? "text-charcoal/50" : run.status === "SUCCESS" ? "text-emerald-800" : run.status === "SKIPPED" ? "text-charcoal/60" : "text-red-700";
            return (
              <li key={job} className="flex flex-wrap items-start justify-between gap-4 px-5 py-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-charcoal">{JOB_LABELS[job]}</p>
                  <p className="text-xs text-charcoal/60">Updates: {note.rhythm} · {note.keyNote}{note.key && !keySet ? " Not set." : ""}</p>
                  <p className={`mt-1 inline-flex items-center gap-1 text-xs ${statusClass}`}>
                    <StatusIcon size={13} aria-hidden />
                    {run ? `${run.status === "SUCCESS" ? "Last run OK" : run.status === "SKIPPED" ? "Skipped" : "Failed"} ${ageLabel(run.finishedAt)}${run.message ? ` — ${run.message}` : ""}` : "Never run"}
                  </p>
                </div>
                <RunJobButton action={runIngestJobNow.bind(null, job)} />
              </li>
            );
          })}
        </ul>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-border-subtle bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">Exchange rates (1 USD =)</p>
          <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-3">
            {[...fx.entries()].filter(([code]) => code !== "USD").map(([code, q]) => (
              <li key={code} className="flex flex-col">
                <span className="text-charcoal">{code} {q.rate.toFixed(code === "LKR" || code === "JPY" ? 2 : 4)}</span>
                <AsOf date={q.asOf} level={freshness(q.asOf, "fx")} prefix={`${q.source} · `} />
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-xl border border-border-subtle bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">Stored</p>
          <dl className="mt-3 grid grid-cols-2 gap-y-1.5 text-sm">
            <dt className="text-charcoal/65">Destinations</dt><dd className="text-charcoal">{destCount}</dd>
            <dt className="text-charcoal/65">Export figures</dt><dd className="text-charcoal">{statCount}</dd>
            <dt className="text-charcoal/65">Duty / VAT rates</dt><dd className="text-charcoal">{tariffCount}</dd>
            <dt className="text-charcoal/65">Fares</dt><dd className="text-charcoal">{fareCount}</dd>
            <dt className="text-charcoal/65">Buying prices</dt><dd className="text-charcoal">{priceCount}</dd>
          </dl>
          <p className="mt-3 text-xs text-charcoal/55">Duty, VAT and buying prices are kept on each country&apos;s page.</p>
        </section>
      </div>

      <section className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
        <p className="text-sm font-medium text-charcoal">Add a destination country</p>
        <ActionForm action={addDestination} submitLabel="Add country" className="mt-3">
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-7">
            <div className="lg:col-span-2"><Label htmlFor="n-name">Name</Label><Input id="n-name" name="name" required placeholder="South Korea" /></div>
            <div><Label htmlFor="n-iso2">Code (2)</Label><Input id="n-iso2" name="iso2" required maxLength={2} placeholder="KR" /></div>
            <div><Label htmlFor="n-iso3">Code (3)</Label><Input id="n-iso3" name="iso3" required maxLength={3} placeholder="KOR" /></div>
            <div><Label htmlFor="n-num">Numeric</Label><Input id="n-num" name="isoNumeric" required maxLength={3} placeholder="410" /></div>
            <div><Label htmlFor="n-hub">Airport</Label><Input id="n-hub" name="hubIata" maxLength={3} placeholder="ICN" /></div>
            <div><Label htmlFor="n-cur">Currency</Label><Input id="n-cur" name="currency" required maxLength={3} placeholder="KRW" /></div>
            <div className="sm:col-span-2">
              <Label htmlFor="n-base">Duty charged on</Label>
              <select id="n-base" name="dutyBase" className={selectClass} defaultValue="CIF">
                <option value="CIF">CIF (most countries)</option>
                <option value="FOB">FOB (US, Canada, Australia)</option>
              </select>
            </div>
          </div>
        </ActionForm>
        <p className="mt-2 text-xs text-charcoal/55">Country codes: ISO 3166 (2-letter, 3-letter and numeric). The next daily run fetches its exchange rate and duty.</p>
      </section>
    </div>
  );
}
