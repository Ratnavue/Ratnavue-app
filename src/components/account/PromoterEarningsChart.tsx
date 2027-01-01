"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { niceTicks, type CurrencyEarnings } from "@/lib/promoter-earnings";

// One currency's commission per month on the promoter's sales-referral page:
// stat tiles, then a bar per month (gold, one series, so no legend) with a
// tooltip on hover or keyboard focus, and the same numbers as a table.
// Currencies never share an axis: the page renders one of these for each.

const money = (currency: string, amount: number) => `${currency} ${amount.toFixed(2)}`;

function monthDate(key: string) {
  const [year, month] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 15));
}

export function PromoterEarningsChart({ data }: { data: CurrencyEarnings }) {
  const t = useTranslations("account.salesReferral.earnings");
  const locale = useLocale();
  const [active, setActive] = useState<number | null>(null);

  const shortMonth = new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" });
  const longMonth = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  const compact = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 });

  const max = Math.max(...data.months.map((m) => m.amount));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1] || 1;
  const best = data.months.reduce((a, b) => (b.amount > a.amount ? b : a), data.months[0]);
  const lastIndex = data.months.length - 1;

  const tiles = [
    { label: t("thisMonth"), value: money(data.currency, data.thisMonth), note: t("lastMonth", { amount: money(data.currency, data.lastMonth) }) },
    { label: t("total"), value: money(data.currency, data.total) },
    { label: t("sales"), value: String(data.sales) },
    { label: t("average"), value: money(data.currency, data.average) },
  ];

  return (
    <div>
      <p className="text-sm font-medium text-charcoal">{data.currency}</p>
      <dl className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-lg border border-border-subtle p-3">
            <dt className="text-xs text-charcoal/60">{tile.label}</dt>
            <dd className="mt-1 font-serif text-xl text-charcoal tabular-nums">{tile.value}</dd>
            {tile.note && <dd className="mt-0.5 text-xs text-charcoal/55 tabular-nums">{tile.note}</dd>}
          </div>
        ))}
      </dl>

      <figure className="mt-5">
        <figcaption className="sr-only">
          {t("chartLabel", { currency: data.currency, month: longMonth.format(monthDate(best.key)), amount: money(data.currency, best.amount) })}
        </figcaption>
        <div className="flex gap-2">
          {/* Y axis: round ticks from 0, the grid kept faint. */}
          <div className="relative h-40 w-10 shrink-0 text-right text-[10px] text-charcoal/50 tabular-nums" aria-hidden>
            {ticks.map((tick) => (
              <span key={tick} className="absolute right-0 -translate-y-1/2" style={{ bottom: `${(tick / top) * 100}%` }}>
                {compact.format(tick)}
              </span>
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <div className="relative h-40" onMouseLeave={() => setActive(null)}>
              {ticks.map((tick) => (
                <div
                  key={tick}
                  aria-hidden
                  className={`absolute inset-x-0 border-t ${tick === 0 ? "border-charcoal/25" : "border-charcoal/10"}`}
                  style={{ bottom: `${(tick / top) * 100}%` }}
                />
              ))}
              <div className="absolute inset-0 flex">
                {data.months.map((m, i) => {
                  const height = (m.amount / top) * 100;
                  const label = `${longMonth.format(monthDate(m.key))}: ${money(data.currency, m.amount)} · ${t("salesCount", { count: m.sales })}`;
                  const align = i < 2 ? "left-0" : i > lastIndex - 2 ? "right-0" : "left-1/2 -translate-x-1/2";
                  return (
                    <button
                      key={m.key}
                      type="button"
                      aria-label={label}
                      onMouseEnter={() => setActive(i)}
                      onFocus={() => setActive(i)}
                      onBlur={() => setActive(null)}
                      className={`relative flex h-full flex-1 items-end justify-center rounded-sm focus-visible:outline-2 focus-visible:outline-gold-deep ${active === i ? "bg-charcoal/5" : ""}`}
                    >
                      {m.amount > 0 && (
                        <span className="block w-3/5 max-w-7 rounded-t-[4px] bg-gold" style={{ height: `${height}%` }} />
                      )}
                      {active === i && (
                        <span
                          role="tooltip"
                          className={`pointer-events-none absolute z-10 whitespace-nowrap rounded-md border border-border-subtle bg-surface px-2 py-1 text-left text-xs text-charcoal shadow-md ${align}`}
                          style={{ bottom: `calc(${Math.max(height, 0)}% + 6px)` }}
                        >
                          <span className="block text-charcoal/60">{longMonth.format(monthDate(m.key))}</span>
                          <span className="block font-medium tabular-nums">{money(data.currency, m.amount)}</span>
                          <span className="block text-charcoal/60">{t("salesCount", { count: m.sales })}</span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="mt-1 flex text-[10px] text-charcoal/55" aria-hidden>
              {data.months.map((m, i) => (
                // The newest month always labelled; every other one on a phone.
                <span key={m.key} className={`flex-1 text-center ${(lastIndex - i) % 2 ? "hidden sm:block" : ""}`}>
                  {shortMonth.format(monthDate(m.key))}
                </span>
              ))}
            </div>
          </div>
        </div>
      </figure>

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
                <td className="py-1">{longMonth.format(monthDate(m.key))}</td>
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
