import Image from "next/image";
import { cn } from "@/lib/utils";
import { CARD_THEMES, fillCardText, type ThankYouTemplate } from "@/lib/thank-you-cards-shared";

export interface CardBusiness {
  name: string;
  tagline: string | null;
  contact: string | null;
  hasLogo: boolean;
}

export interface ThankYouCardProps {
  template: ThankYouTemplate;
  business: CardBusiness;
  /** First name; the greeting is left out when empty. */
  recipientName: string;
  /** What they bought — the first with a photo is shown on the card. */
  items: { name: string; imageUrl?: string | null }[];
  className?: string;
}

/**
 * A printed thank-you card, 148 × 105 mm (A6 landscape), drawn from a
 * template (lib/thank-you-cards-shared.ts). Sized in millimetres so what's
 * on screen is what prints.
 */
export function ThankYouCard({ template, business, recipientName, items, className }: ThankYouCardProps) {
  const c = CARD_THEMES[template.theme];
  const values = { name: recipientName, items: items.map((i) => i.name), business: business.name };
  const fill = (text: string) => fillCardText(text, values);
  const withPhoto = template.layout !== "no-photo";
  const photo = items.find((i) => i.imageUrl)?.imageUrl ?? null;
  const centred = !withPhoto;

  const photoPanel = withPhoto && (
    <div className="relative h-full w-[46mm] shrink-0 overflow-hidden rounded-[1.5mm]" style={{ backgroundImage: `linear-gradient(135deg, ${c.photoFrom}, ${c.photoTo})` }}>
      {photo ? (
        <Image src={photo} alt="" fill sizes="200px" className="object-cover" />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center font-serif text-[14mm]" style={{ color: c.line }}>✦</span>
      )}
      <div className="absolute inset-0 rounded-[1.5mm]" style={{ boxShadow: `inset 0 0 0 1px ${c.line}66` }} />
    </div>
  );

  return (
    <div
      className={cn(
        "relative h-[105mm] w-[148mm] shrink-0 overflow-hidden shadow-[0_10px_40px_-12px_rgba(0,0,0,0.35)]",
        "print:shadow-none print:[-webkit-print-color-adjust:exact] print:[print-color-adjust:exact]",
        className,
      )}
      style={{ backgroundColor: c.paper, color: c.ink }}
    >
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

      <div className="absolute inset-[8mm] flex gap-[6mm]">
        {template.layout === "photo-left" && photoPanel}

        <div className={cn("flex min-w-0 flex-1 flex-col", centred && "items-center px-[6mm] text-center")}>
          {(template.showLogo || business.name) && (
            <div className={cn("flex items-center gap-[2.5mm]", centred && "flex-col gap-[1.5mm]")}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a private file behind a short-lived link */}
              {template.showLogo && business.hasLogo && <img src="/admin/files/logo/default" alt="" className="h-[7mm] w-auto max-w-[22mm] object-contain" />}
              <div className="min-w-0">
                <p className="truncate font-serif text-[4.2mm] uppercase leading-none tracking-[0.18em]">{business.name}</p>
                {business.tagline && <p className="mt-[0.8mm] truncate text-[2.1mm] uppercase tracking-[0.22em]" style={{ color: c.muted }}>{business.tagline}</p>}
              </div>
            </div>
          )}

          <p className={cn("font-serif italic leading-none", centred ? "mt-[4mm] text-[12mm]" : "mt-[5mm] text-[11mm]")} style={{ color: c.accent }}>
            {fill(template.heading)}
          </p>
          <div className="mt-[2.5mm] flex items-center gap-[2mm]">
            <span className="h-px w-[10mm]" style={{ backgroundColor: c.line }} />
            <span className="text-[2.4mm]" style={{ color: c.line }}>✦</span>
            <span className="h-px w-[10mm]" style={{ backgroundColor: c.line }} />
          </div>

          {recipientName && template.greeting && <p className="mt-[3.5mm] font-serif text-[4.2mm]">{fill(template.greeting)}</p>}
          <p className="mt-[1.8mm] whitespace-pre-line text-[2.85mm] leading-[1.55] opacity-80">{fill(template.message)}</p>

          <div className="mt-auto">
            {template.showItems && items.length > 0 && (
              <p className="truncate text-[2.2mm] uppercase tracking-[0.16em]" style={{ color: c.muted }}>
                {items.map((i) => i.name).join(" · ")}
              </p>
            )}
            {template.signOff && <p className="mt-[1.5mm] font-serif text-[3.6mm] italic">{fill(template.signOff)}</p>}
            {template.showContact && business.contact && <p className="mt-[1mm] truncate text-[2mm] opacity-55">{business.contact}</p>}
          </div>
        </div>

        {template.layout === "photo-right" && photoPanel}
      </div>
    </div>
  );
}

/** The card scaled down to fit a narrower space on screen (e.g. a preview). */
export function ScaledThankYouCard({ scale, ...props }: ThankYouCardProps & { scale: number }) {
  return (
    <div style={{ width: `calc(148mm * ${scale})`, height: `calc(105mm * ${scale})` }}>
      <div style={{ transform: `scale(${scale})`, transformOrigin: "top left" }}>
        <ThankYouCard {...props} />
      </div>
    </div>
  );
}
