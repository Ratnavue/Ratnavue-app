import { memo, type CSSProperties } from "react";
import { SHAPES, type ShapePart } from "@/lib/effect-shapes";
import { AMOUNTS, DEFAULT_TUNING, EFFECTS, SIZES, SPEEDS, STRENGTHS, type EffectKey, type EffectTuning } from "@/lib/site-effects";
import { cn } from "@/lib/utils";

// Seeded (mulberry32), not Math.random(): the same scatter on the server and
// in the browser, so it hydrates cleanly.
function seededRandom(seed: number): number {
  let t = (seed + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const between = ([low, high]: [number, number], t: number) => low + t * (high - low);

/** Fills its positioned parent with moving snow, leaves, lanterns... Pure CSS
 * motion (the fx-* rules in globals.css), never clickable, and absent for
 * visitors who ask their device for less motion. Travel distances come from
 * --fx-w/--fx-h, the size of the area (the screen unless the parent sets them). */
export const EffectField = memo(function EffectField({ effects, tuning = DEFAULT_TUNING }: { effects: readonly EffectKey[]; tuning?: EffectTuning }) {
  // Two crowds share the room, so neither is at full count.
  const share = effects.filter((e) => EFFECTS[e].count > 1).length > 1 ? 1.4 : 1;
  return (
    <div className="fx-field pointer-events-none absolute inset-0 select-none overflow-hidden" aria-hidden>
      {effects.map((key, layer) => {
        const effect = EFFECTS[key];
        const inPlace = ["twinkle", "bloom", "burst"].includes(effect.motion);
        const sideways = ["blow", "fly"].includes(effect.motion);
        const count = effect.count === 1 ? 1 : Math.max(1, Math.round((effect.count * AMOUNTS[tuning.amount].factor) / share));
        return Array.from({ length: count }, (_, i) => {
          const r = (n: number) => seededRandom(layer * 5003 + i * 11 + n + key.length * 101);
          const seconds = between(effect.seconds, r(2)) * SPEEDS[tuning.speed].factor;
          const shape = effect.shapes && (SHAPES[effect.shapes[i % effect.shapes.length]] as ShapePart[]);
          const style = {
            // Spread evenly across, then nudged, so there are no bare patches.
            left: inPlace || ["fall", "rise"].includes(effect.motion) ? `${(((i * 0.618 + r(0) * 0.12) % 1) * 100).toFixed(1)}%` : 0,
            top: inPlace ? `${(r(7) * (effect.motion === "burst" ? 60 : 92)).toFixed(1)}%` : sideways ? `${(r(7) * (effect.motion === "blow" ? 55 : 80)).toFixed(1)}%` : undefined,
            color: effect.colors[i % effect.colors.length],
            "--fx-size": `${(between(effect.size, r(1)) * SIZES[tuning.size].factor).toFixed(1)}px`,
            "--fx-time": `${seconds.toFixed(2)}s`,
            // Negative: already part-way through when the page opens.
            "--fx-delay": `${(-(effect.motion === "walk" ? (i / count) * 0.6 + 0.2 : r(3)) * seconds).toFixed(2)}s`,
            "--fx-drift": `${((r(4) - 0.5) * 130).toFixed(0)}px`,
            "--fx-turn": effect.tumble ? `${((r(5) < 0.5 ? -1 : 1) * (200 + r(5) * 380)).toFixed(0)}deg` : "0deg",
            "--fx-opacity": ((0.7 + r(6) * 0.3) * STRENGTHS[tuning.strength].factor).toFixed(2),
          } as CSSProperties;
          return (
            // Phones get three in five: less to draw, and less room to fill.
            <span key={`${key}-${i}`} style={style} className={cn("fx-particle", `fx-${effect.motion}`, count > 6 && i % 5 > 2 && "max-sm:hidden")}>
              {shape ? (
                <svg viewBox="0 0 24 24" className={effect.tumble || inPlace ? undefined : "fx-rock"}>
                  {shape.map((p, n) => (
                    <path key={n} d={p.d} opacity={p.opacity} fillRule="evenodd" fill={p.stroke ? "none" : (p.color ?? "currentColor")} {...(p.stroke ? { stroke: p.color ?? "currentColor", strokeWidth: p.stroke, strokeLinecap: "round" as const, strokeDasharray: p.dash } : {})} />
                  ))}
                </svg>
              ) : effect.emoji ? (
                <span className="fx-emoji">{effect.emoji}</span>
              ) : (
                <span className="fx-glow" />
              )}
            </span>
          );
        });
      })}
    </div>
  );
});
