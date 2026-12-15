import type { Ref } from "react";
import { cn } from "@/lib/utils";
import { CARD_THEMES, fillCardText, type CardDecoration, type CardLayout, type ThankYouTemplate } from "@/lib/thank-you-cards-shared";

export interface CardBusiness {
  name: string;
  tagline: string | null;
  contact: string | null;
  hasLogo: boolean;
}

/** Served from this site (not a storage redirect) so the PNG/PDF export can read it. */
export const CARD_LOGO_URL = "/admin/thank-you-cards/logo";

export interface ThankYouCardProps {
  template: ThankYouTemplate;
  business: CardBusiness;
  /** First name; the greeting is left out when empty. */
  recipientName: string;
  /** What they bought — the first with a photo is shown on the card. */
  items: { name: string; imageUrl?: string | null }[];
  /** A photo used instead of the item's (e.g. the original, full-size file). */
  photoUrl?: string | null;
  className?: string;
  ref?: Ref<HTMLDivElement>;
}

/** The photo's box on the card, in mm — what the export sizes itself by. */
export function photoBoxMm(layout: CardLayout): { width: number; height: number } | null {
  if (layout === "no-photo") return null;
  if (layout === "full-photo") return { width: 92, height: 105 };
  return { width: 46, height: 89 };
}

/**
 * A thank-you card, drawn at 148 × 105 mm (A6 landscape) from a template
 * (lib/thank-you-cards-shared.ts). Sized in millimetres so what's on screen
 * is what prints; larger paper scales it up. The photo is the original
 * file, never a downscaled copy, so it stays sharp in print and export.
 */
