"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

/**
 * The admin's side panel: slides in from the right over a list, so a row's
 * details open without leaving the list. Esc closes it; with `step`, ← and →
 * (and the arrows in its header) move to the previous / next row.
 */
export function SideDrawer({
  title,
  subtitle,
  onClose,
  step,
  footer,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  step?: { index: number; total: number; go: (by: number) => void };
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const t = useTranslations("admin.peek");
  const panel = useRef<HTMLElement>(null);
  const go = step?.go;

  useEffect(() => {
    panel.current?.focus();
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null;
      const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
      if (e.key === "Escape") {
        // A menu open inside the panel closes first (it stops the event).
        e.preventDefault();
        onClose();
      } else if (go && !typing && e.key === "ArrowRight") go(1);
      else if (go && !typing && e.key === "ArrowLeft") go(-1);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, go]);

  return createPortal(
    <div className="fixed inset-0 z-50 print:hidden">
      <div className="animate-fade-in absolute inset-0 bg-charcoal/30" onClick={onClose} aria-hidden />
      <aside
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="admin-drawer absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-surface shadow-2xl outline-none"
      >
        <header className="flex items-center gap-2 border-b border-border-subtle px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="font-mono text-xs text-charcoal/55">{subtitle ?? " "}</p>
            <h2 className="truncate font-serif text-lg text-charcoal">{title}</h2>
          </div>
          {step && step.total > 1 && step.index >= 0 && (
            <div className="flex items-center gap-1 text-xs text-charcoal/55">
              <button type="button" onClick={() => step.go(-1)} disabled={step.index === 0} aria-label={t("prev")} title={`${t("prev")} (←)`} className="rounded-full p-1.5 hover:bg-charcoal/5 disabled:opacity-30">
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </button>
              <span className="tabular-nums">{t("position", { n: step.index + 1, total: step.total })}</span>
              <button type="button" onClick={() => step.go(1)} disabled={step.index === step.total - 1} aria-label={t("next")} title={`${t("next")} (→)`} className="rounded-full p-1.5 hover:bg-charcoal/5 disabled:opacity-30">
                <ChevronRight className="h-4 w-4" aria-hidden />
              </button>
            </div>
          )}
          <button type="button" onClick={onClose} aria-label={t("close")} title={`${t("close")} (Esc)`} className="rounded-full p-1.5 text-charcoal/60 hover:bg-charcoal/5 hover:text-charcoal">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto">{children}</div>
        {footer && <footer className="flex flex-wrap items-center gap-2 border-t border-border-subtle px-4 py-3">{footer}</footer>}
      </aside>
    </div>,
    document.body,
  );
}

/** Grey blocks while a panel's contents load. */
export function DrawerSkeleton() {
  return (
    <div className="animate-pulse space-y-4 p-4" aria-hidden>
      <div className="aspect-[4/3] rounded-xl bg-charcoal/5" />
      <div className="h-4 w-1/2 rounded bg-charcoal/5" />
      <div className="h-4 w-2/3 rounded bg-charcoal/5" />
      <div className="h-24 rounded bg-charcoal/5" />
    </div>
  );
}

/** Asks the list's panel (listening on `eventName`) to open on this row. */
export function openDrawer(eventName: string, id: string): void {
  window.dispatchEvent(new CustomEvent<string>(eventName, { detail: id }));
}

/**
 * Which row a list's panel is showing. Any row's button opens it through a
 * window event (openDrawer), so the buttons can sit in a server-rendered
 * table; `ids` are the page's rows in order, for stepping.
 */
export function useDrawerRow(eventName: string, ids: string[]) {
  const [openId, setOpenId] = useState<string | null>(null);
  const close = useCallback(() => setOpenId(null), []);
  const index = openId ? ids.indexOf(openId) : -1;
  const go = useCallback(
    (by: number) => {
      const next = index >= 0 ? ids[index + by] : undefined;
      if (next) setOpenId(next);
    },
    [ids, index],
  );

  useEffect(() => {
    function onOpen(e: Event) {
      setOpenId((e as CustomEvent<string>).detail);
    }
    window.addEventListener(eventName, onOpen);
    return () => window.removeEventListener(eventName, onOpen);
  }, [eventName]);

  return { openId, close, step: { index, total: ids.length, go } };
}
