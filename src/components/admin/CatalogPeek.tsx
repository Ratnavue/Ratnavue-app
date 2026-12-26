"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ExternalLink, Eye, Pencil, QrCode, Star } from "lucide-react";
import { catalogPeekAction, type CatalogPeek } from "@/actions/catalog-peek";
import type { CatalogKind } from "@/actions/catalog-admin";
import { SideDrawer, DrawerSkeleton, useDrawerRow, openDrawer } from "@/components/admin/SideDrawer";
import { ListingStatusMenu } from "@/components/admin/ListingStatusMenu";
import { StockBadge, Badge } from "@/components/ui/Badge";
import { withMarket } from "@/lib/market-shared";
import { formatPrice, cn } from "@/lib/utils";

const PEEK_EVENT = "admin-catalog-peek";

/** Opens the quick-view panel on this item (the list's CatalogPeekDrawer listens). */
export function openCatalogPeek(id: string): void {
  openDrawer(PEEK_EVENT, id);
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
  const { openId, close, step } = useDrawerRow(PEEK_EVENT, ids);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [reload, setReload] = useState(0);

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

  if (!openId) return null;
  const current = loaded?.id === openId ? loaded : null;
  const peek = current?.peek ?? null;
  const base = `/admin/${kind === "gemstone" ? "gems" : "jewelry"}`;

  return (
    <SideDrawer
      title={peek?.name ?? t("title")}
      subtitle={peek?.itemNumber}
      onClose={close}
      step={step}
      footer={
        peek && (
          <>
            <Link href={`${base}/${peek.id}`} className="inline-flex items-center gap-1.5 rounded-full bg-night px-4 py-2 text-sm text-cream hover:bg-charcoal">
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
            <a href={`${base}/qr-labels?ids=${peek.id}`} target="_blank" className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle px-3 py-2 text-sm text-charcoal hover:border-gold">
              <QrCode className="h-3.5 w-3.5" aria-hidden />
              {t("label")}
            </a>
          </>
        )
      }
    >
      {!current ? (
        <DrawerSkeleton />
      ) : !peek ? (
        <p className="p-6 text-sm text-charcoal/65">{current.failed ? t("failed") : t("missing")}</p>
      ) : (
        <PeekBody key={peek.id} peek={peek} onChanged={() => setReload((n) => n + 1)} />
      )}
    </SideDrawer>
  );
}

function PeekBody({ peek, onChanged }: { peek: CatalogPeek; onChanged: () => void }) {
  const [picked, onPhoto] = useState(0);
  const photo = Math.min(picked, Math.max(0, peek.images.length - 1));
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