export function ThankYouCard({ template, business, recipientName, items, photoUrl, className, ref }: ThankYouCardProps) {
  const c = CARD_THEMES[template.theme];
  const values = { name: recipientName, items: items.map((i) => i.name), business: business.name };
  const fill = (text: string) => fillCardText(text, values);
  const layout = template.layout;
  const photo = photoUrl ?? items.find((i) => i.imageUrl)?.imageUrl ?? null;
  const full = layout === "full-photo";
  const centred = layout === "no-photo";

  const photoImg = photo ? (
    // eslint-disable-next-line @next/next/no-img-element -- the original file at full resolution, for print
    <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover" />
  ) : (
    <span className="absolute inset-0 flex items-center justify-center font-serif text-[14mm]" style={{ color: c.line }}>✦</span>
  );

  const sidePhoto = (layout === "photo-left" || layout === "photo-right") && (
    <div className="relative h-full w-[46mm] shrink-0 overflow-hidden rounded-[1.5mm]" style={{ backgroundImage: `linear-gradient(135deg, ${c.photoFrom}, ${c.photoTo})` }}>
      {photoImg}
      <div className="absolute inset-0 rounded-[1.5mm]" style={{ boxShadow: `inset 0 0 0 1px ${c.line}66` }} />
    </div>
  );

  const note = (
    <div className={cn("flex min-w-0 flex-1 flex-col", centred && "items-center px-[6mm] text-center")}>
      <div className={cn("flex items-center gap-[2.5mm]", centred && "flex-col gap-[1.5mm]")}>
        {/* eslint-disable-next-line @next/next/no-img-element -- served from this site so the export can read it */}
        {template.showLogo && business.hasLogo && <img src={CARD_LOGO_URL} alt="" className="h-[7mm] w-auto max-w-[22mm] object-contain" />}
        <div className="min-w-0">
          <p className="truncate font-serif text-[4.2mm] uppercase leading-none tracking-[0.18em]">{business.name}</p>
          {business.tagline && <p className="mt-[0.8mm] truncate text-[2.1mm] uppercase tracking-[0.22em]" style={{ color: c.muted }}>{business.tagline}</p>}
        </div>
      </div>

      <p className={cn("font-serif italic leading-none", centred ? "mt-[4mm] text-[12mm]" : "mt-[5mm] text-[11mm]")} style={{ color: c.accent }}>
        {fill(template.heading)}
      </p>
      <div className="mt-[2.5mm] flex items-center gap-[2mm]">
        <span className="h-px w-[10mm]" style={{ backgroundColor: c.line }} />
        <span className="text-[2.4mm]" style={{ color: c.line }}>✦</span>
        <span className="h-px w-[10mm]" style={{ backgroundColor: c.line }} />
      </div>

      {recipientName && template.greeting && <p className="mt-[3.5mm] font-serif text-[4.2mm]">{fill(template.greeting)}</p>}
      <p className={cn("mt-[1.8mm] whitespace-pre-line leading-[1.55] opacity-80", full ? "text-[2.6mm]" : "text-[2.85mm]")}>{fill(template.message)}</p>

      <div className="mt-auto pt-[2mm]">
        {template.showItems && items.length > 0 && (
          <p className="truncate text-[2.2mm] uppercase tracking-[0.16em]" style={{ color: c.muted }}>
            {items.map((i) => i.name).join(" · ")}
          </p>
        )}
        {template.signOff && <p className="mt-[1.5mm] font-serif text-[3.6mm] italic">{fill(template.signOff)}</p>}
        {template.showContact && business.contact && <p className="mt-[1mm] truncate text-[2mm] opacity-55">{business.contact}</p>}
      </div>
    </div>
  );

  return (
    <div
      ref={ref}
      className={cn(
        "relative h-[105mm] w-[148mm] shrink-0 overflow-hidden shadow-[0_10px_40px_-12px_rgba(0,0,0,0.35)]",
        "print:shadow-none print:[-webkit-print-color-adjust:exact] print:[print-color-adjust:exact]",
        className,
      )}
      style={{ backgroundColor: c.paper, color: c.ink }}
    >
      {full && (
        // The photo runs edge to edge on the left and fades into the paper
        // under the note, so the piece itself stays fully in view.
        // A mask (not an overlay) does the fade, so there's no seam at the edge.
        <div
          className="absolute inset-y-0 left-0 w-[92mm]"
          style={{
            backgroundImage: `linear-gradient(135deg, ${c.photoFrom}, ${c.photoTo})`,
            maskImage: "linear-gradient(90deg, #000 58%, rgba(0,0,0,0.2) 82%, transparent 97%)",
            WebkitMaskImage: "linear-gradient(90deg, #000 58%, rgba(0,0,0,0.2) 82%, transparent 97%)",
          }}
        >
          {photoImg}
        </div>
      )}

      {template.border !== "none" && <div className="pointer-events-none absolute inset-[4mm] border" style={{ borderColor: `${c.line}b3` }} />}
      {template.border === "double" && (
        <>
          <div className="pointer-events-none absolute inset-[5.2mm] border" style={{ borderColor: `${c.line}59` }} />
          {(["left-[3mm] top-[3mm]", "right-[3mm] top-[3mm]", "bottom-[3mm] left-[3mm]", "bottom-[3mm] right-[3mm]"] as const).map((pos) => (
            <span key={pos} className={cn("absolute flex h-[2.6mm] w-[2.6mm] rotate-45 items-center justify-center", pos)} style={{ backgroundColor: c.paper }}>
              <span className="h-[1.4mm] w-[1.4mm]" style={{ backgroundColor: c.line }} />
            </span>
          ))}
        </>
      )}

      {template.decoration !== "none" && <CardOrnaments kind={template.decoration} colors={[c.accent, c.line]} skipLeftOf={full ? 92 : 0} />}

      <div className={cn("absolute inset-[8mm] flex gap-[6mm]", full && "left-[78mm]")}>
        {layout === "photo-left" && sidePhoto}
        {note}
        {layout === "photo-right" && sidePhoto}
      </div>
    </div>
  );
}

// Where ornaments sit: centre (mm), size (mm), turn (deg). Clustered in the
// corners and along the top edge, in the margin round the note, so they
// never cover the words. Drawn as inline SVG so the PNG/PDF export keeps
// them sharp at any size.
const ORNAMENT_SPOTS: { x: number; y: number; s: number; r: number }[] = [
  { x: 137.5, y: 6.5, s: 5.2, r: -8 },
  { x: 128, y: 3.4, s: 3, r: 14 },
  { x: 143.5, y: 15, s: 3, r: 20 },
  { x: 119, y: 4, s: 2.2, r: 0 },
  { x: 109, y: 3.2, s: 2.8, r: -12 },
  { x: 138, y: 98.5, s: 4.4, r: 10 },
  { x: 128.5, y: 102, s: 2.6, r: -15 },
  { x: 144, y: 89, s: 2.4, r: 0 },
  { x: 10.5, y: 98.5, s: 4, r: -10 },
  { x: 20, y: 102, s: 2.4, r: 8 },
  { x: 4.2, y: 89, s: 2.6, r: 0 },
  { x: 10.5, y: 6.5, s: 3.4, r: 15 },
  { x: 20, y: 3.4, s: 2.2, r: 0 },
];

