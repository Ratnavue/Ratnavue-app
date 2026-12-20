"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import Link from "@/components/ui/MarketLink";
import { SaleCountdown } from "@/components/promotions/SaleCountdown";
import type { PromotionPopupData } from "@/lib/promotion-sale";

const DELAY_MS = 1500;

// Where the popup would only get in the way: the sale pages themselves
// (they already show the offer and countdown), and the paths where someone
// is paying or signing in.
const QUIET_PATHS = [/^\/promotions(\/|$)/, /^\/checkout(\/|$)/, /^\/account\/(login|register|forgot-password|reset-password)(\/|$)/];

/** The live sale's offer and countdown, shown to every visitor a moment
 * after the page loads — once per browser session (sessionStorage), and
 * again after signing in or out, because dismissKey includes who is
 * looking. Closed with the X, "Maybe later", Escape, or a click outside. */
export function PromotionPopup({ promo, path, suppressed = false }: { promo: PromotionPopupData; path: string; suppressed?: boolean }) {
  const t = useTranslations("sale");
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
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
    closeRef.current?.focus();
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
      <div className="animate-fade-in absolute inset-0 bg-night/60 backdrop-blur-[2px]" onClick={close} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="promo-popup-title"
        className="animate-dialog-in relative w-full max-w-md overflow-hidden rounded-2xl border border-border-subtle bg-surface text-center shadow-2xl"
      >
        <div aria-hidden className="h-1.5 w-full" style={{ background: promo.tint }} />
        <button
          ref={closeRef}
          type="button"
          onClick={close}
          aria-label={t("close")}
          className="absolute right-3 top-4 rounded-full p-1.5 text-charcoal/60 transition-colors hover:bg-charcoal/5 hover:text-charcoal"
        >
          <X size={18} />
        </button>
        <div className="px-6 pb-7 pt-8 sm:px-8">
          <p className="text-xs uppercase tracking-[0.3em]" style={{ color: promo.tint }}>{promo.kicker}</p>
          <h2 id="promo-popup-title" className="mt-3 font-serif text-3xl leading-tight text-charcoal">{promo.heading}</h2>
          <p className="mt-3 text-lg font-medium text-gold-deep">{offer}</p>
          {promo.endsAt && (
            <div className="mt-5 rounded-xl bg-ivory-soft px-4 py-3">
              <SaleCountdown endsAt={promo.endsAt} className="justify-center text-base text-charcoal" />
            </div>
          )}
          <div className="mt-6 flex flex-col items-center gap-3">
            <Link
              href="/promotions/collection"
              onClick={close}
              className="inline-flex w-full items-center justify-center rounded-full bg-gold px-6 py-3 text-sm font-medium text-night transition-colors hover:bg-gold-deep hover:text-cream sm:w-auto"
            >
              {t("popupCta")}
            </Link>
            <button type="button" onClick={close} className="text-sm text-charcoal/60 underline-offset-4 hover:text-charcoal hover:underline">
              {t("popupLater")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
