// Hand-rolled — no charting library exists anywhere in this app, and none
// of these dashboards need more than a labeled proportional bar.
// Width-percentage divs rather than literal <svg> rects: they reflow
// naturally at any container width, which a fixed SVG viewBox would need
// extra work for.
// `wide` gives labels and values more room, for names and rupee amounts;
// `longLabels` more again, for labels like "Running the business".
export function BarChart({ data, valueLabel, wide = false, longLabels = false }: { data: { label: string; value: number }[]; valueLabel?: (v: number) => string; wide?: boolean; longLabels?: boolean }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="space-y-2.5">
      {data.map((d) => (
        <div key={d.label} className="flex items-center gap-3 text-sm">
          <span title={d.label} className={`${longLabels ? "w-28 leading-tight sm:w-44 sm:truncate" : `${wide ? "w-32" : "w-24"} truncate`} shrink-0 text-charcoal/65`}>{d.label}</span>
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-ivory-soft">
            <div className="h-full rounded-full bg-gold" style={{ width: `${(d.value / max) * 100}%` }} />
          </div>
          <span className={`${wide ? "w-28" : "w-16"} shrink-0 text-right text-charcoal`}>{valueLabel ? valueLabel(d.value) : d.value.toLocaleString()}</span>
        </div>
      ))}
      {data.length === 0 && <p className="text-sm text-charcoal/50">No data yet.</p>}
    </div>
  );
}
