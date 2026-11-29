"use client";

import { useState } from "react";

// Choosing a mineral's colour range by colour rather than by typing hue
// degrees: tap a colour family to fill the range in, then fine-tune either
// end on a rainbow strip. A range may wrap past 360° (Ruby: 345° → 10°),
// read the same way as the gem form's colour slider (gem-visualizer/color).

const FAMILIES = [
  { label: "Red", min: 345, max: 10 },
  { label: "Orange", min: 15, max: 40 },
  { label: "Yellow", min: 45, max: 65 },
  { label: "Green", min: 90, max: 160 },
  { label: "Teal", min: 165, max: 195 },
  { label: "Blue", min: 195, max: 250 },
  { label: "Violet", min: 255, max: 290 },
  { label: "Pink", min: 300, max: 345 },
  { label: "Any colour", min: 0, max: 360 },
] as const;

const RAINBOW = `linear-gradient(to right, ${Array.from({ length: 13 }, (_, i) => `hsl(${i * 30} 70% 50%)`).join(", ")})`;

function span(min: number, max: number): number {
  return min <= max ? max - min : 360 - min + max;
}

/** The colours a range covers, as a CSS gradient (wrap-aware). */
export function hueBandGradient(min: number, max: number): string {
  const s = span(min, max);
  if (s === 0) return `hsl(${min} 70% 50%)`;
  const stops = Array.from({ length: 7 }, (_, i) => `hsl(${Math.round((min + (s * i) / 6) % 360)} 70% 50%)`);
  return `linear-gradient(to right, ${stops.join(", ")})`;
}

/** A small strip of the range's colours, for lists. */
export function HueBand({ min, max, className = "" }: { min: number; max: number; className?: string }) {
  return <span aria-hidden className={`inline-block h-3 w-16 rounded-full border border-charcoal/10 align-middle ${className}`} style={{ background: hueBandGradient(min, max) }} />;
}

export function HueRangePicker({ defaultMin = 195, defaultMax = 250, idPrefix }: { defaultMin?: number; defaultMax?: number; idPrefix: string }) {
  const [min, setMin] = useState(defaultMin);
  const [max, setMax] = useState(defaultMax);
  const active = FAMILIES.find((f) => f.min === min && f.max === max)?.label;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Colour family">
        {FAMILIES.map((f) => (
          <button
            key={f.label}
            type="button"
            onClick={() => { setMin(f.min); setMax(f.max); }}
            aria-pressed={active === f.label}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs text-charcoal transition-colors ${active === f.label ? "border-gold bg-gold/15" : "border-charcoal/20 hover:border-charcoal/50"}`}
          >
            <span className="h-3 w-3 rounded-full border border-charcoal/10" style={{ background: f.label === "Any colour" ? RAINBOW : hueBandGradient(f.min, f.max) }} aria-hidden />
            {f.label}
          </button>
        ))}
      </div>

      <div>
        <div className="flex items-center justify-between text-xs text-charcoal/70">
          <span>Selected colours</span>
          <span>{min}° → {max}°</span>
        </div>
        <div className="mt-1 h-6 rounded-md border border-charcoal/10" style={{ background: hueBandGradient(min, max) }} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {([["From", min, setMin, `${idPrefix}-hueMin`], ["To", max, setMax, `${idPrefix}-hueMax`]] as const).map(([label, value, set, id]) => (
          <div key={label}>
            <label htmlFor={id} className="flex items-center gap-2 text-xs text-charcoal/70">
              <span className="h-3 w-3 rounded-full border border-charcoal/10" style={{ background: `hsl(${value} 70% 50%)` }} aria-hidden />
              {label} · {value}°
            </label>
            <input
              id={id}
              type="range"
              min={0}
              max={360}
              value={value}
              onChange={(e) => set(Number(e.target.value))}
              className="mt-1 h-3 w-full cursor-pointer appearance-none rounded-full accent-charcoal"
              style={{ background: RAINBOW }}
            />
          </div>
        ))}
      </div>
      <input type="hidden" name="hueMin" value={min} />
      <input type="hidden" name="hueMax" value={max} />
    </div>
  );
}
