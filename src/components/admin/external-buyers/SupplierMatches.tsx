"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Copy, Mail, MessageCircle, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/providers/ToastProvider";
import type { MatchReason } from "@/lib/supplier-match";

export interface MatchRow {
  supplierId: string;
  name: string;
  strength: 1 | 2 | 3;
  /** Dates as ISO strings, to cross to the browser. */
  reasons: (Exclude<MatchReason, { kind: "lots" }> | { kind: "lots"; count: number; last: string })[];
  /** Admins only: the supplier pages and contact details are theirs. */
  contact: { whatsapp: string | null; email: string | null } | null;
  message: string;
}

export interface MatchTab {
  itemId: string;
  label: string;
  subject: string;
  rows: MatchRow[];
}

const STRENGTH_STYLE = { 3: "bg-emerald-50 text-emerald-800 border-emerald-200", 2: "bg-gold/10 text-gold-deep border-gold/30", 1: "bg-charcoal/5 text-charcoal/70 border-border-subtle" } as const;

/**
 * "Who could fill this?" for a buyer's request: the suppliers ranked for each
 * item, the reasons, and a ready enquiry to send them by WhatsApp or email
 * or to copy.
 */
export function SupplierMatches({ tabs, linkSuppliers }: { tabs: MatchTab[]; linkSuppliers: boolean }) {
  const t = useTranslations("externalBuyers.match");
  const locale = useLocale();
  const toast = useToast();
  const [current, setCurrent] = useState(0);
  const tab = tabs[Math.min(current, tabs.length - 1)];
  if (!tab) return null;
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale, { month: "short", year: "numeric" });

  function reason(r: MatchRow["reasons"][number]) {
    switch (r.kind) {
      case "tag":
        return t("tag", { tag: r.tag });
      case "trade":
        return r.tag;
      case "lots":
        return t("lots", { count: r.count, date: date(r.last) });
      case "offers":
        return [t("offers", { count: r.count }), r.accepted > 0 && t("accepted", { count: r.accepted }), r.liked > 0 && t("liked", { count: r.liked })].filter(Boolean).join(" · ");
      case "offeredHere":
        return t("offeredHere");
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast(t("copied"));
    } catch {
      toast(t("copyFailed"), "error");
    }
  }

  return (
    <section className="mt-8 rounded-xl border border-border-subtle bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-serif text-xl text-charcoal">
            <Sparkles size={18} aria-hidden className="text-gold-deep" /> {t("title")}
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-charcoal/65">{t("intro")}</p>
        </div>
      </div>

      {tabs.length > 1 && (
        <div role="tablist" aria-label={t("items")} className="mt-4 flex flex-wrap gap-1.5">
          {tabs.map((x, i) => (
            <button
              key={x.itemId}
              type="button"
              role="tab"
              aria-selected={x === tab}
              onClick={() => setCurrent(i)}
              className={cn("rounded-full border px-3 py-1 text-xs transition-colors", x === tab ? "border-charcoal bg-night text-cream" : "border-border-subtle text-charcoal/75 hover:border-gold")}
            >
              {x.label} <span className="opacity-60">· {x.rows.length}</span>
            </button>
          ))}
        </div>
      )}

      {tab.rows.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-border-subtle p-5 text-center text-sm text-charcoal/65">
          {t("none")}{" "}
          {linkSuppliers && <Link href="/admin/suppliers" className="text-gold-deep underline">{t("tagSuppliers")}</Link>}
        </p>
      ) : (
        <ol className="mt-4 divide-y divide-border-subtle/70">
          {tab.rows.map((row, i) => (
            <li key={row.supplierId} className="flex flex-wrap items-start gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
              <span aria-hidden className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-charcoal/5 text-xs font-medium tabular-nums text-charcoal/60">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  {linkSuppliers ? (
                    <Link href={`/admin/suppliers/${row.supplierId}`} className="font-medium text-charcoal hover:text-gold-deep">{row.name}</Link>
                  ) : (
                    <span className="font-medium text-charcoal">{row.name}</span>
                  )}
                  <span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-medium", STRENGTH_STYLE[row.strength])}>{t(`strength${row.strength}`)}</span>
                </div>
                <ul className="mt-1.5 flex flex-wrap gap-1.5">
                  {row.reasons.map((r, j) => (
                    <li key={j} className={cn("rounded-md px-2 py-0.5 text-xs", r.kind === "offeredHere" ? "bg-amber-50 text-amber-900" : "bg-ivory-soft text-charcoal/75")}>{reason(r)}</li>
                  ))}
                </ul>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                {row.contact?.whatsapp && (
                  <a
                    href={`https://wa.me/${row.contact.whatsapp}?text=${encodeURIComponent(row.message)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100"
                  >
                    <MessageCircle size={13} aria-hidden /> {t("whatsapp")}
                  </a>
                )}
                {row.contact?.email && (
                  <a
                    href={`mailto:${row.contact.email}?${new URLSearchParams({ subject: tab.subject, body: row.message }).toString().replaceAll("+", "%20")}`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-white px-2.5 py-1.5 text-xs text-charcoal/75 transition-colors hover:border-gold hover:text-charcoal"
                  >
                    <Mail size={13} aria-hidden /> {t("email")}
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => copy(row.message)}
                  title={t("copy")}
                  className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-white px-2.5 py-1.5 text-xs text-charcoal/75 transition-colors hover:border-gold hover:text-charcoal"
                >
                  <Copy size={13} aria-hidden /> {t("copy")}
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
