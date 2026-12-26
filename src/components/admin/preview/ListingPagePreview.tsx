"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import { Eye, Gem, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge, STOCK_STYLES } from "@/components/ui/Badge";
import { LISTING_STATUSES } from "@/lib/item-number";
import { lotPriceBefore, lotRegularPrice } from "@/lib/gem-lot";
import { ringSizeLabel } from "@/lib/ring-sizes";
import { cn, formatPrice } from "@/lib/utils";
import type { FormValues } from "./useFormValues";
import { RichText } from "@/components/ui/RichText";

// A small copy of a gem's or a piece's store page, filled from its form as it's
// typed, beside the form on a wide screen and behind a button on a narrow one.
// It follows the real pages (app/gems/[slug], app/jewelry/[slug]); promotions,
// reviews and the buy box aren't shown.

export interface PreviewMedia {
  url: string;
  type: string;
}

const num = (v: string) => (v.trim() === "" || !Number.isFinite(Number(v)) ? null : Number(v));

/** The photos: those already saved on an edit page, else those just picked for
 * a new listing (the picker's hidden mediaKeys field). */
export function previewMedia(values: FormValues, saved: readonly PreviewMedia[] = []): PreviewMedia[] {
  if (saved.length) return [...saved];
  try {
    // The type rides along for this preview; the server reads only the key.
    const keys = JSON.parse(values.get("mediaKeys") || "[]") as { key: string; type?: string }[];
    return keys.map(({ key, type }) => ({ url: `/media/${key}`, type: type ?? "IMAGE" }));
  } catch {
    return [];
  }
}

/** What the page shows as the price, as the store works it out. */
export function previewPrice(values: FormValues, market: "intl" | "lk", isLot = false): { price: number | null; before: number | null } {
  const lk = market === "lk";
  const caratWeight = num(values.get("caratWeight")) ?? 0;
  const perCarat = isLot && values.get("lotPricing") !== "LOT" ? num(values.get("pricePerCarat")) : null;
  if (perCarat) {
    const regular = lotRegularPrice({ isLot: true, pricePerCarat: perCarat, caratWeight });
    const special = num(values.get("lotSpecialPrice"));
    const price = special ?? regular;
    return { price, before: lotPriceBefore({ isLot: true, pricePerCarat: perCarat, caratWeight }, price) };
  }
  if (lk) return { price: num(values.get("lkrRetailPrice")), before: null };
  const retail = num(values.get("retailPrice"));
  return { price: retail ?? (values.get("showPrice") === "true" ? num(values.get("price")) : null), before: null };
}

export function PreviewPanel({ children, note, after }: { children: ReactNode; note?: string; after?: ReactNode }) {
  const t = useTranslations("admin.catalog.preview");
  const [open, setOpen] = useState(false);
  return (
    <aside className="min-w-0 xl:order-last xl:sticky xl:top-24 xl:self-start">
      <button type="button" onClick={() => setOpen(!open)} className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface px-4 py-2 text-sm text-charcoal hover:border-charcoal/40 xl:hidden">
        <Eye size={15} aria-hidden /> {open ? t("hide") : t("show")}
      </button>
      <div className={cn("mt-3 xl:mt-0 xl:block", !open && "hidden")}>
        <p className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-charcoal/65">
          <Eye size={13} aria-hidden /> {t("title")}
        </p>
        <div className="max-h-[calc(100vh-9rem)] overflow-y-auto overscroll-contain rounded-xl border border-border-subtle bg-ivory p-5 shadow-sm">{children}</div>
        <p className="mt-2 text-xs text-charcoal/60">{note ?? t("note")}</p>
        {after}
      </div>
    </aside>
  );
}

