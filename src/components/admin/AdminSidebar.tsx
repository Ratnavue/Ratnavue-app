"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronDown, ExternalLink, LayoutGrid, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Search, X } from "lucide-react";
import { signOutAction } from "@/actions/auth";
import { cn } from "@/lib/utils";
import { navKey } from "@/lib/staff-permissions";
import { menuFor, menuLeaves, menuLocate, type MenuGroup, type MenuNode } from "@/lib/admin-menu";
import { FormBusy } from "@/components/layout/BusyOverlay";
import { AdminLanguageSelect } from "@/components/admin/AdminLanguageSelect";
import { openAdminPalette } from "@/components/admin/AdminCommandPalette";
import { navCountsAction } from "@/actions/admin-nav";
import { MENU_ICONS } from "@/components/admin/admin-menu-icons";

/** Whether the desktop sidebar is folded down to its icons ("hidden") — read by admin/layout.tsx. */
export const ADMIN_NAV_COOKIE = "admin-nav";
/** Which areas of the sidebar are open, comma-separated — read by admin/layout.tsx so the page draws them the same way. */
export const ADMIN_NAV_OPEN_COOKIE = "admin-nav-open";

interface Language {
  locale: string;
  customLocales: { code: string; nativeName: string }[];
}

/** Per page, how many things wait there (lib/admin-attention.ts). */
export type NavCounts = Record<string, { count: number; urgent: boolean }>;

/** "12", or "99+" past that. */
const countText = (n: number) => (n > 99 ? "99+" : String(n));

function CountBadge({ count, urgent, className }: { count: number; urgent: boolean; className?: string }) {
  return (
    <span className={cn("min-w-5 shrink-0 rounded-full px-1.5 py-px text-center text-[10px] font-semibold tabular-nums leading-4", urgent ? "bg-amber-400 text-night" : "bg-white/15 text-cream", className)}>
      {countText(count)}
    </span>
  );
}

/** No counts yet: one shared object, so a missing prop is never "new" on each render. */
const NO_COUNTS: NavCounts = {};

/** Everything waiting under an area, at any depth. */
function areaCount(area: MenuGroup, counts: NavCounts): { count: number; urgent: boolean } {
  return menuLeaves(area.items).reduce<{ count: number; urgent: boolean }>((sum, n) => (n.kind === "page" && counts[n.href] ? { count: sum.count + counts[n.href].count, urgent: sum.urgent || counts[n.href].urgent } : sum), { count: 0, urgent: false });
}

export interface SidebarUser {
  name: string;
  role: string;
}

