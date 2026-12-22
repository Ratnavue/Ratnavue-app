"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, Sparkles, X } from "lucide-react";
import Link from "@/components/ui/MarketLink";
import { SaleCountdown } from "@/components/promotions/SaleCountdown";
import type { PromotionPopupData } from "@/lib/promotion-sale";

const DELAY_MS = 1500;

// Where the popup would only get in the way: the sale pages themselves
// (they already show the offer and countdown), and the paths where someone
// is paying or signing in.
const QUIET_PATHS = [/^\/promotions(\/|$)/, /^\/checkout(\/|$)/, /^\/account\/(login|register|forgot-password|reset-password|verify-code)(\/|$)/];

/** The live sale's offer and countdown, shown to every visitor a moment
 * after the page loads — once per browser session (sessionStorage), and
 * again after signing in or out, because dismissKey includes who is
 * looking. Closed with the X, "Maybe later", Escape, or a click outside. */
export function PromotionPopup({ promo, path, suppressed = false }: { promo: PromotionPopupData; path: string; suppressed?: boolean }) {
  const t = useTranslations("sale");
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const quiet = QUIET_PATHS.some((re) => re.test(path));

  useEffect(() => {
    if (suppressed || quiet) return;
    let dismissed = false;
    try {
      dismissed = sessionStorage.getItem(promo.dismissKey) === "1";
    } catch {
      // Storage blocked (private mode): just show it.
    }
    if (dismissed) return;
    const timer = setTimeout(() => setOpen(true), DELAY_MS);
    return () => clearTimeout(timer);
  }, [promo.dismissKey, suppressed, quiet]);

  const close = useCallback(() => {
    try {
      sessionStorage.setItem(promo.dismissKey, "1");
    } catch {
      // Nothing to remember it in; it closes for this page anyway.
    }
    setOpen(false);
  }, [promo.dismissKey]);

  const show = open && !suppressed && !quiet;

  useEffect(() => {
    if (!show) return;
    dialogRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [show, close]);

  if (!show) return null;

  const offer =
    promo.offer.kind === "percent"
      ? t(promo.offer.everything ? "offerPercentAll" : "offerPercentSome", { percent: promo.offer.percent })
      : t("offerSpecial");

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="animate-fade-in absolute inset-0 bg-night/55 backdrop-blur-sm" onClick={close} aria-hidden="true" />
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="promo-popup-title"
        className="animate-dialog-in relative w-full max-w-md overflow-hidden rounded-3xl border border-gold/25 bg-surface text-center shadow-[0_30px_80px_-24px_rgba(0,0,0,0.5)] outline-none"
      >
        {/* Everything here is drawn in the store's accent (the gold tokens,
            which the active seasonal look recolours), so it never clashes. */}
        <div aria-hidden className="pointer-events-none absolute -top-28 left-1/2 h-60 w-[30rem] -translate-x-1/2 rounded-full bg-gold/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-gold/70 to-transparent" />

        <button
          type="button"
          onClick={close}
          aria-label={t("close")}
          className="absolute right-4 top-4 z-10 rounded-full p-1.5 text-charcoal/45 transition-colors hover:bg-gold/10 hover:text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
        >
          <X size={18} />
        </button>

        <div className="relative px-7 pb-8 pt-10 sm:px-9">
          <span aria-hidden className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-gold/15 text-gold-deep ring-1 ring-gold/25">
            <Sparkles size={20} strokeWidth={1.6} />
          </span>
          <p className="mt-4 text-[11px] uppercase tracking-[0.35em] text-gold-deep">{promo.kicker}</p>
          <h2 id="promo-popup-title" className="mt-2 font-serif text-3xl leading-tight text-charcoal sm:text-[2.1rem]">{promo.heading}</h2>
          <p className="mt-4 inline-flex rounded-full bg-gold/10 px-4 py-1.5 text-sm font-medium text-gold-deep ring-1 ring-gold/20">{offer}</p>

          {promo.endsAt && <SaleCountdown endsAt={promo.endsAt} variant="tiles" className="mt-6" />}

          <Link
            href="/promotions/collection"
            onClick={close}
            className="mt-7 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gold px-6 py-3 text-sm font-medium text-night shadow-[0_12px_30px_-12px_var(--color-gold)] transition-colors hover:bg-gold-soft"
          >
            {t("popupCta")}
            <ArrowRight size={16} aria-hidden />
          </Link>
          <button type="button" onClick={close} className="mt-3 text-sm text-charcoal/55 underline-offset-4 hover:text-charcoal hover:underline">
            {t("popupLater")}
          </button>
        </div>
      </div>
    </div>
  );
}
