import { formatPrice } from "@/lib/utils";

// Sri Lanka's exports by year, loose stones and jewellery stacked (they add
// up to the gem-and-jewellery total). Plain HTML bars: a hover title on each
// segment, the total printed above each bar, a legend, and the same figures
// as a table underneath. Colours validated for the admin's light surface
// (dataviz validator: lightness, chroma, CVD and contrast all pass).

export const SERIES_COLORS = { "7103": "#4a72b8", "7113": "#b88a35" } as const;
const LABELS = { "7103": "Loose stones (7103)", "7113": "Jewellery (7113)" } as const;

export interface TrendPoint {
  period: string;
  "7103": number;
  "7113": number;
}

function compactUsd(value: number): string {
  if (value >= 1e9) return `$${(value / 1e9).toFixed(1)}B`;
  if (value >= 1e6) return `$${(value / 1e6).toFixed(value >= 1e8 ? 0 : 1)}M`;
  if (value >= 1e3) return `$${Math.round(value / 1e3)}K`;
  return `$${Math.round(value)}`;
}

export function ExportTrendChart({ points, title }: { points: TrendPoint[]; title: string }) {
  if (points.length === 0) {
    return <p className="text-sm text-charcoal/60">No export figures yet — they arrive with the first data sync.</p>;
  }
  const totals = points.map((p) => p["7103"] + p["7113"]);
  const max = Math.max(...totals, 1);

  return (
    <figure>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-charcoal">{title}</span>
        <span className="flex gap-4 text-xs text-charcoal/70">
          {(["7103", "7113"] as const).map((k) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SERIES_COLORS[k] }} aria-hidden />
              {LABELS[k]}
            </span>
          ))}
        </span>
      </figcaption>
      <div className="mt-4 flex h-44 items-end gap-3 border-b border-charcoal/15" role="img" aria-label={`${title}, by year`}>
        {points.map((p, i) => (
          <div key={p.period} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end">
            <span className="mb-1 text-[11px] text-charcoal/70">{compactUsd(totals.at(i) ?? 0)}</span>
            <div className="flex w-full max-w-14 flex-col-reverse gap-[2px]" style={{ height: `${((totals.at(i) ?? 0) / max) * 85}%` }}>
              {(["7103", "7113"] as const).map((k) =>
                p[k] > 0 ? (
                  <div
                    key={k}
                    title={`${p.period} · ${LABELS[k]}: ${formatPrice(p[k])}`}
                    className="w-full first:rounded-b-none last:rounded-t-[4px]"
                    style={{ background: SERIES_COLORS[k], flexGrow: p[k], minHeight: 2 }}
                  />
                ) : null,
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-3">
        {points.map((p) => (
          <span key={p.period} className="min-w-0 flex-1 text-center text-[11px] text-charcoal/60">{p.period}</span>
        ))}
      </div>
      <details className="mt-3 text-xs text-charcoal/70">
        <summary className="cursor-pointer">Show as a table</summary>
        <table className="mt-2 w-full text-left">
          <thead>
            <tr className="text-charcoal/55"><th className="py-1 font-normal">Year</th><th className="py-1 font-normal">Loose stones</th><th className="py-1 font-normal">Jewellery</th><th className="py-1 font-normal">Total</th></tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.period} className="border-t border-border-subtle">
                <td className="py-1">{p.period}</td>
                <td className="py-1">{formatPrice(p["7103"])}</td>
                <td className="py-1">{formatPrice(p["7113"])}</td>
                <td className="py-1">{formatPrice(p["7103"] + p["7113"])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
