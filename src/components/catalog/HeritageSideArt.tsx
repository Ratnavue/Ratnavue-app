import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/**
 * Decorative side panels for product detail pages on wide viewports — fills
 * the bare gutters beside the max-w-6xl content column with single-line
 * "tattoo linework" art drawn from Sri Lankan heritage rather than an
 * abstract pattern, so the empty margin reads as belonging to the brand
 * rather than as filler. Reads top to bottom as one continuous vine (the
 * Kandyan-art "liya vela" scrolling-vine border motif) rooted in a
 * Sandakada Pahana — the carved semi-circular "moonstone" threshold stone
 * found at ancient temple and palace entrances — and blooming up through a
 * stylised Sigiriya rock, an elephant, and a lotus (Sri Lanka's national
 * flower). The moonstone base is a deliberate echo: a stone literally
 * called a "moonstone" anchoring a gemstone brand's own decoration.
 *
 * The panel spans its gutter (half of what's left beside the content
 * column) and the art inside is sticky and sized to the viewport, centred
 * in that gutter — so the whole piece stays in view while the shopper
 * scrolls the product, rather than one tall drawing mostly off-screen.
 * Around it: a faint gold glow, a hairline rule along the content edge,
 * the line itself fading out at both ends, a one-time draw-in when the page
 * opens, and a few slow sparkles (see globals.css; all motion is dropped
 * under prefers-reduced-motion).
 *
 * Only from 1440px wide: below that the gutter is too narrow for the art to
 * read. The parent must be `relative` and must not clip with
 * overflow-hidden (that would stop the sticky inner panel from sticking —
 * use overflow-x-clip). Hidden from screen readers as pure decoration.
 */