function OrnamentShape({ kind }: { kind: Exclude<CardDecoration, "none"> }) {
  switch (kind) {
    case "snowflakes":
      return (
        <g stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none">
          {[0, 60, 120].map((a) => (
            <g key={a} transform={`rotate(${a} 12 12)`}>
              <path d="M12 1v22M12 5l-3-3M12 5l3-3M12 19l-3 3M12 19l3 3" />
            </g>
          ))}
        </g>
      );
    case "stars":
      return <path fill="currentColor" d="M12 0l2.3 9.7L24 12l-9.7 2.3L12 24l-2.3-9.7L0 12l9.7-2.3z" />;
    case "hearts":
      return <path fill="currentColor" d="M12 21.5s-8-5-10.3-9.6C-.1 8.2 2.1 3.5 6.4 3.5c2.4 0 4 1.3 5.6 3.4 1.6-2.1 3.2-3.4 5.6-3.4 4.3 0 6.5 4.7 4.7 8.4C20 16.5 12 21.5 12 21.5z" />;
    case "blossoms":
      return (
        <g fill="currentColor">
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse key={a} cx="12" cy="6.2" rx="4" ry="5.6" transform={`rotate(${a} 12 12)`} opacity="0.85" />
          ))}
          <circle cx="12" cy="12" r="2.6" fill="#fff" opacity="0.75" />
        </g>
      );
    case "lanterns":
      return (
        <g fill="currentColor">
          <rect x="9" y="1" width="6" height="2.4" rx="0.8" />
          <path d="M5 8.5C5 4.5 8 3.4 12 3.4s7 1.1 7 5.1v7c0 4-3 5.1-7 5.1s-7-1.1-7-5.1z" />
          <path d="M12 3.4v17.2M8.5 4.2c-1.5 3-1.5 13.6 0 15.6M15.5 4.2c1.5 3 1.5 13.6 0 15.6" stroke="#fff" strokeOpacity="0.35" strokeWidth="0.7" fill="none" />
          <path d="M12 20.6v3.4M10.6 21v2.6M13.4 21v2.6" stroke="currentColor" strokeWidth="0.8" />
        </g>
      );
    case "lamps":
      return (
        <g fill="currentColor">
          <path d="M12 1.2c2.2 2.8 3 4.8 3 6.4a3 3 0 0 1-6 0c0-1.6.8-3.6 3-6.4z" opacity="0.9" />
          <path d="M1.5 13h21c-.8 5.3-5 8.6-10.5 8.6S2.3 18.3 1.5 13z" />
          <path d="M8 21.4h8l-1 2.1H9z" />
        </g>
      );
  }
}

function CardOrnaments({ kind, colors, skipLeftOf }: { kind: Exclude<CardDecoration, "none">; colors: [string, string]; skipLeftOf: number }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {ORNAMENT_SPOTS.filter((o) => o.x > skipLeftOf).map((o, i) => {
        const hangs = kind === "lanterns" && o.y < 20;
        const s = o.s * (hangs ? 1.7 : 1.5);
        return (
          <div key={i}>
            {/* Lanterns hang on a thread from the card's top edge. */}
            {hangs && <span className="absolute w-px" style={{ left: `${o.x}mm`, top: 0, height: `${o.y - s / 2 + 0.2}mm`, backgroundColor: colors[1] }} />}
            <svg
              viewBox="0 0 24 24"
              className="absolute"
              style={{
                left: `${o.x - s / 2}mm`,
                top: `${o.y - s / 2}mm`,
                width: `${s}mm`,
                height: `${s}mm`,
                color: colors[i % 2],
                opacity: 0.85,
                transform: hangs ? undefined : `rotate(${o.r}deg)`,
              }}
            >
              <OrnamentShape kind={kind} />
            </svg>
          </div>
        );
      })}
    </div>
  );
}

/** The card scaled to fit a space on screen (a preview). */
export function ScaledThankYouCard({ scale, ...props }: ThankYouCardProps & { scale: number }) {
  return (
    <div style={{ width: `calc(148mm * ${scale})`, height: `calc(105mm * ${scale})` }}>
      <div style={{ transform: `scale(${scale})`, transformOrigin: "top left" }}>
        <ThankYouCard {...props} />
      </div>
    </div>
  );
}
