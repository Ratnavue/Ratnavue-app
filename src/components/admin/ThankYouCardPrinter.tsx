"use client";

import { useState } from "react";
import Link from "next/link";
import { Printer } from "lucide-react";
import { Input, Label, Select, Textarea } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { ThankYouCard, type CardBusiness } from "@/components/admin/ThankYouCard";
import { PLACEHOLDER_HELP, type ThankYouTemplate } from "@/lib/thank-you-cards-shared";

/**
 * Prints one thank-you card. Pick a saved template, then change the name or
 * the wording for this card only — nothing here changes the template.
 * The page prints as a single A6 landscape sheet, the card alone.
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
}) {
  const [templateId, setTemplateId] = useState(defaultId);
  const base = templates.find((t) => t.id === templateId) ?? templates[0];
  const [name, setName] = useState(initialName);
  // Per-card wording; null = the template's own.
  const [message, setMessage] = useState<string | null>(null);
  const [signOff, setSignOff] = useState<string | null>(null);
  const template: ThankYouTemplate = { ...base, message: message ?? base.message, signOff: signOff ?? base.signOff };

  return (
    <div>
      {/* One A6 landscape page holding just the card. */}
      <style>{`@media print { @page { size: 148mm 105mm; margin: 0; } html, body { background: #fff !important; } }`}</style>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={backHref} className="text-sm text-charcoal/60 underline decoration-charcoal/30 underline-offset-2 hover:text-charcoal">
          ← {backLabel}
        </Link>
        <Button type="button" variant="gold" onClick={() => window.print()}>
          <Printer size={16} /> Print card
        </Button>
      </div>

      <div className="grid gap-8 print:block xl:grid-cols-[22rem_auto]">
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
                </option>
              ))}
            </Select>
            {canDesign && (
              <Link href="/admin/thank-you-cards" className="mt-1 inline-block text-xs text-gold-deep underline">
                Design templates
              </Link>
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
          <p className="text-xs text-charcoal/50">
            Prints at 148 × 105 mm (A6 landscape). In the print dialog, choose that paper size, or print on A4 and trim.
          </p>
        </div>

        <div className="overflow-x-auto print:overflow-visible">
          <div className="inline-block rounded-xl bg-charcoal/5 p-6 print:rounded-none print:bg-transparent print:p-0">
            <ThankYouCard template={template} business={business} recipientName={name.trim()} items={items} />
          </div>
        </div>
      </div>
    </div>
  );
}
