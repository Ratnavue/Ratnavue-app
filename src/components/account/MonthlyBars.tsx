"use client";

import { useState } from "react";
import { useLocale } from "next-intl";
import { niceTicks } from "@/lib/promoter-earnings";

// A bar per month (one series, gold, so no legend), on round ticks from 0
// with a faint grid. Each bar is a button: hover or keyboard focus shows its
// tooltip, and its accessible name says the same. Used by the promoter's
// earnings and link-visit charts.

export interface MonthlyBar {
  /** "2027-01" */
  key: string;
  value: number;
  /** Lines under the month in the tooltip, e.g. the amount and the sales. */
  tip: string[];
}

export function monthDate(key: string) {
  const [year, month] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 15));
}

export function useMonthFormats() {
  const locale = useLocale();
  return {
    short: new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" }),
    long: new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }),
  };
}

export function MonthlyBars({ bars, caption }: { bars: MonthlyBar[]; caption: string }) {
  const locale = useLocale();
  const months = useMonthFormats();
  const [active, setActive] = useState<number | null>(null);
  const compact = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 });

  const ticks = niceTicks(Math.max(0, ...bars.map((b) => b.value)));
  const top = ticks[ticks.length - 1] || 1;
  const lastIndex = bars.length - 1;

  return (
    <figure>
      <figcaption className="sr-only">{caption}</figcaption>
      <div className="flex gap-2">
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
              {bars.map((b, i) => {
                const height = (b.value / top) * 100;
                const month = months.long.format(monthDate(b.key));
                const align = i < 2 ? "left-0" : i > lastIndex - 2 ? "right-0" : "left-1/2 -translate-x-1/2";
                return (
                  <button
                    key={b.key}
                    type="button"
                    aria-label={`${month}: ${b.tip.join(" · ")}`}
                    onMouseEnter={() => setActive(i)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                    className={`relative flex h-full flex-1 items-end justify-center rounded-sm focus-visible:outline-2 focus-visible:outline-gold-deep ${active === i ? "bg-charcoal/5" : ""}`}
                  >
                    {b.value > 0 && <span className="block w-3/5 max-w-7 rounded-t-[4px] bg-gold" style={{ height: `${height}%` }} />}
                    {active === i && (
                      <span
                        role="tooltip"
                        className={`pointer-events-none absolute z-10 whitespace-nowrap rounded-md border border-border-subtle bg-surface px-2 py-1 text-left text-xs text-charcoal shadow-md ${align}`}
                        style={{ bottom: `calc(${height}% + 6px)` }}
                      >
                        <span className="block text-charcoal/60">{month}</span>
                        {b.tip.map((line, n) => (
                          <span key={n} className={`block tabular-nums ${n === 0 ? "font-medium" : "text-charcoal/60"}`}>{line}</span>
                        ))}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="mt-1 flex text-[10px] text-charcoal/55" aria-hidden>
            {bars.map((b, i) => (
              // The newest month always labelled; every other one on a phone.
              <span key={b.key} className={`flex-1 text-center ${(lastIndex - i) % 2 ? "hidden sm:block" : ""}`}>
                {months.short.format(monthDate(b.key))}
              </span>
            ))}
          </div>
        </div>
      </div>
    </figure>
  );
}

export function StatTiles({ tiles }: { tiles: { label: string; value: string; note?: string }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {tiles.map((tile) => (
        <div key={tile.label} className="rounded-lg border border-border-subtle p-3">
          <dt className="text-xs text-charcoal/60">{tile.label}</dt>
          <dd className="mt-1 font-serif text-xl text-charcoal tabular-nums">{tile.value}</dd>
          {tile.note && <dd className="mt-0.5 text-xs text-charcoal/55 tabular-nums">{tile.note}</dd>}
        </div>
      ))}
    </dl>
  );
}