export function HeritageSideArt({ side }: { side: "left" | "right" }) {
  const fadeId = `heritage-fade-${side}`;
  const maskId = `heritage-mask-${side}`;
  const delay = (seconds: number) => ({ "--draw-delay": `${seconds}s` }) as CSSProperties;

  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute inset-y-0 hidden min-[1440px]:block", side === "left" ? "left-0" : "right-0")}
      style={{ width: "calc((100% - 72rem) / 2)" }}
    >
      {/* Hairline rule along the edge facing the content column. */}
      <div
        className={cn(
          "absolute inset-y-[8%] w-px bg-gradient-to-b from-transparent via-gold/25 to-transparent",
          side === "left" ? "right-6" : "left-6",
        )}
      />

      <div className="sticky top-20 flex h-[calc(100svh-6rem)] items-center justify-center px-8">
        {/* Soft glow the linework sits on. */}
        <div
          className="absolute inset-x-4 inset-y-[15%] rounded-full opacity-70 blur-3xl"
          style={{ background: "radial-gradient(closest-side, color-mix(in srgb, var(--color-gold) 14%, transparent), transparent)" }}
        />

        <svg
          viewBox="0 0 120 800"
          preserveAspectRatio="xMidYMid meet"
          className={cn("animate-heritage-draw relative h-full max-h-[52rem] w-full max-w-[10rem] text-gold", side === "right" && "-scale-x-100")}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <defs>
            {/* The whole drawing fades in from the top and out toward the
                base: one mask in the drawing's own coordinates (a gradient
                stroke would be read in each motif's shifted coordinates). */}
            <linearGradient id={fadeId} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="800">
              <stop offset="0" stopColor="#fff" stopOpacity="0.25" />
              <stop offset="0.12" stopColor="#fff" stopOpacity="0.7" />
              <stop offset="0.75" stopColor="#fff" stopOpacity="0.55" />
              <stop offset="1" stopColor="#fff" stopOpacity="0.12" />
            </linearGradient>
            <mask id={maskId} maskUnits="userSpaceOnUse" x="-20" y="-20" width="160" height="840">
              <rect x="-20" y="-20" width="160" height="840" fill={`url(#${fadeId})`} />
            </mask>
          </defs>

          <g mask={`url(#${maskId})`}>

          {/* The vine — one continuous line from the moonstone base up to the
              lotus, with the other motifs threaded along its length. */}
          <path pathLength={1} d="M60,112 C92,150 28,190 60,235 C90,275 30,300 46,335 C36,360 40,400 60,420 C90,445 30,480 45,510 C34,530 40,560 60,585 C88,610 32,635 60,660" />
          {/* Small leaf sprigs off the vine */}
          <g style={delay(0.9)}>
            <path pathLength={1} d="M60,150 Q78,146 82,132" />
            <path pathLength={1} d="M60,270 Q42,266 37,252" />
            <path pathLength={1} d="M60,400 Q80,398 86,384" />
            <path pathLength={1} d="M60,540 Q40,538 33,524" />
          </g>

          {/* Lotus bloom, top — 8 petals fanned from a shared centre. */}
          <g transform="translate(60,78)" style={delay(1.1)}>
            {Array.from({ length: 8 }, (_, i) => (
              <path key={i} pathLength={1} d="M0,0 C-13,-8 -13,-30 0,-40 C13,-30 13,-8 0,0 Z" transform={`rotate(${i * 45})`} />
            ))}
            <circle pathLength={1} r="7" />
          </g>

          {/* Sigiriya rock — a monolithic table-rock rising from a talus slope,
              two carved terrace lines, the summit structure's remnant, and a
              pair of birds passing on either side. */}
          <g transform="translate(13,250) scale(0.95)" style={delay(0.6)}>
            <path pathLength={1} d="M12,96 Q18,72 26,62 L27,34 Q28,18 40,10 Q50,4 60,7 Q71,10 75,22 Q78,30 75,36 L74,62 Q84,72 90,96 Z" />
            <path pathLength={1} d="M27,50 L74,50" />
            <path pathLength={1} d="M30,66 L72,66" />
            <path pathLength={1} d="M42,10 Q44,4 48,3" />
            <path pathLength={1} d="M18,30 Q10,26 8,32" />
            <path pathLength={1} d="M84,26 Q92,22 94,28" />
          </g>

          {/* Elephant, built from simple shapes rather than one intricate path. */}
          <g transform="translate(18,405) scale(0.9)" style={delay(0.4)}>
            <path pathLength={1} d="M20,45 Q14,30 30,22 Q45,14 62,20 Q76,25 78,38 Q80,48 72,50 L26,50 Q18,50 20,45 Z" />
            <path pathLength={1} d="M20,45 Q8,44 6,32 Q5,22 15,18 Q24,15 28,24 Q30,32 24,40 Q22,44 20,45 Z" />
            <path pathLength={1} d="M13,20 Q0,18 -1,32 Q0,42 12,38 Q16,36 15,28 Q14,22 13,20 Z" />
            <path pathLength={1} d="M8,32 Q2,40 6,50 Q8,56 14,54" />
            <path pathLength={1} d="M28,50 L27,62 M40,50 L39,62 M58,50 L59,62 M70,50 L71,62" strokeWidth="3" />
            <path pathLength={1} d="M78,38 Q86,42 84,50 Q83,53 86,54" />
            <circle cx="19" cy="28" r="0.9" fill="currentColor" stroke="none" />
          </g>

          {/* Sandakada Pahana — the moonstone threshold stone the whole vine
              grows from: concentric bands and a ring of rays. */}
          <g transform="translate(60,700)" style={delay(0.2)}>
            <path pathLength={1} d="M-50,0 A50,50 0 0 0 50,0" />
            <path pathLength={1} d="M-38,0 A38,38 0 0 0 38,0" />
            <path pathLength={1} d="M-26,0 A26,26 0 0 0 26,0" />
            <path pathLength={1} d="M-14,0 A14,14 0 0 0 14,0" />
            {Array.from({ length: 13 }, (_, i) => {
              const angle = (Math.PI * (i + 1)) / 14;
              const x1 = -50 * Math.cos(angle);
              const y1 = -50 * Math.sin(angle);
              const x2 = -58 * Math.cos(angle);
              const y2 = -58 * Math.sin(angle);
              return <path key={i} pathLength={1} d={`M${x1.toFixed(2)},${y1.toFixed(2)} L${x2.toFixed(2)},${y2.toFixed(2)}`} />;
            })}
          </g>

          {/* Sparkles — a gemstone's glint, scattered along the vine. The
              position sits on a wrapper <g>: the twinkle's CSS transform
              would replace a transform attribute on the path itself. */}
          <g fill="currentColor" stroke="none">
            {SPARKLES.map((s, i) => (
              <g key={i} transform={`translate(${s.x},${s.y}) scale(${s.size})`}>
                <path
                  className="animate-heritage-twinkle"
                  d="M0,-6 L1.3,-1.3 L6,0 L1.3,1.3 L0,6 L-1.3,1.3 L-6,0 L-1.3,-1.3 Z"
                  style={{ "--twinkle-delay": `${s.delay}s` } as CSSProperties}
                />
              </g>
            ))}
          </g>
          </g>
        </svg>
      </div>
    </div>
  );
}

const SPARKLES = [
  { x: 92, y: 40, size: 0.9, delay: 2.6 },
  { x: 24, y: 128, size: 0.6, delay: 4.1 },
  { x: 98, y: 345, size: 0.7, delay: 3.2 },
  { x: 20, y: 560, size: 0.8, delay: 5.4 },
  { x: 94, y: 640, size: 0.55, delay: 6.3 },
];
