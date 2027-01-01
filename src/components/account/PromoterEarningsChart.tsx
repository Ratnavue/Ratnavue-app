"use client";

import { useTranslations } from "next-intl";
import type { CurrencyEarnings, MonthlyVisits } from "@/lib/promoter-earnings";
import { MonthlyBars, StatTiles, monthDate, useMonthFormats } from "./MonthlyBars";

// The promoter's sales-referral page: one currency's commission per month
// (currencies never share an axis: the page renders one of these for each),
// and the visits to their link. Each has stat tiles, a bar chart and the
// same numbers as a table.

const money = (currency: string, amount: number) => `${currency} ${amount.toFixed(2)}`;

export function PromoterEarningsChart({ data }: { data: CurrencyEarnings }) {
  const t = useTranslations("account.salesReferral.earnings");
  const months = useMonthFormats();
  const best = data.months.reduce((a, b) => (b.amount > a.amount ? b : a), data.months[0]);

  return (
    <div>
      <p className="text-sm font-medium text-charcoal">{data.currency}</p>
      <div className="mt-2">
        <StatTiles
          tiles={[
            { label: t("thisMonth"), value: money(data.currency, data.thisMonth), note: t("lastMonth", { amount: money(data.currency, data.lastMonth) }) },
            { label: t("total"), value: money(data.currency, data.total) },
            { label: t("sales"), value: String(data.sales) },
            { label: t("average"), value: money(data.currency, data.average) },
          ]}
        />
      </div>
      <div className="mt-5">
        <MonthlyBars
          caption={t("chartLabel", { currency: data.currency, month: months.long.format(monthDate(best.key)), amount: money(data.currency, best.amount) })}
          bars={data.months.map((m) => ({ key: m.key, value: m.amount, tip: [money(data.currency, m.amount), t("salesCount", { count: m.sales })] }))}
        />
      </div>
      <details className="mt-3">
        <summary className="cursor-pointer text-xs text-charcoal/65">{t("showTable")}</summary>
        <table className="mt-2 w-full text-left text-sm">
          <thead className="text-xs text-charcoal/60">
            <tr>
              <th className="py-1 font-normal">{t("month")}</th>
              <th className="py-1 text-right font-normal">{t("sales")}</th>
              <th className="py-1 text-right font-normal">{t("commission")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle text-charcoal/80">
            {[...data.months].reverse().map((m) => (
              <tr key={m.key}>
                <td className="py-1">{months.long.format(monthDate(m.key))}</td>
                <td className="py-1 text-right tabular-nums">{m.sales}</td>
                <td className="py-1 text-right tabular-nums">{money(data.currency, m.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

/** `forAdmin` words it about the promoter ("their link") for the admin's promoter page. */
export function PromoterVisitsChart({ data, forAdmin = false }: { data: MonthlyVisits; forAdmin?: boolean }) {
  const t = useTranslations("account.salesReferral.earnings.visits");
  const months = useMonthFormats();
  const percent = (n: number) => `${(n * 100).toFixed(1)}%`;

  return (
    <div>
      <p className="text-sm font-medium text-charcoal">{t("title")}</p>
      <p className="mt-0.5 text-xs text-charcoal/55">{t(forAdmin ? "adminIntro" : "intro")}</p>
      <div className="mt-2">
        <StatTiles
          tiles={[
            { label: t("thisMonth"), value: String(data.thisMonth), note: t("lastMonth", { count: data.lastMonth }) },
            { label: t("total"), value: String(data.total) },
            { label: t("sales"), value: String(data.sales) },
            { label: t("conversion"), value: data.conversion == null ? "—" : percent(data.conversion) },
          ]}
        />
      </div>
      <div className="mt-5">
        <MonthlyBars
          caption={t(forAdmin ? "adminChartLabel" : "chartLabel", { total: data.total })}
          bars={data.months.map((m) => ({ key: m.key, value: m.visits, tip: [t("visitCount", { count: m.visits }), t("salesCount", { count: m.sales })] }))}
        />
      </div>
      <details className="mt-3">
        <summary className="cursor-pointer text-xs text-charcoal/65">{t("showTable")}</summary>
        <table className="mt-2 w-full text-left text-sm">
          <thead className="text-xs text-charcoal/60">
            <tr>
              <th className="py-1 font-normal">{t("month")}</th>
              <th className="py-1 text-right font-normal">{t("visitsColumn")}</th>
              <th className="py-1 text-right font-normal">{t("sales")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle text-charcoal/80">
            {[...data.months].reverse().map((m) => (
              <tr key={m.key}>
                <td className="py-1">{months.long.format(monthDate(m.key))}</td>
                <td className="py-1 text-right tabular-nums">{m.visits}</td>
                <td className="py-1 text-right tabular-nums">{m.sales}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