export function PreviewPhoto({ media, name }: { media: readonly PreviewMedia[]; name: string }) {
  const t = useTranslations("admin.catalog.preview");
  const [index, setIndex] = useState(0);
  const shown = media[Math.min(index, media.length - 1)];
  return (
    <div>
      <div className="relative aspect-square overflow-hidden rounded-lg border border-border-subtle bg-ivory-soft">
        {shown ? (
          shown.type === "VIDEO" ? (
            <video src={shown.url} muted playsInline className="h-full w-full object-cover" />
          ) : (
            <Image src={shown.url} alt={name} fill sizes="400px" className="object-cover" unoptimized />
          )
        ) : (
          // As the real page shows it.
          <div className="flex h-full flex-col items-center justify-center gap-2 text-charcoal/25">
            <Gem size={48} strokeWidth={1} aria-hidden />
            <span className="text-xs text-charcoal/55">{t("noPhotos")}</span>
          </div>
        )}
      </div>
      {media.length > 1 && (
        <div className="mt-2 flex gap-1.5 overflow-x-auto">
          {media.map((m, i) => (
            <button key={m.url} type="button" onClick={() => setIndex(i)} className={cn("relative size-11 shrink-0 overflow-hidden rounded border", i === index ? "border-gold" : "border-border-subtle")} aria-label={t("photo", { number: i + 1 })}>
              {m.type === "VIDEO" ? <span className="flex h-full items-center justify-center bg-charcoal/10 text-[10px] text-charcoal/70">{t("video")}</span> : <Image src={m.url} alt="" fill sizes="44px" className="object-cover" unoptimized />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function PreviewHeader({ eyebrow, badges, name, stock }: { eyebrow: string; badges?: ReactNode; name: string; stock: string }) {
  const t = useTranslations("admin.catalog.preview");
  const ts = useTranslations("catalog.stock");
  return (
    <>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <p className="text-[11px] uppercase tracking-widest text-gold-deep">{eyebrow}</p>
        {badges}
        <Badge className={STOCK_STYLES[stock] ?? ""}>{ts.has(stock) ? ts(stock as "SOLD") : stock}</Badge>
      </div>
      <h2 className={cn("mt-1.5 font-serif text-2xl [overflow-wrap:anywhere]", name ? "text-charcoal" : "text-charcoal/40")}>{name || t("namePlaceholder")}</h2>
    </>
  );
}

export function PreviewPrice({ price, before, currency }: { price: number | null; before: number | null; currency: "USD" | "LKR" }) {
  const t = useTranslations("admin.catalog.preview");
  return (
    <p className="mt-2 flex flex-wrap items-baseline gap-2">
      {price !== null ? <span className="font-serif text-xl text-charcoal">{formatPrice(price, currency)}</span> : <span className="text-sm text-charcoal/70">{t("onRequest")}</span>}
      {before !== null && <span className="text-sm text-charcoal/55 line-through">{formatPrice(before, currency)}</span>}
    </p>
  );
}

export function PreviewBody({ description, stock, onlyOne, specs, status, children }: { description: string; stock: string; onlyOne: string; specs: [string, string | null | undefined][]; status: string; children?: ReactNode }) {
  const t = useTranslations("admin.catalog");
  const known = (LISTING_STATUSES as readonly string[]).includes(status);
  return (
    <>
      <RichText text={description} className="mt-3 text-sm leading-relaxed text-charcoal/70" />
      {stock === "AVAILABLE" && (
        <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-gold-deep">
          <Sparkles size={12} aria-hidden /> {onlyOne}
        </p>
      )}
      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-border-subtle py-4">
        {specs.filter((s): s is [string, string] => !!s[1]).map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-[10px] uppercase tracking-wide text-charcoal/65">{label}</dt>
            <dd className="mt-0.5 text-sm text-charcoal [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
      {children}
      {status && status !== "LIVE" && (
        <p className="mt-4 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {known ? t("preview.notLiveStatus", { status: t(`listing.${status}.label` as "listing.DRAFT.label") }) : t("preview.notLive")}
        </p>
      )}
    </>
  );
}

/** A ring's size as its page shows it, with the inside diameter when it's a US size. */
export const previewRingSize = (size: string) => (size.trim() ? ringSizeLabel(size.trim()) : null);
