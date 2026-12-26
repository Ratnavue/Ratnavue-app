"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  ArrowRight, BookOpen, Clock, CornerDownLeft, FileText, Gem, Handshake, Loader2, Plus, Search, ShoppingBag, Sparkles, Truck, User, Users, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { navKey } from "@/lib/staff-permissions";
import { menuFor, menuLeaves, menuLocate } from "@/lib/admin-menu";
import { searchAdminNav, type NavEntry } from "@/lib/admin-nav-search";
import { withSavedFilters } from "@/lib/admin-filter-memory";
import { searchAdminRecordsAction, type RecordHit, type RecordKind } from "@/actions/admin-nav";
import { MENU_ICONS } from "@/components/admin/admin-menu-icons";

/** Opens the Ctrl K search from anywhere (the sidebar's search box, the top bar, the phone's menu bar). */
export const PALETTE_EVENT = "admin-palette";
export function openAdminPalette() {
  window.dispatchEvent(new Event(PALETTE_EVENT));
}

const RECENT_KEY = "admin-recent";
const RECENT_MAX = 6;

interface Recent {
  href: string;
  title: string;
}

function readRecent(): Recent[] {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((r) => typeof r?.href === "string" && typeof r?.title === "string").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

function remember(entry: Recent) {
  try {
    const list = [entry, ...readRecent().filter((r) => r.href !== entry.href)].slice(0, RECENT_MAX);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    // Private mode or storage full: nothing to remember.
  }
}

const RECORD_ICONS: Record<RecordKind, LucideIcon> = {
  gem: Gem,
  jewelry: Sparkles,
  order: Truck,
  customer: User,
  manualCustomer: Users,
  supplier: Handshake,
  buyer: ShoppingBag,
  sale: BookOpen,
};

interface Row {
  id: string;
  href: string;
  title: string;
  sub?: string | null;
  icon: LucideIcon;
  group: string;
}

/**
 * The jump-anywhere search, on Ctrl K / ⌘K or "/" from any admin page:
 * pages and tasks by name (in the admin's language or English), records by
 * name, number, email or phone, and the pages you opened last. Arrow keys
 * move, Enter opens, Esc closes.
 */
export function AdminCommandPalette({ role, staffPermissions = [] }: { role: string; staffPermissions?: string[] }) {
  const t = useTranslations("admin");
  const router = useRouter();
  const pathname = usePathname();
  const menu = useMemo(() => menuFor(role, staffPermissions), [role, staffPermissions]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState<Recent[]>([]);
  const [records, setRecords] = useState<{ query: string; hits: RecordHit[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const asked = useRef("");

  const pageLabel = (href: string) => (t.has(`nav.${navKey(href)}`) ? t(`nav.${navKey(href)}` as "nav.dashboard") : href);
  const entries: NavEntry[] = useMemo(
    () =>
      menu.flatMap((area) =>
        menuLeaves(area.items).map((n): NavEntry =>
          n.kind === "task"
            ? { href: n.href, label: t(`search.tasks.${n.task}` as "search.tasks.addGem"), english: `${n.task} ${n.href.slice(7).replaceAll(/[/-]/g, " ")}`, group: t("search.tasksGroup") }
            : { href: n.href, label: pageLabel(n.href), english: n.href.slice(7).replaceAll(/[/-]/g, " "), group: t(`menu.groups.${area.key}` as "menu.groups.sales") }
        )
      ),
    // pageLabel and t only change with the language, which reloads the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [menu]
  );
  const taskHrefs = useMemo(() => new Set(menuLeaves(menu).filter((n) => n.kind === "task").map((n) => n.href)), [menu]);

  function show() {
    setRecent(readRecent());
    setQuery("");
    setActive(0);
    setRecords(null);
    setOpen(true);
  }
  function hide() {
    setOpen(false);
    if (timer.current) clearTimeout(timer.current);
  }

  // Ctrl K / ⌘K anywhere; "/" when not typing in a field.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const typing = !!target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) hide();
        else show();
      } else if (e.key === "/" && !typing && !open) {
        e.preventDefault();
        show();
      }
    }
    const onOpen = () => show();
    window.addEventListener("keydown", onKey);
    window.addEventListener(PALETTE_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(PALETTE_EVENT, onOpen);
    };
  });

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  // Remember the menu page each address belongs to, for "Recently opened".
  useEffect(() => {
    const here = menuLocate(menu, pathname);
    if (here && here.page.href !== "/admin") remember({ href: here.page.href, title: pageLabel(here.page.href) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, menu]);

  function type(value: string) {
    setQuery(value);
    setActive(0);
    if (timer.current) clearTimeout(timer.current);
    const q = value.trim();
    if (q.length < 2) {
      setLoading(false);
      return;
    }
    setLoading(true);
    timer.current = setTimeout(async () => {
      asked.current = q;
      try {
        const hits = await searchAdminRecordsAction(q);
        if (asked.current === q) setRecords({ query: q, hits });
      } catch {
        if (asked.current === q) setRecords({ query: q, hits: [] });
      } finally {
        if (asked.current === q) setLoading(false);
      }
    }, 220);
  }

  const q = query.trim();
  const rows: Row[] = useMemo(() => {
    if (!q) {
      const recentRows = recent.map((r): Row => ({ id: `r:${r.href}`, href: r.href, title: r.title, icon: Clock, group: t("palette.recent") }));
      const tasks = entries.filter((e) => taskHrefs.has(e.href) && e.group === t("search.tasksGroup")).map((e): Row => ({ id: `t:${e.href}:${e.label}`, href: e.href, title: e.label, icon: Plus, group: t("search.tasksGroup") }));
      return [...recentRows, ...tasks];
    }
    const pages = searchAdminNav(entries, q, 8).map((e): Row => {
      const area = menu.find((a) => menuLeaves(a.items).some((n) => n.href === e.href));
      return { id: `p:${e.href}:${e.label}`, href: e.href, title: e.label, sub: e.group, icon: taskHrefs.has(e.href) && e.group === t("search.tasksGroup") ? Plus : area ? MENU_ICONS[area.key] : FileText, group: t("palette.pages") };
    });
    const hits = records && records.query === q ? records.hits : [];
    const recordRows = hits.map((h): Row => ({ id: `x:${h.href}`, href: h.href, title: h.title, sub: [t(`palette.kinds.${h.kind}` as "palette.kinds.gem"), h.sub].filter(Boolean).join(" · "), icon: RECORD_ICONS[h.kind], group: t("palette.records") }));
    return [...pages, ...recordRows];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, recent, entries, records, taskHrefs, menu]);
  const current = Math.min(active, Math.max(0, rows.length - 1));

  function go(row: Row) {
    if (row.group === t("palette.records")) remember({ href: row.href, title: row.title });
    hide();
    router.push(withSavedFilters(row.href, pathname));
  }

  if (!open) return null;

  let lastGroup = "";
  const list: ReactNode[] = [];
  rows.forEach((row, i) => {
    if (row.group !== lastGroup) {
      lastGroup = row.group;
      list.push(<li key={`g:${row.group}`} role="presentation" className="px-4 pb-1 pt-3 text-[11px] font-medium uppercase tracking-wide text-charcoal/45">{row.group}</li>);
    }
    list.push(
      <li key={row.id} id={`palette-${i}`} role="option" aria-selected={i === current}>
        <button
          type="button"
          onClick={() => go(row)}
          onMouseMove={() => setActive(i)}
          className={cn("flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors", i === current ? "bg-gold/10" : "hover:bg-charcoal/5")}
        >
          <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", i === current ? "bg-gold/20 text-gold-deep" : "bg-charcoal/5 text-charcoal/55")}>
            <row.icon size={15} aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm text-charcoal">{row.title}</span>
            {row.sub && <span className="block truncate text-xs text-charcoal/55">{row.sub}</span>}
          </span>
          {i === current && <ArrowRight size={15} aria-hidden className="shrink-0 text-gold-deep" />}
        </button>
      </li>
    );
  });

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-night/45 px-3 pt-[10vh] backdrop-blur-[2px] print:hidden" onMouseDown={(e) => e.target === e.currentTarget && hide()}>
      <div role="dialog" aria-modal="true" aria-label={t("palette.title")} className="admin-pop w-full max-w-xl overflow-hidden rounded-2xl border border-border-subtle bg-white shadow-2xl shadow-night/30">
        <div className="flex items-center gap-3 border-b border-border-subtle px-4">
          {loading ? <Loader2 size={18} aria-hidden className="shrink-0 animate-spin text-gold-deep" /> : <Search size={18} aria-hidden className="shrink-0 text-charcoal/45" />}
          <input
            ref={input}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-results"
            aria-activedescendant={rows[current] ? `palette-${current}` : undefined}
            value={query}
            onChange={(e) => type(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((current + 1) % Math.max(1, rows.length));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((current - 1 + rows.length) % Math.max(1, rows.length));
              } else if (e.key === "Enter" && rows[current]) {
                e.preventDefault();
                go(rows[current]);
              } else if (e.key === "Escape") {
                e.preventDefault();
                hide();
              }
            }}
            placeholder={t("palette.placeholder")}
            className="h-14 min-w-0 flex-1 bg-transparent text-base text-charcoal placeholder:text-charcoal/40 focus:outline-none"
          />
          <button type="button" onClick={hide} className="rounded-md border border-border-subtle px-1.5 py-0.5 text-[11px] text-charcoal/55 hover:text-charcoal">Esc</button>
        </div>
        <ul id="palette-results" role="listbox" aria-label={t("palette.title")} className="max-h-[60vh] overflow-y-auto pb-2">
          {list}
          {q && rows.length === 0 && !loading && <li className="px-4 py-8 text-center text-sm text-charcoal/55">{t("palette.nothing", { query: q })}</li>}
          {!q && rows.length === 0 && <li className="px-4 py-8 text-center text-sm text-charcoal/55">{t("palette.hint")}</li>}
        </ul>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border-subtle bg-ivory-soft/60 px-4 py-2 text-[11px] text-charcoal/55">
          <span>↑ ↓ {t("palette.move")}</span>
          <span className="inline-flex items-center gap-1"><CornerDownLeft size={11} aria-hidden /> {t("palette.open")}</span>
          <span>Esc {t("palette.close")}</span>
          <span className="ml-auto">{t("palette.searches")}</span>
        </div>
      </div>
    </div>
  );
}
