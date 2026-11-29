import { geoCentroid, geoNaturalEarth1, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import type { GeometryCollection, Topology } from "topojson-specification";
import world from "world-atlas/countries-110m.json";
import type { DestinationRow } from "@/lib/export-intel/overview";
import { formatPrice } from "@/lib/utils";

// The export overview's world map: every destination as a bubble at its hub
// airport (so Hong Kong and Singapore, too small for the 1:110M outlines,
// still show), its country shaded too where it's large enough to see.
//  - colour = opportunity score, five steps of one blue ramp (the dataviz
//    reference sequential ramp, ordinal steps 250->650: lightest still
//    clears 2:1 on the page);
//  - bubble size = Sri Lanka's recorded exports there (area, not radius);
//  - faint routes from Colombo.
// Server-rendered SVG — no map library ships to the browser. Hovering a
// bubble or country shows its figures; the table under the map has them all.

const SCORE_STEPS = [
  { min: 80, color: "#0f4a96", label: "80–100" },
  { min: 60, color: "#1b64be", label: "60–79" },
  { min: 40, color: "#257de0", label: "40–59" },
  { min: 20, color: "#519ced", label: "20–39" },
  { min: 0, color: "#84b9f3", label: "0–19" },
] as const;

export function scoreColor(score: number): string {
  return (SCORE_STEPS.find((s) => score >= s.min) ?? SCORE_STEPS[SCORE_STEPS.length - 1]).color;
}

// Hub airports (lat, lon). Colombo is the origin of every route.
const AIRPORTS: Record<string, [number, number]> = {
  CMB: [7.18, 79.88], JFK: [40.64, -73.78], HKG: [22.31, 113.91], BKK: [13.69, 100.75], DXB: [25.25, 55.36],
  NRT: [35.77, 140.39], GVA: [46.24, 6.11], BOM: [19.09, 72.87], SIN: [1.36, 103.99], LHR: [51.47, -0.45],
  FRA: [50.04, 8.56], CDG: [49.01, 2.55], MXP: [45.63, 8.72], SYD: [-33.95, 151.18], PVG: [31.14, 121.81],
  YYZ: [43.68, -79.62], RUH: [24.96, 46.7], ICN: [37.46, 126.44], DOH: [25.27, 51.61], KUL: [2.74, 101.71],
};

const WIDTH = 960;
const HEIGHT = 470;

const topology = world as unknown as Topology<{ countries: GeometryCollection }>;
const countries = (feature(topology, topology.objects.countries) as FeatureCollection<Geometry, { name: string }>).features.filter(
  (f) => f.id !== "010", // Antarctica
);
const projection = geoNaturalEarth1().fitExtent([[8, 8], [WIDTH - 8, HEIGHT - 8]], { type: "FeatureCollection", features: countries });
const path = geoPath(projection);
const byNumeric = new Map(countries.map((f) => [String(f.id), f as Feature<Geometry, { name: string }>]));

function compactUsd(value: number | null): string {
  if (value == null) return "no recorded exports";
  if (value >= 1e6) return `$${(value / 1e6).toFixed(1)}M`;
  if (value >= 1e3) return `$${Math.round(value / 1e3)}K`;
  return `$${Math.round(value)}`;
}

function rateText(r: DestinationRow): string {
  const duty = r.stones.duty || r.stones.extraDuty ? (r.stones.duty?.ratePct ?? 0) + (r.stones.extraDuty?.ratePct ?? 0) : null;
  const vat = r.stones.vat?.ratePct ?? null;
  return `duty on stones ${duty == null ? "unknown" : `${Number(duty.toFixed(2))}%`}, VAT ${vat == null ? "unknown" : `${Number(vat.toFixed(2))}%`}`;
}

type Placed = { key: string; text: string; x: number; y: number; anchor: "start" | "end" | "middle" };
type Box = { x0: number; y0: number; x1: number; y1: number };

/**
 * Puts each label beside its bubble where it overlaps neither another label
 * nor another bubble — right, then left, then above, then below — keeping
 * the first clear spot (or the right side if none is clear). European hubs
 * sit close together, which is what this is for.
 */
function placeLabels(labelled: { row: DestinationRow; x: number; y: number; radius: number }[], all: { x: number; y: number; radius: number; row: DestinationRow }[]): Placed[] {
  const placed: Box[] = [];
  const out: Placed[] = [];
  const overlaps = (b: Box, a: Box) => b.x0 < a.x1 && b.x1 > a.x0 && b.y0 < a.y1 && b.y1 > a.y0;
  for (const p of [...labelled].sort((a, b) => b.row.score - a.row.score)) {
    const text = `${p.row.name} · ${p.row.score}`;
    const w = text.length * 6.6;
    const h = 14;
    const options: { x: number; y: number; anchor: Placed["anchor"]; box: Box }[] = [
      { x: p.x + p.radius + 4, y: p.y + 4, anchor: "start", box: { x0: p.x + p.radius + 4, y0: p.y - 8, x1: p.x + p.radius + 4 + w, y1: p.y + 6 } },
      { x: p.x - p.radius - 4, y: p.y + 4, anchor: "end", box: { x0: p.x - p.radius - 4 - w, y0: p.y - 8, x1: p.x - p.radius - 4, y1: p.y + 6 } },
      { x: p.x, y: p.y - p.radius - 5, anchor: "middle", box: { x0: p.x - w / 2, y0: p.y - p.radius - 5 - h, x1: p.x + w / 2, y1: p.y - p.radius - 5 } },
      { x: p.x, y: p.y + p.radius + 14, anchor: "middle", box: { x0: p.x - w / 2, y0: p.y + p.radius + 2, x1: p.x + w / 2, y1: p.y + p.radius + 16 } },
    ];
    const bubbles = all.filter((b) => b.row.iso2 !== p.row.iso2).map((b) => ({ x0: b.x - b.radius, y0: b.y - b.radius, x1: b.x + b.radius, y1: b.y + b.radius }));
    const choice = options.find((o) => o.box.x0 >= 0 && o.box.x1 <= WIDTH && !placed.some((b) => overlaps(o.box, b)) && !bubbles.some((b) => overlaps(o.box, b))) ?? options[0];
    placed.push(choice.box);
    out.push({ key: p.row.iso2, text, x: choice.x, y: choice.y, anchor: choice.anchor });
  }
  return out;
}

export function OpportunityMap({ rows }: { rows: DestinationRow[] }) {
  const isoNumericByIso2 = Object.fromEntries(rows.map((r) => [r.iso2, r.isoNumeric]));
  const shown = rows.filter((r) => r.enabled);
  const origin = projection([AIRPORTS.CMB[1], AIRPORTS.CMB[0]])!;
  const maxExports = Math.max(1, ...shown.map((r) => r.lkExportsUsd ?? 0));

  const points = shown
    .map((r) => {
      const hub = r.hubIata ? AIRPORTS[r.hubIata] : undefined;
      const country = byNumeric.get(isoNumericByIso2[r.iso2] ?? "");
      const lonLat: [number, number] | null = hub ? [hub[1], hub[0]] : country ? (geoCentroid(country) as [number, number]) : null;
      const xy = lonLat ? projection(lonLat) : null;
      if (!xy) return null;
      // Area proportional to exports: radius from the square root.
      const radius = 5 + 17 * Math.sqrt((r.lkExportsUsd ?? 0) / maxExports);
      return { row: r, x: xy[0], y: xy[1], radius };
    })
    .filter((p): p is NonNullable<typeof p> => p != null)
    // Big bubbles first so small ones sit on top and stay hoverable.
    .sort((a, b) => b.radius - a.radius);

  // Name the five best-scoring destinations on the map; the rest on hover.
  const labelled = new Set([...shown].sort((a, b) => b.score - a.score).slice(0, 5).map((r) => r.iso2));
  const tracked = new Map(shown.map((r) => [isoNumericByIso2[r.iso2], r]));

  return (
    <figure>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-3">
        <span className="text-sm font-medium text-charcoal">Where the opportunity is</span>
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-charcoal/70">
          <span>Score</span>
          {[...SCORE_STEPS].reverse().map((s) => (
            <span key={s.label} className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} aria-hidden />
              {s.label}
            </span>
          ))}
          <span className="text-charcoal/55">· bubble size = Sri Lanka&apos;s exports there</span>
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="mt-3 h-auto w-full" role="img" aria-label="World map of export destinations, coloured by opportunity score and sized by Sri Lanka's exports there">
        <g>
          {countries.map((f) => {
            const row = tracked.get(String(f.id));
            const d = path(f) ?? undefined;
            if (!d) return null;
            return (
              <path
                key={String(f.id)}
                d={d}
                fill={row ? scoreColor(row.score) : "#e6e1d6"}
                fillOpacity={row ? 0.35 : 1}
                stroke="#fffdf9"
                strokeWidth={0.6}
              >
                {row && <title>{`${row.name} — score ${row.score}/100 · Sri Lanka's exports ${compactUsd(row.lkExportsUsd)} · ${rateText(row)}`}</title>}
              </path>
            );
          })}
        </g>
        <g fill="none" stroke="#4a72b8" strokeOpacity={0.28} strokeWidth={1}>
          {points.map((p) => {
            // A gentle arc: control point lifted off the straight line.
            const mx = (origin[0] + p.x) / 2;
            const my = (origin[1] + p.y) / 2 - Math.hypot(p.x - origin[0], p.y - origin[1]) * 0.18;
            return <path key={p.row.iso2} d={`M${origin[0]},${origin[1]} Q${mx},${my} ${p.x},${p.y}`} />;
          })}
        </g>
        <g>
          {points.map((p) => (
            <circle key={p.row.iso2} cx={p.x} cy={p.y} r={p.radius} fill={scoreColor(p.row.score)} fillOpacity={0.9} stroke="#fffdf9" strokeWidth={2}>
              <title>{`${p.row.name} — score ${p.row.score}/100 · Sri Lanka's exports ${compactUsd(p.row.lkExportsUsd)}${p.row.lkExportsYear ? ` (${p.row.lkExportsYear})` : ""} · ${rateText(p.row)}${p.row.cheapestFare ? ` · fare from ${formatPrice(p.row.cheapestFare.priceUsd)}` : ""}`}</title>
            </circle>
          ))}
        </g>
        <g>
          <circle cx={origin[0]} cy={origin[1]} r={5} fill="#141b2d" stroke="#fffdf9" strokeWidth={2} />
          <text x={origin[0]} y={origin[1] + 18} textAnchor="middle" fontSize={12} fontWeight={600} fill="#141b2d">Colombo</text>
        </g>
        <g fontSize={12} fill="#141b2d">
          {placeLabels(points.filter((p) => labelled.has(p.row.iso2)), points).map((l) => (
            <text key={l.key} x={l.x} y={l.y} textAnchor={l.anchor} stroke="#fffdf9" strokeWidth={3} paintOrder="stroke">
              {l.text}
            </text>
          ))}
        </g>
      </svg>
      <p className="mt-1 text-[11px] text-charcoal/55">Hover a bubble or country for its figures. Routes run from Colombo to each destination&apos;s main airport.</p>
    </figure>
  );
}
