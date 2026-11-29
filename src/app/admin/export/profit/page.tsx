import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasStaffArea } from "@/lib/rbac";
import { ageLabel, latestFxRates, recentFares, resolveAllTariffs } from "@/lib/export-intel/rates";
import { deleteCostSheet } from "@/actions/export-intel";
import { BackLink } from "@/components/admin/BackLink";
import { ProfitCheckForm, type DestinationOption } from "@/components/admin/export/ProfitCheckForm";
import { RowAction } from "@/components/admin/export/ExportForms";
import { formatPrice } from "@/lib/utils";

export const metadata = { title: "Export Profit Check" };

export default async function ExportProfitPage() {
  const user = (await auth())?.user;
  if (!user || !hasStaffArea(user, "export")) notFound();

  const [destinations, fx, stones, jewellery, fares, sheets] = await Promise.all([
    prisma.exportDestination.findMany({ where: { enabled: true }, orderBy: { name: "asc" } }),
    latestFxRates(),
    resolveAllTariffs("7103"),
    resolveAllTariffs("7113"),
    recentFares(),
    prisma.exportCostSheet.findMany({ orderBy: { createdAt: "desc" }, take: 25 }),
  ]);

  const options: DestinationOption[] = destinations.map((d) => {
    const rates = (map: typeof stones) => {
      const t = map.get(d.iso2);
      return {
        duty: t?.duty?.ratePct ?? null,
        extra: t?.extraDuty?.ratePct ?? null,
        vat: t?.vat?.ratePct ?? null,
        unverified: [t?.duty, t?.extraDuty, t?.vat].some((r) => r?.source === "research"),
      };
    };
    return {
      iso2: d.iso2,
      name: d.name,
      currency: d.currency,
      dutyBase: d.dutyBase === "FOB" ? "FOB" : "CIF",
      rates: { "7103": rates(stones), "7113": rates(jewellery) },
      cheapestFareUsd: fares.find((f) => f.destination === d.hubIata)?.priceUsd ?? null,
    };
  });
  const fxForClient = Object.fromEntries(
    [...fx.entries()].map(([code, q]) => [code, { rate: q.rate, label: code === "USD" ? "USD 1" : `${code} ${q.rate.toFixed(code === "LKR" ? 2 : 4)} (${q.source}, ${ageLabel(q.asOf)})` }]),
  );
  const destName = new Map(destinations.map((d) => [d.iso2, d.name]));

  return (
    <div className="max-w-7xl">
      <BackLink href="/admin/export" label="Back to Export Overview" />
      <h1 className="font-serif text-3xl text-charcoal">Profit Check</h1>
      <p className="mt-1 text-sm text-charcoal/60">Will this item make money in that country? Every cost from Sri Lanka to the buyer, at today&apos;s rates.</p>

      <div className="mt-6">
        {options.length === 0 ? (
          <p className="text-sm text-charcoal/60">No destinations yet — add one under Data &amp; sources.</p>
        ) : (
          <ProfitCheckForm destinations={options} fx={fxForClient} defaultDest={options.find((o) => o.iso2 === "US")?.iso2 ?? options[0].iso2} />
        )}
      </div>

      <section className="mt-10">
        <h2 className="font-serif text-xl text-charcoal">Saved checks</h2>
        {sheets.length === 0 ? (
          <p className="mt-2 text-sm text-charcoal/60">None yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface">
            {sheets.map((s) => {
              const r = s.result as { marginUsd?: number; marginPct?: number; verdict?: string; saleUsd?: number };
              return (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                  <div className="min-w-0">
                    <span className="text-charcoal">{s.name}</span>
                    <span className="block text-xs text-charcoal/60">
                      {s.itemNumber ? `${s.itemNumber} · ` : ""}{destName.get(s.destIso2) ?? s.destIso2} · sale {formatPrice(r.saleUsd ?? 0)} · {ageLabel(s.createdAt)}
                    </span>
                  </div>
                  <span className="flex items-center gap-4">
                    <span className={r.verdict === "LOSS" ? "text-red-700" : r.verdict === "THIN" ? "text-amber-800" : "text-emerald-800"}>
                      {formatPrice(r.marginUsd ?? 0)} ({r.marginPct ?? 0}%)
                    </span>
                    <RowAction action={deleteCostSheet.bind(null, s.id)} label="Delete" danger confirmText={`Delete "${s.name}"?`} />
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
