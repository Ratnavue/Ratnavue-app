import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasStaffArea } from "@/lib/rbac";
import { freshness, HEADING_LABELS, pickRate, type Heading } from "@/lib/export-intel/rates";
import { addManualFare, addMarketPrice, confirmTariffRate, deleteMarketPrice, deleteTariffRate, saveTariffRate, updateDestination } from "@/actions/export-intel";
import { BackLink } from "@/components/admin/BackLink";
import { ExportTrendChart, type TrendPoint } from "@/components/admin/export/ExportTrendChart";
import { AsOf, RateSource } from "@/components/admin/export/Badges";
import { ActionForm, RowAction } from "@/components/admin/export/ExportForms";
import { Input, Label, Textarea } from "@/components/ui/Field";
import { formatPrice } from "@/lib/utils";
import { safeHref } from "@/lib/safe-url";

const KIND_LABELS: Record<string, string> = { DUTY: "Import duty", EXTRA_DUTY: "Extra duty / surcharge", VAT: "VAT / GST" };
const selectClass = "w-full rounded-md border border-border-subtle bg-surface px-3 py-2.5 text-sm text-charcoal";

export default async function ExportCountryPage({ params }: PageProps<"/admin/export/[iso2]">) {
  const user = (await auth())?.user;
  if (!user || !hasStaffArea(user, "export")) notFound();
  const iso2 = (await params).iso2.toUpperCase();

  const destination = await prisma.exportDestination.findUnique({ where: { iso2 } });
  if (!destination) notFound();

  const [tariffs, stats, fares, prices] = await Promise.all([
    prisma.tariffRate.findMany({ where: { destIso2: iso2 }, orderBy: [{ hsCode: "asc" }, { kind: "asc" }, { fetchedAt: "desc" }] }),
    prisma.exportStat.findMany({ where: { partnerIso3: destination.iso3, isMirror: false }, orderBy: { period: "asc" } }),
    destination.hubIata
      ? prisma.fareQuote.findMany({ where: { destination: destination.hubIata }, orderBy: [{ fetchedAt: "desc" }, { priceUsd: "asc" }], take: 12 })
      : Promise.resolve([]),
    prisma.marketPrice.findMany({ where: { OR: [{ destIso2: iso2 }, { destIso2: null }] }, orderBy: { observedAt: "desc" }, take: 40 }),
  ]);

  const trend = new Map<string, TrendPoint>();
  for (const s of stats) {
    const p = trend.get(s.period) ?? { period: s.period, "7103": 0, "7113": 0 };
    if (s.hsCode === "7103" || s.hsCode === "7113") p[s.hsCode] += s.valueUsd;
    trend.set(s.period, p);
  }

  return (
    <div className="max-w-6xl">
      <BackLink href="/admin/export" label="Back to Export Overview" />
      <h1 className="font-serif text-3xl text-charcoal">{destination.name}</h1>
      <p className="mt-1 text-sm text-charcoal/60">
        {destination.iso2} · {destination.currency} · hub airport {destination.hubIata ?? "not set"} · duty charged on {destination.dutyBase}
        {!destination.enabled && " · hidden from the overview"}
      </p>
      {destination.notes && <p className="mt-3 max-w-3xl whitespace-pre-line rounded-lg border border-border-subtle bg-ivory-soft/60 p-3 text-sm text-charcoal/80">{destination.notes}</p>}

      {/* Duty and VAT */}
      <section className="mt-8 rounded-xl border border-border-subtle bg-surface p-5">
        <h2 className="font-serif text-xl text-charcoal">Duty &amp; VAT</h2>
        <p className="mt-1 text-sm text-charcoal/60">
          The figure used is the first that exists of: a rate staff have checked, the official WITS figure, then desk research (Unverified). Confirm a rate once you&apos;ve checked it with a customs agent.
        </p>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {(["7103", "7113"] as Heading[]).map((heading) => (
            <div key={heading} className="rounded-lg border border-border-subtle p-4">
              <p className="text-sm font-medium text-charcoal">{HEADING_LABELS[heading]}</p>
              <dl className="mt-2 space-y-1 text-sm">
                {(["DUTY", "EXTRA_DUTY", "VAT"] as const).map((kind) => {
                  const used = pickRate(tariffs, heading, kind);
                  return (
                    <div key={kind} className="flex flex-wrap justify-between gap-2">
                      <dt className="text-charcoal/65">{KIND_LABELS[kind]}</dt>
                      <dd className="text-right">
                        {used ? <>{used.ratePct}% <RateSource source={used.source} year={used.year} verifiedAt={used.verifiedAt} /></> : <span className="text-charcoal/45">none recorded</span>}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>
          ))}
        </div>

        <details className="mt-4">
          <summary className="cursor-pointer text-sm text-gold-deep">All recorded rates ({tariffs.length})</summary>
          <ul className="mt-2 divide-y divide-border-subtle text-sm">
            {tariffs.map((t) => (
              <li key={t.id} className="flex flex-wrap items-start justify-between gap-3 py-2">
                <div className="min-w-0">
                  <span className="text-charcoal">{KIND_LABELS[t.kind] ?? t.kind} · {t.hsCode === "ALL" ? "all goods" : `HS ${t.hsCode}`} · {t.ratePct}%</span>{" "}
                  <RateSource source={t.source} year={t.year} verifiedAt={t.verifiedAt} />
                  {t.note && <span className="block text-xs text-charcoal/60">{t.note}</span>}
                  {t.sourceUrl && <a href={safeHref(t.sourceUrl)} target="_blank" rel="noopener noreferrer" className="block text-xs text-gold-deep underline">source</a>}
                </div>
                <span className="flex gap-3">
                  {t.source !== "manual" && <RowAction action={confirmTariffRate.bind(null, t.id)} label="Confirm" />}
                  {t.source !== "WITS" && <RowAction action={deleteTariffRate.bind(null, t.id)} label="Delete" danger confirmText={`Delete this ${t.ratePct}% rate?`} />}
                </span>
              </li>
            ))}
          </ul>
        </details>

        <div className="mt-5 border-t border-border-subtle pt-4">
          <p className="text-sm font-medium text-charcoal">Record a checked rate</p>
          <ActionForm action={saveTariffRate} submitLabel="Save rate" className="mt-2">
            <input type="hidden" name="destIso2" value={iso2} />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <Label htmlFor="t-kind">Kind</Label>
                <select id="t-kind" name="kind" className={selectClass} defaultValue="DUTY">
                  <option value="DUTY">Import duty</option>
                  <option value="EXTRA_DUTY">Extra duty / surcharge</option>
                  <option value="VAT">VAT / GST</option>
                </select>
              </div>
              <div>
                <Label htmlFor="t-hs">Applies to</Label>
                <select id="t-hs" name="hsCode" className={selectClass} defaultValue="7103">
                  <option value="7103">Loose stones (7103)</option>
                  <option value="7113">Jewellery (7113)</option>
                  <option value="ALL">All goods</option>
                </select>
              </div>
              <div>
                <Label htmlFor="t-rate">Rate (%)</Label>
                <Input id="t-rate" name="ratePct" type="number" step="0.01" min="0" required />
              </div>
              <div className="lg:col-span-2">
                <Label htmlFor="t-url">Source link (optional)</Label>
                <Input id="t-url" name="sourceUrl" type="url" placeholder="Customs site, agent's email..." />
              </div>
              <div className="sm:col-span-2 lg:col-span-5">
                <Label htmlFor="t-note">Note (optional)</Label>
                <Input id="t-note" name="note" placeholder="E.g. confirmed by our customs agent, 0% inside the free zone" />
              </div>
            </div>
          </ActionForm>
        </div>
      </section>

      {/* Exports there */}
      <section className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
        <ExportTrendChart points={[...trend.values()]} title={`Sri Lanka's recorded exports to ${destination.name} (USD)`} />
      </section>

      {/* Fares */}
      <section className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
        <h2 className="font-serif text-xl text-charcoal">Fares Colombo → {destination.hubIata ?? "—"}</h2>
        {fares.length === 0 ? (
          <p className="mt-2 text-sm text-charcoal/60">No fares yet. They&apos;re fetched daily once the Travelpayouts token is set, or add one you&apos;ve found below.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border-subtle text-sm">
            {fares.map((f) => (
              <li key={f.id} className="flex flex-wrap justify-between gap-3 py-2">
                <span className="text-charcoal">
                  {formatPrice(f.priceUsd)} · {f.departDate.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                  {f.airline ? ` · ${f.airline}` : ""}
                  {f.stops != null ? ` · ${f.stops === 0 ? "direct" : `${f.stops} stop${f.stops === 1 ? "" : "s"}`}` : ""}
                </span>
                <span className="flex items-center gap-3">
                  <AsOf date={f.fetchedAt} level={freshness(f.fetchedAt, "fare")} prefix={`${f.source} · `} />
                  {f.link && <a href={safeHref(f.link)} target="_blank" rel="noopener noreferrer" className="text-xs text-gold-deep underline">open</a>}
                </span>
              </li>
            ))}
          </ul>
        )}
        <ActionForm action={addManualFare} submitLabel="Add fare" className="mt-4 border-t border-border-subtle pt-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <Label htmlFor="f-dest">To (airport)</Label>
              <Input id="f-dest" name="destination" defaultValue={destination.hubIata ?? ""} required maxLength={3} />
            </div>
            <div>
              <Label htmlFor="f-date">Departure</Label>
              <Input id="f-date" name="departDate" type="date" required />
            </div>
            <div>
              <Label htmlFor="f-price">Fare (USD)</Label>
              <Input id="f-price" name="priceUsd" type="number" step="1" min="0" required />
            </div>
            <div>
              <Label htmlFor="f-airline">Airline (optional)</Label>
              <Input id="f-airline" name="airline" />
            </div>
            <div>
              <Label htmlFor="f-stops">Stops (optional)</Label>
              <Input id="f-stops" name="stops" type="number" min="0" max="5" />
            </div>
          </div>
        </ActionForm>
      </section>

      {/* Buying prices */}
      <section className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
        <h2 className="font-serif text-xl text-charcoal">Buying prices</h2>
        <p className="mt-1 text-sm text-charcoal/60">No data feed exists for these: record what you see at fairs, in buyers&apos; quotes and in your own sales. International references show here too.</p>
        {prices.length > 0 && (
          <ul className="mt-3 divide-y divide-border-subtle text-sm">
            {prices.map((p) => (
              <li key={p.id} className="flex flex-wrap items-start justify-between gap-3 py-2">
                <div className="min-w-0">
                  <span className="text-charcoal">
                    {p.stone}{p.quality ? `, ${p.quality}` : ""}{p.caratFrom != null || p.caratTo != null ? ` · ${p.caratFrom ?? 0}–${p.caratTo ?? "+"} ct` : ""}: {formatPrice(p.priceUsdPerCtLow)}–{formatPrice(p.priceUsdPerCtHigh)}/ct
                  </span>
                  <span className="block text-xs text-charcoal/60">
                    {p.basis.toLowerCase().replace("_", " ")} · {p.destIso2 ?? "international"} · {p.source}{" "}
                    {p.sourceUrl && <a href={safeHref(p.sourceUrl)} target="_blank" rel="noopener noreferrer" className="text-gold-deep underline">link</a>}
                  </span>
                </div>
                <span className="flex items-center gap-3">
                  <AsOf date={p.observedAt} level={freshness(p.observedAt, "price")} prefix="seen " />
                  <RowAction action={deleteMarketPrice.bind(null, p.id)} label="Delete" danger confirmText="Delete this price?" />
                </span>
              </li>
            ))}
          </ul>
        )}
        <ActionForm action={addMarketPrice} submitLabel="Add price" className="mt-4 border-t border-border-subtle pt-4">
          <input type="hidden" name="destIso2" value={iso2} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div><Label htmlFor="p-stone">Stone</Label><Input id="p-stone" name="stone" required placeholder="Blue sapphire" /></div>
            <div><Label htmlFor="p-quality">Quality (optional)</Label><Input id="p-quality" name="quality" placeholder="Fine, unheated" /></div>
            <div><Label htmlFor="p-cfrom">From (ct)</Label><Input id="p-cfrom" name="caratFrom" type="number" step="0.01" min="0" /></div>
            <div><Label htmlFor="p-cto">To (ct)</Label><Input id="p-cto" name="caratTo" type="number" step="0.01" min="0" /></div>
            <div><Label htmlFor="p-low">Low (USD/ct)</Label><Input id="p-low" name="priceUsdPerCtLow" type="number" step="1" min="0" required /></div>
            <div><Label htmlFor="p-high">High (USD/ct)</Label><Input id="p-high" name="priceUsdPerCtHigh" type="number" step="1" min="0" required /></div>
            <div>
              <Label htmlFor="p-basis">Price type</Label>
              <select id="p-basis" name="basis" className={selectClass} defaultValue="WHOLESALE">
                <option value="WHOLESALE">Wholesale / trade</option>
                <option value="RETAIL">Retail</option>
                <option value="OWN_SALE">Our own sale</option>
              </select>
            </div>
            <div><Label htmlFor="p-date">Seen on</Label><Input id="p-date" name="observedAt" type="date" required /></div>
            <div className="sm:col-span-2"><Label htmlFor="p-source">Where from</Label><Input id="p-source" name="source" required placeholder="Bangkok fair, buyer quote, GemGuide..." /></div>
            <div className="sm:col-span-2"><Label htmlFor="p-url">Link (optional)</Label><Input id="p-url" name="sourceUrl" type="url" /></div>
          </div>
        </ActionForm>
      </section>

      {/* Settings */}
      <section className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
        <h2 className="font-serif text-xl text-charcoal">Settings &amp; notes</h2>
        <ActionForm action={updateDestination.bind(null, iso2)} submitLabel="Save settings" reset={false} className="mt-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div><Label htmlFor="d-hub">Hub airport</Label><Input id="d-hub" name="hubIata" defaultValue={destination.hubIata ?? ""} maxLength={3} /></div>
            <div><Label htmlFor="d-cur">Currency</Label><Input id="d-cur" name="currency" defaultValue={destination.currency} maxLength={3} required /></div>
            <div>
              <Label htmlFor="d-base">Duty charged on</Label>
              <select id="d-base" name="dutyBase" className={selectClass} defaultValue={destination.dutyBase}>
                <option value="CIF">CIF (goods + freight + insurance)</option>
                <option value="FOB">FOB (goods only)</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <Label htmlFor="d-notes">Notes — laws, documents, contacts</Label>
              <Textarea id="d-notes" name="notes" defaultValue={destination.notes ?? ""} rows={4} placeholder="E.g. ship via DMCC free zone to avoid the 5% duty; buyer needs a certificate of origin." />
            </div>
            <label className="flex items-center gap-2 text-sm text-charcoal/75 sm:col-span-3">
              <input type="checkbox" name="enabled" defaultChecked={destination.enabled} className="accent-gold" /> Show on the overview
            </label>
          </div>
        </ActionForm>
      </section>
    </div>
  );
}
