"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, ExternalLink, Eye, Pencil, QrCode, Star, X } from "lucide-react";
import { catalogPeekAction, type CatalogPeek } from "@/actions/catalog-peek";
import type { CatalogKind } from "@/actions/catalog-admin";
import { ListingStatusMenu } from "@/components/admin/ListingStatusMenu";
import { StockBadge, Badge } from "@/components/ui/Badge";
import { withMarket } from "@/lib/market-shared";
import { formatPrice, cn } from "@/lib/utils";

const PEEK_EVENT = "admin-catalog-peek";

/** Opens the quick-view panel on this item (the list's CatalogPeekDrawer listens). */
export function openCatalogPeek(id: string): void {
  window.dispatchEvent(new CustomEvent<string>(PEEK_EVENT, { detail: id }));
}

/** The eye button on a list row. */
export function CatalogPeekButton({ id, name }: { id: string; name: string }) {
  const t = useTranslations("admin.peek");
  return (
    <button
      type="button"
      onClick={() => openCatalogPeek(id)}
      title={t("open")}
      aria-label={t("openNamed", { name })}
      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-charcoal/45 transition-colors hover:bg-gold/15 hover:text-charcoal"
    >
      <Eye className="h-4 w-4" aria-hidden />
    </button>
  );
}

type Loaded = { id: string; peek: CatalogPeek | null; failed?: boolean };

/**
 * The quick-view panel for the gems and jewelry lists: photos, the details
 * that matter, prices, and the listing status (changeable right here),
 * without leaving the list. ← and → step through the rows on the page; Esc
 * closes. `ids` are the page's rows, in order.
 */