function setCookie(name: string, value: string) {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/admin; max-age=31536000; samesite=lax`;
}

// The sidebar is drawn from the same tree as the tile menu (lib/admin-menu.ts),
// already cut down to a STAFF member's own areas, so the two can't drift
// apart. Tasks ("Add a gemstone") live in the search and the top bar's New
// menu; the sidebar lists pages.
function useLabels() {
  const t = useTranslations("admin");
  return {
    page: (href: string) => (t.has(`nav.${navKey(href)}`) ? t(`nav.${navKey(href)}` as "nav.dashboard") : href),
    group: (g: MenuGroup) => t(`menu.groups.${g.key}` as "menu.groups.sales"),
    task: (key: string) => t(`search.tasks.${key}` as "search.tasks.addGem"),
  };
}

function NavTree({ menu, pathname, openKeys, onToggle, onNavigate, counts }: { menu: MenuGroup[]; pathname: string; openKeys: Set<string>; onToggle: (key: string) => void; onNavigate?: () => void; counts: NavCounts }) {
  const label = useLabels();
  const here = menuLocate(menu, pathname);
  const activeHref = here?.page.href;
  const activeAreas = new Set(here?.trail.map((g) => g.key));

  function pages(nodes: MenuNode[]) {
    return nodes.map((n) => {
      if (n.kind === "task") return null;
      if (n.kind === "group") {
        return (
          <li key={n.key} className="pt-2">
            <p className="px-3 pb-1 text-[10px] font-medium uppercase tracking-[0.14em] text-cream/35">{label.group(n)}</p>
            <ul className="space-y-px">{pages(n.items)}</ul>
          </li>
        );
      }
      const active = n.href === activeHref;
      const waiting = counts[n.href];
      return (
        <li key={n.href}>
          <Link
            href={n.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex items-center gap-2 rounded-md px-3 py-1.5 text-[13px] transition-colors",
              active ? "bg-white/10 font-medium text-cream before:absolute before:inset-y-1.5 before:-left-[9px] before:w-0.5 before:rounded-full before:bg-gold" : "text-cream/60 hover:bg-white/5 hover:text-cream"
            )}
          >
            <span className="min-w-0 flex-1 truncate">{label.page(n.href)}</span>
            {waiting && <CountBadge count={waiting.count} urgent={waiting.urgent} />}
          </Link>
        </li>
      );
    });
  }

  return (
    <ul className="space-y-0.5">
      {menu.map((area) => {
        const Icon = MENU_ICONS[area.key];
        const open = openKeys.has(area.key);
        const holdsActive = activeAreas.has(area.key);
        const waiting = areaCount(area, counts);
        return (
          <li key={area.key}>
            <button
              type="button"
              onClick={() => onToggle(area.key)}
              aria-expanded={open}
              className={cn(
                "group flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px] font-medium transition-colors hover:bg-white/5",
                holdsActive ? "text-cream" : "text-cream/75 hover:text-cream"
              )}
            >
              <Icon size={16} aria-hidden className={cn("shrink-0 transition-colors", holdsActive ? "text-gold" : "text-cream/45 group-hover:text-cream/80")} />
              <span className="flex-1 truncate">{label.group(area)}</span>
              {!open && waiting.count > 0 ? <CountBadge count={waiting.count} urgent={waiting.urgent} /> : holdsActive && !open && <span aria-hidden className="size-1.5 rounded-full bg-gold" />}
              <ChevronDown size={14} aria-hidden className={cn("shrink-0 text-cream/35 transition-transform duration-200", !open && "-rotate-90")} />
            </button>
            {/* Grid rows 0fr → 1fr animates the open/close without measuring heights. */}
            <div className={cn("grid transition-[grid-template-rows] duration-200 ease-out", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
              <div className="overflow-hidden">
                <ul className="mb-1.5 ml-[18px] mt-0.5 space-y-px border-l border-white/10 pl-2" inert={!open}>
                  {pages(area.items)}
                </ul>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// Shared by the desktop sidebar and the phone's full-screen drawer, so the
// two can't drift apart.
function NavBody({ menu, pathname, openKeys, onToggle, onNavigate, counts }: { menu: MenuGroup[]; pathname: string; openKeys: Set<string>; onToggle: (key: string) => void; onNavigate?: () => void; counts: NavCounts }) {
  const t = useTranslations("admin");
  return (
    <>
      {/* Opens the Ctrl K search (AdminCommandPalette), which finds pages, tasks and records. */}
      <button
        type="button"
        onClick={() => {
          onNavigate?.();
          openAdminPalette();
        }}
        title={`${t("search.label")} (Ctrl K)`}
        aria-keyshortcuts="Control+K Meta+K /"
        className="flex w-full items-center gap-2 rounded-md border border-white/10 bg-white/5 px-2.5 py-2 text-left text-sm text-cream/45 transition-colors hover:border-gold/50 hover:text-cream/80"
      >
        <Search size={14} aria-hidden /> <span className="truncate">{t("search.placeholder")}</span>
      </button>
      <Link
        href="/admin/menu"
        onClick={onNavigate}
        className={cn("mt-2 flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] transition-colors hover:bg-white/5 hover:text-cream", pathname === "/admin/menu" ? "bg-white/10 text-cream" : "text-cream/75")}
      >
        <LayoutGrid size={16} aria-hidden className="text-gold" /> {t("sidebar.browse")}
      </Link>
      <div className="my-3 border-t border-white/10" />
      <NavTree menu={menu} pathname={pathname} openKeys={openKeys} onToggle={onToggle} onNavigate={onNavigate} counts={counts} />
    </>
  );
}

function Footer({ user, language, onNavigate }: { user: SidebarUser; language: Language; onNavigate?: () => void }) {
  const t = useTranslations("admin.sidebar");
  return (
    <div className="space-y-3 border-t border-white/10 pt-4">
      <AdminLanguageSelect {...language} />
      <div className="flex items-center gap-2.5 rounded-lg bg-white/5 px-2.5 py-2">
        <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gold/90 font-serif text-sm font-semibold text-night">
          {(user.name.trim()[0] ?? "?").toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] text-cream">{user.name}</p>
          <p className="text-[11px] uppercase tracking-wide text-cream/40">{user.role}</p>
        </div>
        <Link href="/" onClick={onNavigate} title={t("backToStore")} aria-label={t("backToStore")} className="rounded p-1.5 text-cream/45 transition-colors hover:bg-white/10 hover:text-cream">
          <ExternalLink size={15} />
        </Link>
        <form action={signOutAction}>
          <FormBusy />
          <button type="submit" title={t("signOut")} aria-label={t("signOut")} className="rounded p-1.5 text-cream/45 transition-colors hover:bg-white/10 hover:text-cream">
            <LogOut size={15} />
          </button>
        </form>
      </div>
    </div>
  );
}

function Logo({ children, compact = false }: { children: ReactNode; compact?: boolean }) {
  return (
    <Link href="/admin" className={cn("flex items-center gap-2.5 font-serif text-xl text-cream", compact ? "justify-center" : "px-1")}>
      <span aria-hidden className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-gold to-gold-deep font-serif text-lg font-semibold text-night shadow-sm">R</span>
      {!compact && <span className="truncate">{children}</span>}
    </Link>
  );
}

export function AdminSidebar({
  role,
  staffPermissions = [],
  language,
  user,
  hidden: startHidden = false,
  openAreas,
  counts: startCounts = NO_COUNTS,
}: {
  role: string;
  staffPermissions?: string[];
  language: Language;
  user: SidebarUser;
  hidden?: boolean;
  /** The areas left open last time, or null when there's no record yet. */
  openAreas: string[] | null;
  /** What's waiting, per page, as the page was drawn; fetched again as the admin moves around. */
  counts?: NavCounts;
}) {
  const t = useTranslations("admin.sidebar");
  const tGroups = useTranslations("admin.menu.groups");
  const pathname = usePathname();
  const menu = menuFor(role, staffPermissions);
  const [open, setOpen] = useState(false);
  // Folded down to icons for more room; a cookie keeps the choice, so the
  // server draws the page the same way next time.
  const [hidden, setHidden] = useState(startHidden);
  function toggleHidden() {
    const next = !hidden;
    setHidden(next);
    setCookie(ADMIN_NAV_COOKIE, next ? "hidden" : "shown");
  }

  // Open areas: the ones left open last time, and always the one holding
  // the page you're on (opened again when you arrive at a page elsewhere).
  const activeArea = () => menuLocate(menu, pathname)?.trail[0]?.key;
  const [openKeys, setOpenKeys] = useState(() => {
    const keys = new Set(openAreas ?? []);
    const here = activeArea();
    if (here) keys.add(here);
    return keys;
  });
  function toggleArea(key: string) {
    const next = new Set(openKeys);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setOpenKeys(next);
    setCookie(ADMIN_NAV_OPEN_COOKIE, [...next].join(","));
  }

  // Close the drawer, and open the area you've arrived in, on navigation.
  // Adjusted during render (React's documented pattern for "reset state
  // when a prop changes") rather than in an effect, which would set state
  // synchronously right after the first render and trigger an extra one.
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    if (open) setOpen(false);
    const here = activeArea();
    if (here && !openKeys.has(here)) setOpenKeys(new Set([...openKeys, here]));
  }

  // Counts again on arriving at another page, and every minute while the tab is in view.
  const [counts, setCounts] = useState<NavCounts>(startCounts);
  // The layout sends fresh counts whenever the page is refreshed — after an
  // action such as marking an order delivered — so take them straight away
  // rather than waiting for the next page or the next minute. (Adjusting
  // state while rendering, as React suggests for "reset when a prop changes".)
  const [seenCounts, setSeenCounts] = useState(startCounts);
  if (startCounts !== seenCounts) {
    setSeenCounts(startCounts);
    setCounts(startCounts);
  }
  const firstPath = useRef(pathname);
  useEffect(() => {
    let live = true;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      navCountsAction()
        .then((next) => {
          if (live) setCounts(next);
        })
        .catch(() => {
          // Keep the last counts; the next tick tries again.
        });
    };
    if (pathname !== firstPath.current) refresh();
    const timer = setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  const activeKey = menuLocate(menu, pathname)?.trail[0]?.key;

  return (
    <>
      {/* Phone top bar: below lg the navigation lives behind this bar's toggle. */}
      <div className="sticky top-0 z-40 flex items-center justify-between border-b border-white/10 bg-night px-4 py-3 print:hidden lg:hidden">
        <Logo>{t("title")}</Logo>
        <div className="flex items-center gap-4">
          <button type="button" onClick={openAdminPalette} aria-label={t("search")} className="text-cream/80">
            <Search size={20} />
          </button>
          <button type="button" onClick={() => setOpen((v) => !v)} aria-label={t("toggleMenu")} className="relative text-cream">
            {open ? <X size={22} /> : <Menu size={22} />}
            {!open && Object.values(counts).some((c) => c.urgent) && <span aria-hidden className="absolute -right-1 -top-1 size-2.5 rounded-full bg-amber-400 ring-2 ring-night" />}
          </button>
        </div>
      </div>

      {open && (
        // flex h-dvh flex-col + overflow-hidden on this outer box, with
        // overflow-y-auto on a separate inner region: scrolling a
        // position:fixed element by its own overflow silently does nothing
        // on iOS Safari (Navbar.tsx's mobile menu solves it the same way).
        <div className="fixed inset-0 z-50 flex h-dvh flex-col overflow-hidden bg-night text-cream/80 lg:hidden">
          <div className="flex shrink-0 items-center justify-between px-5 py-5">
            <Logo>{t("title")}</Logo>
            <button type="button" onClick={() => setOpen(false)} aria-label={t("closeMenu")} className="text-cream">
              <X size={22} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-4 pb-4">
            <NavBody menu={menu} pathname={pathname} openKeys={openKeys} onToggle={toggleArea} onNavigate={() => setOpen(false)} counts={counts} />
          </div>
          <div className="shrink-0 px-4 pb-6">
            <Footer user={user} language={language} onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}

      {/* Desktop, lg+: sticky at full height, the list scrolling on its own
          between the logo and the account box, so both stay in reach. */}
      {hidden ? (
        <nav aria-label={t("title")} className="hidden w-[68px] shrink-0 flex-col items-center gap-1 border-r border-white/10 bg-night py-5 print:hidden lg:sticky lg:top-0 lg:flex lg:h-screen">
          <Logo compact>{t("title")}</Logo>
          <button type="button" onClick={toggleHidden} aria-label={t("showMenu")} title={t("showMenu")} className="mt-3 rounded-md p-2 text-cream/55 transition-colors hover:bg-white/10 hover:text-cream">
            <PanelLeftOpen size={18} />
          </button>
          <button type="button" onClick={openAdminPalette} aria-label={t("search")} title={`${t("search")} (Ctrl K)`} className="rounded-md p-2 text-cream/55 transition-colors hover:bg-white/10 hover:text-cream">
            <Search size={18} />
          </button>
          <div className="my-2 w-8 border-t border-white/10" />
          <div className="flex flex-1 flex-col items-center gap-1 overflow-y-auto">
            <Link href="/admin/menu" title={t("browse")} aria-label={t("browse")} className={cn("rounded-md p-2 transition-colors hover:bg-white/10", pathname === "/admin/menu" ? "bg-white/10 text-gold" : "text-gold/80")}>
              <LayoutGrid size={18} />
            </Link>
            {menu.map((area) => {
              const Icon = MENU_ICONS[area.key];
              const active = area.key === activeKey;
              const waiting = areaCount(area, counts);
              return (
                <Link
                  key={area.key}
                  href={`/admin/menu?${new URLSearchParams({ at: area.key })}`}
                  title={tGroups(area.key)}
                  aria-label={tGroups(area.key)}
                  className={cn("relative rounded-md p-2 transition-colors hover:bg-white/10 hover:text-cream", active ? "bg-white/10 text-gold" : "text-cream/55")}
                >
                  <Icon size={18} />
                  {waiting.count > 0 && <CountBadge count={waiting.count} urgent={waiting.urgent} className="absolute -right-1.5 -top-1 min-w-4 px-1 text-[9px] leading-3.5" />}
                </Link>
              );
            })}
          </div>
          <form action={signOutAction}>
            <FormBusy />
            <button type="submit" title={t("signOut")} aria-label={t("signOut")} className="rounded-md p-2 text-cream/45 transition-colors hover:bg-white/10 hover:text-cream">
              <LogOut size={17} />
            </button>
          </form>
        </nav>
      ) : (
        <nav aria-label={t("title")} className="hidden w-64 shrink-0 flex-col border-r border-white/10 bg-night text-cream/80 print:hidden lg:sticky lg:top-0 lg:flex lg:h-screen">
          <div className="flex shrink-0 items-center justify-between gap-2 px-4 pb-4 pt-5">
            <Logo>{t("title")}</Logo>
            <button type="button" onClick={toggleHidden} aria-label={t("hideMenu")} title={t("hideMenu")} className="rounded p-1 text-cream/45 transition-colors hover:bg-white/10 hover:text-cream">
              <PanelLeftClose size={18} />
            </button>
          </div>
          <div className="admin-nav-scroll flex-1 overflow-y-auto px-3 pb-4">
            <NavBody menu={menu} pathname={pathname} openKeys={openKeys} onToggle={toggleArea} counts={counts} />
          </div>
          <div className="shrink-0 px-3 pb-4">
            <Footer user={user} language={language} />
          </div>
        </nav>
      )}
    </>
  );
}
