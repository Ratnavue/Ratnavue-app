import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { BackLink } from "@/components/admin/BackLink";
import { BarChart } from "@/components/admin/charts/BarChart";
import { Panel, Stat } from "@/components/admin/ledger/Panel";
import { CARD_FIRST, CARD_TABLE, CARD_TBODY, CARD_TD, CARD_THEAD, CARD_TR } from "@/components/admin/responsive-table";
import { Pagination } from "@/components/ui/Pagination";
import { moneyByCurrency } from "@/lib/payments-shared";
import { getStockBook } from "@/lib/stock";
import { AGES, getUnsoldStock, type StockRow } from "@/lib/stock-report";
import { ledgerMoney } from "@/lib/trade-shared";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 30;
const KINDS = ["loose", "gem", "jewelry"] as const;

const inAge = (row: StockRow, age: (typeof AGES)[number]) => row.days >= age.from && row.days <= age.to;
const total = (rows: StockRow[], key: "cost" | "worth") => moneyByCurrency(rows.flatMap((r) => (r[key] === null ? [] : [{ amount: r[key], currency: r.currency }])));

export default async function StockReportPage({ searchParams }: PageProps<"/admin/stock-report">) {
  const sp = await searchParams;
  const rows = await getUnsoldStock(await getStockBook());
  const age = AGES.find((a) => a.key === sp.age);
  const shown = rows.filter((r) => !age || inAge(r, age)).sort((a, b) => b.days - a.days || (b.cost ?? 0) - (a.cost ?? 0));
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const uncosted = rows.filter((r) => r.cost === null).length;
  const currencies = (["LKR", "USD"] as const).filter((c) => rows.some((r) => r.currency === c && r.cost));
  const [t, tCommon] = await Promise.all([getTranslations("admin.ledger.stockReport"), getTranslations("admin.common")]);

  return (
    <div>
      <BackLink href="/admin" label={tCommon("backToDashboard")} />
      <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>
      <p className="mt-1 max-w-prose text-sm text-charcoal/65">{t("intro")}</p>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("moneyIn")} value={total(rows, "cost")} hint={uncosted > 0 ? t("uncosted", { count: uncosted, total: rows.length }) : t("atCost")} />
        {KINDS.map((k) => {
          const some = rows.filter((r) => r.kind === k);
          return <Stat key={k} label={t(`kind.${k}`)} value={total(some, "cost")} hint={t("kindHint", { count: some.length, worth: total(some, "worth") })} />;
        })}
      </div>

      {currencies.length > 0 && (
        <div className={cn("mt-6 grid gap-4", currencies.length > 1 && "lg:grid-cols-2")}>
          {currencies.map((c) => (
            <Panel key={c} title={currencies.length > 1 ? t(`byAgeIn.${c}`) : t("byAge")}>
              <BarChart wide data={AGES.map((a) => ({ label: t(`age.${a.key}`), value: rows.filter((r) => r.currency === c && inAge(r, a)).reduce((n, r) => n + (r.cost ?? 0), 0) }))} valueLabel={(v) => ledgerMoney(v, c)} />
            </Panel>
          ))}
        </div>
      )}

      <Panel className="mt-6" title={t("longest")}>
        <div className="mb-3 flex flex-wrap gap-2">
          {[{ key: undefined }, ...AGES].map((a) => (
            <Link key={a.key ?? "all"} href={a.key ? `/admin/stock-report?age=${a.key}` : "/admin/stock-report"} scroll={false} aria-current={age?.key === a.key ? "true" : undefined} className={cn("rounded-full border px-3 py-1 text-xs", age?.key === a.key ? "border-charcoal bg-night text-cream" : "border-border-subtle text-charcoal/75")}>
              {`${a.key ? t(`age.${a.key}`) : t("all")} (${"from" in a ? rows.filter((r) => inAge(r, a)).length : rows.length})`}
            </Link>
          ))}
        </div>
        {shown.length === 0 ? (
          <p className="text-sm text-charcoal/65">{t("nothing")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className={CARD_TABLE}>
              <thead className={CARD_THEAD}>
                <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
                  <th className="px-4 py-3">{t("item")}</th>
                  <th className="px-4 py-3 text-right">{t("days")}</th>
                  <th className="px-4 py-3 text-right">{t("cost")}</th>
                  <th className="px-4 py-3 text-right">{t("shouldBring")}</th>
                </tr>
              </thead>
              <tbody className={CARD_TBODY}>
                {shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((r) => (
                  <tr key={r.key} className={CARD_TR}>
                    <td className={CARD_FIRST}><Link href={r.href} className="text-charcoal hover:text-gold-deep">{r.name}</Link><span className="block text-xs text-charcoal/65">{r.details}</span></td>
                    <td data-label={t("days")} className={`${CARD_TD} tabular-nums text-charcoal lg:text-right`}>{r.days}</td>
                    <td data-label={t("cost")} className={`${CARD_TD} tabular-nums text-charcoal lg:text-right`}>{r.cost === null ? <span className="text-charcoal/65">{t("notKnown")}</span> : ledgerMoney(r.cost, r.currency)}</td>
                    <td data-label={t("shouldBring")} className={`${CARD_TD} tabular-nums text-charcoal lg:text-right`}>{r.worth === null ? <span className="text-charcoal/65">{t("notSet")}</span> : ledgerMoney(r.worth, r.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination currentPage={page} totalPages={Math.max(1, Math.ceil(shown.length / PAGE_SIZE))} searchParams={sp} />
      </Panel>
    </div>
  );
}
