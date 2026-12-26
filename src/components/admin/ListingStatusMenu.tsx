"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, ChevronDown } from "lucide-react";
import type { CatalogKind } from "@/actions/catalog-admin";
import { LISTING_STATUSES, type ListingStatus } from "@/lib/item-number";
import { LISTING_BADGE_STYLES } from "@/components/admin/ListingStatusField";
import { changeListingStatus, useStatusWords } from "@/components/admin/catalog-status";
import { toast } from "@/lib/admin-toast";
import { cn } from "@/lib/utils";

/**
 * A row's Draft / Finished / Live badge that is also its switch: click it,
 * pick another status, done — with Undo in the toast. The menu is drawn
 * over the page (not inside the table), so a scrolling table can't cut it off.
 */
export function ListingStatusMenu({ kind, id, status, onChanged }: { kind: CatalogKind; id: string; status: ListingStatus; onChanged?: () => void }) {
  const t = useTranslations("admin.catalog.listing");
  const tb = useTranslations("admin.catalog.bulk");
  const words = useStatusWords();
  const router = useRouter();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const open = place !== null;

  function show() {
    const r = button.current?.getBoundingClientRect();
    if (!r) return;
    const width = 208;
    setPlace({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)) });
  }

  useEffect(() => {
    if (!open) return;
    const close = () => setPlace(null);
    function onDown(e: MouseEvent) {
      const target = e.target as Node;
      if (!menu.current?.contains(target) && !button.current?.contains(target)) close();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
        button.current?.focus();
      }
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    menu.current?.querySelector<HTMLButtonElement>("button[aria-checked='false']")?.focus();
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  async function pick(to: ListingStatus) {
    setPlace(null);
    if (to === status) return;
    setBusy(true);
    try {
      const problem = await changeListingStatus(kind, [{ id, status }], to, words, () => {
        router.refresh();
        onChanged?.();
      });
      if (problem) toast({ message: problem, tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={() => (open ? setPlace(null) : show())}
        disabled={busy}
        aria-haspopup="menu"
        aria-expanded={open}
        title={tb("changeStatus")}
        className={cn(
          "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-opacity hover:opacity-80 disabled:opacity-50",
          LISTING_BADGE_STYLES[status],
        )}
      >
        {t(`${status}.label`)}
        <ChevronDown className="h-3 w-3" aria-hidden />
      </button>
      {open &&
        createPortal(
          <div
            ref={menu}
            role="menu"
            style={{ top: place.top, left: place.left }}
            className="admin-pop fixed z-[65] w-52 rounded-xl border border-border-subtle bg-surface p-1 shadow-xl"
          >
            {LISTING_STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                role="menuitemradio"
                aria-checked={s === status}
                onClick={() => pick(s)}
                className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-charcoal/5 focus:bg-charcoal/5 focus:outline-none"
              >
                <Check className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", s === status ? "text-gold-deep" : "invisible")} aria-hidden />
                <span>
                  <span className="block font-medium text-charcoal">{t(`${s}.label`)}</span>
                  <span className="block text-xs text-charcoal/55">{t(`${s}.description`)}</span>
                </span>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
