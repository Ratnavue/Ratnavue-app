"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { searchAdminNav, type NavEntry } from "@/lib/admin-nav-search";

/**
 * The search box at the top of the admin menu. Typing shows the matching
 * pages and tasks in place of the menu; arrow keys pick one, Enter opens it.
 * With `shortcut`, Ctrl+K / ⌘K or "/" (outside a text field) jumps here
 * from anywhere in the admin.
 */
export function AdminNavSearch({ entries, query, onQuery, onNavigate, shortcut = false }: { entries: NavEntry[]; query: string; onQuery: (q: string) => void; onNavigate?: () => void; shortcut?: boolean }) {
  const t = useTranslations("admin.search");
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [active, setActive] = useState(0);
  const results = searchAdminNav(entries, query);
  const current = Math.min(active, Math.max(0, results.length - 1));

  useEffect(() => {
    if (!shortcut) return;
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const typing = !!target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      // Only while this box is on screen (the desktop menu is hidden on a phone).
      if (!input.current?.offsetParent) return;
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !typing)) {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcut]);

  function open(entry: NavEntry) {
    onQuery("");
    onNavigate?.();
    router.push(entry.href);
  }

  return (
    <div>
      <div className="relative">
        <Search size={14} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-cream/40" />
        <input
          ref={input}
          type="search"
          value={query}
          onChange={(e) => {
            onQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((current + 1) % Math.max(1, results.length));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((current - 1 + results.length) % Math.max(1, results.length));
            } else if (e.key === "Enter" && results[current]) {
              e.preventDefault();
              open(results[current]);
            } else if (e.key === "Escape") {
              onQuery("");
              input.current?.blur();
            }
          }}
          placeholder={t("placeholder")}
          aria-label={t("label")}
          aria-controls="admin-nav-results"
          aria-activedescendant={query && results[current] ? `admin-nav-result-${current}` : undefined}
          className="w-full rounded-md border border-white/10 bg-white/5 py-2 pl-8 pr-14 text-sm text-cream placeholder:text-cream/40 focus:border-gold/60 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {query ? (
          <button type="button" onClick={() => onQuery("")} aria-label={t("clear")} className="absolute right-2 top-1/2 -translate-y-1/2 text-cream/50 hover:text-cream">
            <X size={14} />
          </button>
        ) : (
          shortcut && <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-white/15 px-1.5 text-[10px] text-cream/40">Ctrl K</kbd>
        )}
      </div>

      {query && (
        <ul id="admin-nav-results" role="listbox" aria-label={t("label")} className="mt-3 space-y-1">
          {results.map((entry, i) => (
            <li key={entry.href} id={`admin-nav-result-${i}`} role="option" aria-selected={i === current}>
              <button
                type="button"
                onClick={() => open(entry)}
                onMouseEnter={() => setActive(i)}
                className={cn("block w-full rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-white/10 hover:text-cream", i === current && "bg-white/10 text-cream")}
              >
                {entry.label}
                {entry.group && <span className="mt-0.5 block text-[11px] text-cream/40">{entry.group}</span>}
              </button>
            </li>
          ))}
          {results.length === 0 && <li className="px-3 py-2 text-sm text-cream/50">{t("noResults")}</li>}
        </ul>
      )}
    </div>
  );
}
