"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { QrCode, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { CatalogKind } from "@/actions/catalog-admin";
import { LISTING_STATUSES, type ListingStatus } from "@/lib/item-number";
import { useBusyState } from "@/lib/hooks/useBusy";
import { changeListingStatus, useStatusWords, type StatusItem } from "@/components/admin/catalog-status";
import { cn } from "@/lib/utils";

interface SelectionContextValue {
  items: StatusItem[];
  selected: Set<string>;
  toggle: (id: string, range: boolean) => void;
  setAll: (on: boolean) => void;
  clear: () => void;
}

const SelectionContext = createContext<SelectionContextValue | null>(null);

function useSelection(): SelectionContextValue {
  const ctx = useContext(SelectionContext);
  if (!ctx) throw new Error("CatalogRowCheckbox/CatalogBulkToolbar must be used inside CatalogBulkSelectionProvider");
  return ctx;
}

/** Wraps an admin catalog table (gems or jewelry) to add bulk-select —
 * one shared selection Set, provided via context so a server-rendered
 * <table>'s row checkboxes and the toolbar above it can both reach it
 * without lifting the whole table into a client component.
 *
 * `items` are the rows on this page, in order, with their current status:
 * they make "select all" and shift-click ranges possible, and let Undo put
 * each row back. Ticks on rows that have left the page (another page,
 * another filter) are dropped. */
export function CatalogBulkSelectionProvider({ items = [], children }: { items?: StatusItem[]; children: React.ReactNode }) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const anchor = useRef<string | null>(null);

  // Only rows still on the page count. Without items (older callers) every tick counts.
  const selected = useMemo(() => {
    if (items.length === 0) return picked;
    const onPage = new Set(items.map((i) => i.id));
    return new Set([...picked].filter((id) => onPage.has(id)));
  }, [picked, items]);

  const toggle = useCallback(
    (id: string, range: boolean) => {
      setPicked((prev) => {
        const next = new Set(prev);
        const on = !next.has(id);
        const from = range && anchor.current ? items.findIndex((i) => i.id === anchor.current) : -1;
        const to = items.findIndex((i) => i.id === id);
        if (from >= 0 && to >= 0) {
          // Shift-click: every row between the last one clicked and this one follows this one.
          const [a, b] = from < to ? [from, to] : [to, from];
          for (const item of items.slice(a, b + 1)) {
            if (on) next.add(item.id);
            else next.delete(item.id);
          }
        } else if (on) next.add(id);
        else next.delete(id);
        return next;
      });
      anchor.current = id;
    },
    [items],
  );

  const setAll = useCallback((on: boolean) => setPicked(on ? new Set(items.map((i) => i.id)) : new Set()), [items]);
  const clear = useCallback(() => setPicked(new Set()), []);

  const value = useMemo(() => ({ items, selected, toggle, setAll, clear }), [items, selected, toggle, setAll, clear]);

  return <SelectionContext.Provider value={value}>{children}</SelectionContext.Provider>;
}

export function CatalogRowCheckbox({ id }: { id: string }) {
  const { selected, toggle } = useSelection();
  const t = useTranslations("admin.catalog.bulk");
  return (
    <input
      type="checkbox"
      checked={selected.has(id)}
      onChange={(e) => toggle(id, (e.nativeEvent as MouseEvent).shiftKey === true)}
      aria-label={t("selectRow")}
      title={t("shiftHint")}
      className="h-4 w-4 cursor-pointer rounded border-border-subtle accent-charcoal"
    />
  );
}

/** The header box: ticks every row on the page, or none; half-ticked when some are. */
export function CatalogSelectAll() {
  const { items, selected, setAll } = useSelection();
  const t = useTranslations("admin.catalog.bulk");
  const ref = useRef<HTMLInputElement>(null);
  const all = items.length > 0 && selected.size === items.length;
  const some = selected.size > 0 && !all;

  useEffect(() => {
    if (ref.current) ref.current.indeterminate = some;
  }, [some]);

  if (items.length === 0) return null;
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={all}
      onChange={() => setAll(!all)}
      aria-label={t("selectAll")}
      title={t("selectAll")}
      className="h-4 w-4 cursor-pointer rounded border-border-subtle accent-charcoal"
    />
  );
}

/** "N selected" + the bulk actions, floating at the bottom of the screen
 * once something's ticked: move the batch to Draft / Finished / Live (only
 * Live is on the storefront), with Undo in the toast that follows, or open
 * a printable sheet of their QR labels. Esc clears the ticks. Doesn't touch
 * isFeatured/stockStatus — those already have their own per-row controls. */
export function CatalogBulkToolbar({ kind }: { kind: CatalogKind }) {
  const { items, selected, clear } = useSelection();
  const t = useTranslations("admin.catalog.bulk");
  const tl = useTranslations("admin.catalog.listing");
  const words = useStatusWords();
  const router = useRouter();
  const [pending, setPending] = useBusyState<ListingStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const count = selected.size;

  useEffect(() => {
    if (count === 0) return;
    function onKey(e: KeyboardEvent) {
      // Leave Esc to any dialog that is open (the search, a confirm box).
      if (e.key === "Escape" && !document.querySelector('[role="dialog"]')) clear();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [count, clear]);

  if (count === 0) return null;

  async function apply(status: ListingStatus) {
    setError(null);
    setPending(status);
    try {
      const byId = new Map(items.map((i) => [i.id, i]));
      const chosen = [...selected].map((id) => byId.get(id) ?? { id, status });
      const problem = await changeListingStatus(kind, chosen, status, words, () => router.refresh());
      if (problem) setError(problem);
      else clear();
    } finally {
      setPending(null);
    }
  }

  const labelsHref = `/admin/${kind === "gemstone" ? "gems" : "jewelry"}/qr-labels?ids=${[...selected].join(",")}`;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4 print:hidden">
      <div
        role="toolbar"
        aria-label={t("selected", { count })}
        className="admin-toast pointer-events-auto flex max-w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-night px-4 py-3 text-sm text-cream shadow-2xl ring-1 ring-white/10"
      >
        <p className="font-medium">{t("selected", { count })}</p>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-cream/60">{t("setStatus")}</span>
          {LISTING_STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              disabled={pending !== null}
              onClick={() => apply(status)}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-medium transition-colors disabled:opacity-50",
                status === "LIVE" ? "bg-gold text-night hover:bg-gold-soft" : "border border-white/20 hover:bg-white/10",
              )}
            >
              {pending === status ? t("working") : tl(`${status}.label`)}
            </button>
          ))}
        </div>
        <Link href={labelsHref} target="_blank" className="inline-flex items-center gap-1.5 text-xs text-cream/85 underline decoration-cream/30 underline-offset-2 hover:text-gold">
          <QrCode className="h-4 w-4" aria-hidden />
          {t("printLabels")}
        </Link>
        <button type="button" onClick={clear} title={t("clearHint")} aria-label={t("clear")} className="rounded-full p-1 text-cream/60 hover:bg-white/10 hover:text-cream">
          <X className="h-4 w-4" aria-hidden />
        </button>
        {error && <p className="w-full text-xs text-red-300">{error}</p>}
      </div>
    </div>
  );
}