export function CatalogPeekDrawer({ kind, ids }: { kind: CatalogKind; ids: string[] }) {
  const t = useTranslations("admin.peek");
  const [openId, setOpenId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [reload, setReload] = useState(0);
  const [photo, setPhoto] = useState(0);
  const panel = useRef<HTMLDivElement>(null);

  const close = useCallback(() => setOpenId(null), []);
  const index = openId ? ids.indexOf(openId) : -1;
  const step = useCallback(
    (by: number) => {
      if (index < 0) return;
      const next = ids[index + by];
      if (next) {
        setOpenId(next);
        setPhoto(0);
      }
    },
    [ids, index],
  );

  useEffect(() => {
    function onPeek(e: Event) {
      setOpenId((e as CustomEvent<string>).detail);
      setPhoto(0);
    }
    window.addEventListener(PEEK_EVENT, onPeek);
    return () => window.removeEventListener(PEEK_EVENT, onPeek);
  }, []);

  useEffect(() => {
    if (!openId) return;
    let live = true;
    catalogPeekAction(kind, openId)
      .then((peek) => live && setLoaded({ id: openId, peek }))
      .catch(() => live && setLoaded({ id: openId, peek: null, failed: true }));
    return () => {
      live = false;
    };
  }, [kind, openId, reload]);

  useEffect(() => {
    if (!openId) return;
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null;
      const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
      if (e.key === "Escape") {
        // A menu open inside the panel closes first (it stops the event).
        e.preventDefault();
        close();
      } else if (!typing && e.key === "ArrowRight") step(1);
      else if (!typing && e.key === "ArrowLeft") step(-1);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [openId, close, step]);

  useEffect(() => {
    if (openId) panel.current?.focus();
  }, [openId]);

  if (!openId) return null;
  const current = loaded?.id === openId ? loaded : null;
  const peek = current?.peek ?? null;

  return createPortal(
    <div className="fixed inset-0 z-50 print:hidden">
      <div className="animate-fade-in absolute inset-0 bg-charcoal/30" onClick={close} aria-hidden />
      <aside
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={peek ? peek.name : t("title")}
        className="admin-drawer absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-surface shadow-2xl outline-none"
      >
        <header className="flex items-center gap-2 border-b border-border-subtle px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="font-mono text-xs text-charcoal/55">{peek?.itemNumber ?? " "}</p>
            <h2 className="truncate font-serif text-lg text-charcoal">{peek?.name ?? t("title")}</h2>
          </div>
          {ids.length > 1 && index >= 0 && (
            <div className="flex items-center gap-1 text-xs text-charcoal/55">
              <button type="button" onClick={() => step(-1)} disabled={index === 0} aria-label={t("prev")} title={`${t("prev")} (←)`} className="rounded-full p-1.5 hover:bg-charcoal/5 disabled:opacity-30">
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </button>
              <span className="tabular-nums">{t("position", { n: index + 1, total: ids.length })}</span>
              <button type="button" onClick={() => step(1)} disabled={index === ids.length - 1} aria-label={t("next")} title={`${t("next")} (→)`} className="rounded-full p-1.5 hover:bg-charcoal/5 disabled:opacity-30">
                <ChevronRight className="h-4 w-4" aria-hidden />
              </button>
            </div>
          )}
          <button type="button" onClick={close} aria-label={t("close")} title={`${t("close")} (Esc)`} className="rounded-full p-1.5 text-charcoal/60 hover:bg-charcoal/5 hover:text-charcoal">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto">
          {!current ? (
            <PeekSkeleton />
          ) : !peek ? (
            <p className="p-6 text-sm text-charcoal/65">{current.failed ? t("failed") : t("missing")}</p>
          ) : (
            <PeekBody peek={peek} photo={Math.min(photo, Math.max(0, peek.images.length - 1))} onPhoto={setPhoto} onChanged={() => setReload((n) => n + 1)} />
          )}
        </div>

        {peek && (
          <footer className="flex flex-wrap items-center gap-2 border-t border-border-subtle px-4 py-3">
            <Link
              href={`/admin/${kind === "gemstone" ? "gems" : "jewelry"}/${peek.id}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-night px-4 py-2 text-sm text-cream hover:bg-charcoal"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden />
              {t("edit")}
            </Link>
            {peek.listingStatus === "LIVE" && (
              <a
                href={withMarket(`/${kind === "gemstone" ? "gems" : "jewelry"}/${peek.slug}`, peek.market)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle px-3 py-2 text-sm text-charcoal hover:border-gold"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                {t("viewStore")}
              </a>
            )}
            <a
              href={`/admin/${kind === "gemstone" ? "gems" : "jewelry"}/qr-labels?ids=${peek.id}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle px-3 py-2 text-sm text-charcoal hover:border-gold"
            >
              <QrCode className="h-3.5 w-3.5" aria-hidden />
              {t("label")}
            </a>
          </footer>
        )}
      </aside>
    </div>,
    document.body,
  );
}

function PeekSkeleton() {
  return (
    <div className="animate-pulse space-y-4 p-4" aria-hidden>
      <div className="aspect-[4/3] rounded-xl bg-charcoal/5" />
      <div className="h-4 w-1/2 rounded bg-charcoal/5" />
      <div className="h-4 w-2/3 rounded bg-charcoal/5" />
      <div className="h-24 rounded bg-charcoal/5" />
    </div>
  );
}

function PeekBody({ peek, photo, onPhoto, onChanged }: { peek: CatalogPeek; photo: number; onPhoto: (i: number) => void; onChanged: () => void }) {
  const t = useTranslations("admin.peek");
  const tc = useTranslations("admin.catalog");
  const ts = useTranslations("admin.store");
  const locale = useLocale();
  const shown = peek.images[photo];
  const value = (v: string) => (/^(piece|audience|metal|plating)\./.test(v) && tc.has(v) ? tc(v as "piece.RING") : v);
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  const price = peek.market === "lk" ? peek.lkrRetailPrice : peek.retailPrice;

  return (
    <div className="space-y-5 p-4">
      {/* Photos */}
      {shown ? (
        <div>
          <div className="overflow-hidden rounded-xl border border-border-subtle bg-ivory-soft">
            {shown.type === "VIDEO" ? (
              <video key={shown.url} src={shown.url} controls muted playsInline className="aspect-[4/3] w-full object-contain" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={shown.url} alt="" className="aspect-[4/3] w-full object-contain" />
            )}
          </div>
          {peek.images.length > 1 && (
            <div className="mt-2 flex gap-2 overflow-x-auto">
              {peek.images.map((m, i) => (
                <button
                  key={m.url}
                  type="button"
                  onClick={() => onPhoto(i)}
                  aria-label={t("photo", { n: i + 1 })}
                  className={cn("h-14 w-14 shrink-0 overflow-hidden rounded-lg border bg-ivory-soft", i === photo ? "border-gold ring-2 ring-gold/40" : "border-border-subtle")}
                >
                  {m.type === "VIDEO" ? (
                    <span className="flex h-full items-center justify-center text-[10px] uppercase text-charcoal/55">{t("video")}</span>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.url} alt="" className="h-full w-full object-cover" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-border-subtle px-4 py-8 text-center text-sm text-charcoal/50">{t("noPhotos")}</p>
      )}

      {/* Where it stands */}
      <div className="flex flex-wrap items-center gap-2">
        <ListingStatusMenu kind={peek.kind} id={peek.id} status={peek.listingStatus} onChanged={onChanged} />
        <StockBadge status={peek.stockStatus} />
        <Badge className={peek.market === "lk" ? "border-gold/40 bg-gold/15 text-charcoal" : "border-border-subtle bg-charcoal/5 text-charcoal/70"}>
          {peek.market === "lk" ? ts("lk") : ts("intl")}
        </Badge>
        {peek.isFeatured && (
          <span className="inline-flex items-center gap-1 text-xs text-gold-deep">
            <Star className="h-3.5 w-3.5 fill-current" aria-hidden />
            {t("featured")}
          </span>
        )}
      </div>

      {/* Money */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-border-subtle p-3">
          <p className="text-xs text-charcoal/55">{t("retail")}</p>
          <p className="mt-0.5 font-serif text-xl text-charcoal">{price != null ? formatPrice(price, peek.market === "lk" ? "LKR" : "USD") : "—"}</p>
        </div>
        {peek.costPrice != null && (
          <div className="rounded-xl border border-border-subtle p-3">
            <p className="text-xs text-charcoal/55">{t("cost")}</p>
            <p className="mt-0.5 font-serif text-xl text-charcoal">{formatPrice(peek.costPrice, peek.market === "lk" ? "LKR" : "USD")}</p>
          </div>
        )}
      </div>

      {/* Details */}
      {peek.facts.length > 0 && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          {peek.facts.map((f) => (
            <div key={f.label} className="contents">
              <dt className="text-charcoal/55">{t.has(`facts.${f.label}`) ? t(`facts.${f.label}` as "facts.cut") : f.label}</dt>
              <dd className="text-charcoal">{value(f.value)}</dd>
            </div>
          ))}
        </dl>
      )}

      {peek.specialties.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {peek.specialties.map((s) => (
            <span key={s} className="rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 text-xs text-charcoal">{s}</span>
          ))}
        </div>
      )}

      {peek.variants.length > 0 && (
        <div>
          <h3 className="text-xs font-medium uppercase tracking-wide text-charcoal/55">{t("variants")}</h3>
          <ul className="mt-1.5 divide-y divide-border-subtle rounded-xl border border-border-subtle text-sm">
            {peek.variants.map((v) => (
              <li key={v.label} className="flex justify-between px-3 py-1.5">
                <span>{v.label}</span>
                <span className="tabular-nums text-charcoal/70">{t("left", { count: v.quantity })}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {peek.kind === "gemstone" && (
        <div className="text-sm">
          <h3 className="text-xs font-medium uppercase tracking-wide text-charcoal/55">{t("certificate")}</h3>
          {peek.certificate ? (
            <p className="mt-1 text-charcoal">
              {peek.certificate.lab ?? t("noLab")}
              {peek.certificate.number && <span className="ml-2 font-mono text-xs text-charcoal/60">{peek.certificate.number}</span>}
              {peek.certificate.hasFile && <span className="ml-2 text-xs text-emerald-700">{t("fileOnRecord")}</span>}
            </p>
          ) : (
            <p className="mt-1 text-charcoal/50">{t("noCertificate")}</p>
          )}
        </div>
      )}

      {peek.description && <p className="text-sm leading-relaxed text-charcoal/75">{peek.description}</p>}

      <p className="border-t border-border-subtle pt-3 text-xs text-charcoal/50">
        {t("visitors", { count: peek.visitors })} · {t("added", { date: date(peek.createdAt) })} · {t("changed", { date: date(peek.updatedAt) })}
      </p>
    </div>
  );
}
