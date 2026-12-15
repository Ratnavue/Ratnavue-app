"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Download, ImagePlus, Loader2, Printer } from "lucide-react";
import { Input, Label, Select, Textarea } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { ThankYouCard, photoBoxMm, type CardBusiness } from "@/components/admin/ThankYouCard";
import {
  CARD_THEMES,
  CARD_TIME_ZONE,
  CARD_WIDTH_MM,
  PAPER_SIZES,
  PAPER_SIZE_KEYS,
  PLACEHOLDER_HELP,
  formatSeason,
  pickTemplate,
  type PaperSize,
  type ThankYouTemplate,
} from "@/lib/thank-you-cards-shared";
import { MIN_PRINT_DPI, cardPdf, cardPng, download, planExport, printCard, renderCard } from "@/lib/card-export";

const CSS_PX_PER_MM = 96 / 25.4;
const CARD_PX = CARD_WIDTH_MM * CSS_PX_PER_MM;

/**
 * Prints or exports one thank-you card. Pick a saved template, then change
 * the name or wording for this card only — nothing here changes the
 * template. PNG and PDF are made at the largest size the photo supports
 * (never under 300 dpi on the chosen paper), so a full-size print stays
 * sharp; for the sharpest result, use the original photo file.
 */
export function ThankYouCardPrinter({
  templates,
  defaultId,
  business,
  initialName,
  items,
  backHref,
  backLabel,
  canDesign,
  fileName,
  cardDate,
  cardDateLabel,
}: {
  templates: ThankYouTemplate[];
  defaultId: string;
  business: CardBusiness;
  initialName: string;
  items: { name: string; imageUrl?: string | null }[];
  backHref: string;
  backLabel: string;
  /** Admins get a link to the template designer. */
  canDesign: boolean;
  /** Download name, without extension. */
  fileName: string;
  /** ISO date that picks a seasonal template (the order's date, or today). */
  cardDate: string;
  /** What that date is, e.g. "order placed" or "today". */
  cardDateLabel: string;
}) {
  const picked = pickTemplate(templates, defaultId, new Date(cardDate));
  const [templateId, setTemplateId] = useState(picked.template.id);
  const base = templates.find((t) => t.id === templateId) ?? templates[0];
  const [name, setName] = useState(initialName);
  // Per-card wording; null = the template's own.
  const [message, setMessage] = useState<string | null>(null);
  const [signOff, setSignOff] = useState<string | null>(null);
  const [paper, setPaper] = useState<PaperSize>("a6");
  const template: ThankYouTemplate = { ...base, message: message ?? base.message, signOff: signOff ?? base.signOff };

  // The original photo file, if one is chosen — used only in this browser.
  const [ownPhoto, setOwnPhoto] = useState<{ url: string; name: string } | null>(null);
  useEffect(() => () => { if (ownPhoto) URL.revokeObjectURL(ownPhoto.url); }, [ownPhoto]);
  const photoUrl = ownPhoto?.url ?? items.find((i) => i.imageUrl)?.imageUrl ?? null;

  // The photo's own pixel size, which decides how big the export can be.
  const [photoSize, setPhotoSize] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    if (!photoUrl) return;
    let live = true;
    const img = new Image();
    img.onload = () => live && setPhotoSize({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => live && setPhotoSize(null);
    img.src = photoUrl;
    return () => { live = false; };
  }, [photoUrl]);
  const knownPhotoSize = photoUrl ? photoSize : null;

  const box = photoBoxMm(template.layout);
  const plan = planExport(paper, box ? knownPhotoSize : null, box);
  const soft = box && plan.photoDpi !== null && plan.photoDpi < MIN_PRINT_DPI;

  // On-screen preview fills the space it has.
  const previewBox = useRef<HTMLDivElement>(null);
  const [previewScale, setPreviewScale] = useState(1);
  useEffect(() => {
    const el = previewBox.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setPreviewScale(Math.max(0.4, Math.min(2.2, (entry.contentRect.width - 48) / CARD_PX))));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const exportCard = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<"png" | "pdf" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save(kind: "png" | "pdf") {
    if (!exportCard.current) return;
    setError(null);
    setBusy(kind);
    try {
      const canvas = await renderCard(exportCard.current, plan, CARD_THEMES[template.theme].paper);
      const blob = kind === "png" ? await cardPng(canvas, plan.dpi) : await cardPdf(canvas, paper);
      download(blob, `${fileName}-${paper}.${kind}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The card couldn't be exported.");
    } finally {
      setBusy(null);
    }
  }

  async function print() {
    if (!exportCard.current) return;
    setError(null);
    try {
      await printCard(exportCard.current, paper);
    } catch {
      setError("The print dialog couldn't be opened.");
    }
  }

  const cardProps = { template, business, recipientName: name.trim(), items, photoUrl };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={backHref} className="text-sm text-charcoal/60 underline decoration-charcoal/30 underline-offset-2 hover:text-charcoal">
          ← {backLabel}
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={busy !== null} onClick={() => save("png")}>
            {busy === "png" ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} PNG
          </Button>
          <Button type="button" variant="outline" disabled={busy !== null} onClick={() => save("pdf")}>
            {busy === "pdf" ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} PDF
          </Button>
          <Button type="button" variant="gold" onClick={print}>
            <Printer size={16} /> Print
          </Button>
        </div>
      </div>

      <div className="grid gap-8 print:block xl:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="space-y-4 print:hidden">
          <div>
            <Label htmlFor="card-template">Template</Label>
            <Select
              id="card-template"
              value={templateId}
              onChange={(e) => {
                setTemplateId(e.target.value);
                setMessage(null);
                setSignOff(null);
              }}
            >
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.id === defaultId ? " (default)" : ""}
                  {t.season ? ` · ${formatSeason(t.season)}` : ""}
                </option>
              ))}
            </Select>
            <p className="mt-1 text-xs text-charcoal/55">
              {picked.seasonal
                ? `Picked for the season: ${picked.template.name}, as the ${cardDateLabel} date is ${new Date(cardDate).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: CARD_TIME_ZONE })}.`
                : `No seasonal template covers the ${cardDateLabel} date, so the default is used.`}
            </p>
            {canDesign && (
              <Link href="/admin/thank-you-cards" className="mt-1 inline-block text-xs text-gold-deep underline">
                Design templates
              </Link>
            )}
          </div>

          <div>
            <Label htmlFor="card-paper">Paper size</Label>
            <Select id="card-paper" value={paper} onChange={(e) => setPaper(e.target.value as PaperSize)}>
              {PAPER_SIZE_KEYS.map((k) => <option key={k} value={k}>{PAPER_SIZES[k].label}</option>)}
            </Select>
          </div>

          {box && (
            <div>
              <Label>Photo</Label>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border-subtle px-3 py-2 text-sm text-charcoal/75 hover:border-gold">
                <ImagePlus size={16} className="text-gold-deep" />
                <span className="min-w-0 truncate">{ownPhoto ? ownPhoto.name : "Use the original photo file (sharpest)"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/tiff,image/heic"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) setOwnPhoto({ url: URL.createObjectURL(file), name: file.name });
                    e.target.value = "";
                  }}
                />
              </label>
              {ownPhoto && (
                <button type="button" onClick={() => setOwnPhoto(null)} className="mt-1 text-xs text-charcoal/60 underline">
                  Use the listing photo instead
                </button>
              )}
              <p className="mt-1 text-xs text-charcoal/50">
                Listing photos uploaded now are kept at up to 4000 px (older ones at 1600 px). A file chosen here stays
                on this computer and is used at its full size.
              </p>
            </div>
          )}

          <div className="rounded-lg border border-border-subtle bg-surface p-3 text-xs text-charcoal/70">
            <p>
              <span className="font-medium text-charcoal">Export size:</span> {plan.widthPx.toLocaleString()} × {plan.heightPx.toLocaleString()} px ·{" "}
              {plan.dpi.toLocaleString()} dpi on {paper.toUpperCase()}
            </p>
            {box && knownPhotoSize && (
              <p className="mt-1">
                Photo {knownPhotoSize.width.toLocaleString()} × {knownPhotoSize.height.toLocaleString()} px
                {plan.photoDpi !== null && <> — sharp up to {plan.photoDpi.toLocaleString()} dpi at this size</>}
                {plan.capped && " (export capped at the browser's limit)"}
              </p>
            )}
            {soft && (
              <p className="mt-1 font-medium text-amber-700">
                This photo is under {MIN_PRINT_DPI} dpi at {paper.toUpperCase()}, so it may print soft. Use the original photo
                file, or a smaller paper size.
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="card-name">Customer&apos;s name</Label>
            <Input id="card-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Leave empty to skip the greeting" />
          </div>
          <div>
            <Label htmlFor="card-message">Message</Label>
            <Textarea id="card-message" value={template.message} onChange={(e) => setMessage(e.target.value)} maxLength={500} className="min-h-32" />
            <p className="mt-1 text-xs text-charcoal/50">For this card only. {PLACEHOLDER_HELP}.</p>
          </div>
          <div>
            <Label htmlFor="card-signoff">Sign-off</Label>
            <Input id="card-signoff" value={template.signOff} onChange={(e) => setSignOff(e.target.value)} maxLength={80} />
          </div>
          {(message !== null || signOff !== null) && (
            <button type="button" onClick={() => { setMessage(null); setSignOff(null); }} className="text-xs text-charcoal/60 underline">
              Reset to the template&apos;s wording
            </button>
          )}
          {error && <p className="text-sm text-red-700">{error}</p>}
        </div>

        {/* Screen: the card as large as the space allows. */}
        <div ref={previewBox} className="min-w-0 print:hidden">
          <div className="inline-block rounded-xl bg-charcoal/5 p-6">
            <div style={{ width: CARD_PX * previewScale, height: (CARD_PX * previewScale * 105) / 148 }}>
              <div style={{ transform: `scale(${previewScale})`, transformOrigin: "top left" }}>
                <ThankYouCard {...cardProps} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Export and print: an unscaled copy kept off screen (html-to-image can't draw a hidden one). */}
      <div aria-hidden className="pointer-events-none fixed left-[-20000px] top-0 print:hidden">
        <ThankYouCard {...cardProps} ref={exportCard} className="shadow-none" />
      </div>
    </div>
  );
}
