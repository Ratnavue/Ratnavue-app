"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";

/**
 * Ticking rows on an admin list: one shared selection, provided via context
 * so a server-rendered <table>'s row boxes and the action bar can both
 * reach it without lifting the whole table into a client component.
 *
 * `items` are the rows that can be ticked on this page, in order: they make
 * "select all" and shift-click ranges possible, and carry whatever the
 * actions need to know about each row. Ticks on rows that have left the
 * page (another page, another filter) are dropped. Esc clears the ticks.
 */

interface SelectionValue<T extends { id: string }> {
  items: T[];
  selected: Set<string>;
  toggle: (id: string, range: boolean) => void;
  setAll: (on: boolean) => void;
  clear: () => void;
}

const SelectionContext = createContext<SelectionValue<{ id: string }> | null>(null);

export function useRowSelection<T extends { id: string } = { id: string }>(): SelectionValue<T> {
  const ctx = useContext(SelectionContext);
  if (!ctx) throw new Error("Row selection controls must be used inside RowSelectionProvider");
  return ctx as unknown as SelectionValue<T>;
}

export function RowSelectionProvider<T extends { id: string }>({ items = [], children }: { items?: T[]; children: React.ReactNode }) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const anchor = useRef<string | null>(null);

  // Only rows still on the page count. Without items every tick counts.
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
  const count = selected.size;

  useEffect(() => {
    if (count === 0) return;
    function onKey(e: KeyboardEvent) {
      // Leave Esc to any dialog that is open (the search, a panel, a confirm box).
      if (e.key === "Escape" && !document.querySelector('[role="dialog"]')) clear();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [count, clear]);

  const value = useMemo(() => ({ items, selected, toggle, setAll, clear }), [items, selected, toggle, setAll, clear]);

  return <SelectionContext.Provider value={value as unknown as SelectionValue<{ id: string }>}>{children}</SelectionContext.Provider>;
}

export function RowCheckbox({ id, label }: { id: string; label?: string }) {
  const { selected, toggle } = useRowSelection();
  const t = useTranslations("admin.catalog.bulk");
  return (
    <input
      type="checkbox"
      checked={selected.has(id)}
      onChange={(e) => toggle(id, (e.nativeEvent as MouseEvent).shiftKey === true)}
      aria-label={label ?? t("selectRow")}
      title={t("shiftHint")}
      className="h-4 w-4 cursor-pointer rounded border-border-subtle accent-charcoal"
    />
  );
}

/** The header box: ticks every row on the page, or none; half-ticked when some are. */
export function SelectAllCheckbox() {
  const { items, selected, setAll } = useRowSelection();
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

/** The dark bar that floats at the bottom of the screen while rows are ticked. */
export function SelectionBar({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4 print:hidden">
      <div
        role="toolbar"
        aria-label={label}
        className="admin-toast pointer-events-auto flex max-w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-night px-4 py-3 text-sm text-cream shadow-2xl ring-1 ring-white/10"
      >
        {children}
      </div>
    </div>
  );
}
