"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronDown, ChevronRight, ExternalLink, Home, LayoutGrid, Plus, Search } from "lucide-react";
import { openAdminPalette } from "@/components/admin/AdminCommandPalette";
import { cn } from "@/lib/utils";
import { navKey } from "@/lib/staff-permissions";
import { menuFor, menuLeaves, menuLocate, type MenuTask } from "@/lib/admin-menu";
import { MENU_ICONS } from "@/components/admin/admin-menu-icons";

/**
 * The strip above every admin page: where you are (area › part › page, each
 * a step back), a New menu with the quick tasks you're allowed, and the way
 * to the shop. It replaces the old "Back to dashboard" links.
 */
export function AdminTopBar({ role, staffPermissions = [] }: { role: string; staffPermissions?: string[] }) {
  const t = useTranslations("admin");
  const pathname = usePathname();
  const menu = menuFor(role, staffPermissions);
  const here = menuLocate(menu, pathname);
  const tasks = menuLeaves(menu).filter((n): n is MenuTask => n.kind === "task");
  const hasDashboard = menuLeaves(menu).some((n) => n.href === "/admin");
  const pageLabel = (href: string) => (t.has(`nav.${navKey(href)}`) ? t(`nav.${navKey(href)}` as "nav.dashboard") : href);
  const atPage = here && pathname === here.page.href;

  const crumbs: { href?: string; label: string }[] = [];
  if (pathname === "/admin/menu") crumbs.push({ label: t("menu.title") });
  else if (here && here.page.href !== "/admin") {
    here.trail.forEach((g, i) =>
      crumbs.push({ href: `/admin/menu?${new URLSearchParams({ at: here.trail.slice(0, i + 1).map((x) => x.key).join(".") })}`, label: t(`menu.groups.${g.key}` as "menu.groups.sales") })
    );
    crumbs.push({ href: atPage ? undefined : here.page.href, label: pageLabel(here.page.href) });
  }
  const AreaIcon = here?.trail[0] ? MENU_ICONS[here.trail[0].key] : null;

  return (
    <div className="z-30 flex min-h-14 items-center gap-3 border-b border-border-subtle bg-white/80 px-4 py-2 backdrop-blur supports-[backdrop-filter]:bg-white/65 print:hidden sm:px-6 lg:sticky lg:top-0 lg:px-8">
      <nav aria-label={t("topbar.trail")} className="min-w-0 flex-1">
        <ol className="flex min-w-0 items-center gap-1 text-sm">
          <li className="shrink-0">
            <Link
              href={hasDashboard ? "/admin" : "/admin/menu"}
              aria-label={hasDashboard ? pageLabel("/admin") : t("menu.title")}
              title={hasDashboard ? pageLabel("/admin") : t("menu.title")}
              className={cn("flex items-center gap-1.5 rounded-md px-1.5 py-1 transition-colors hover:bg-charcoal/5 hover:text-charcoal", pathname === "/admin" ? "font-medium text-charcoal" : "text-charcoal/55")}
            >
              {hasDashboard ? <Home size={15} aria-hidden /> : <LayoutGrid size={15} aria-hidden />}
              {pathname === "/admin" && <span>{pageLabel("/admin")}</span>}
            </Link>
          </li>
          {crumbs.map((c, i) => (
            <li key={i} className={cn("flex min-w-0 items-center gap-1", i < crumbs.length - 1 && "hidden sm:flex")}>
              <ChevronRight size={14} aria-hidden className="shrink-0 text-charcoal/30" />
              {c.href ? (
                <Link href={c.href} className="flex min-w-0 items-center gap-1.5 truncate rounded-md px-1.5 py-1 text-charcoal/55 transition-colors hover:bg-charcoal/5 hover:text-charcoal">
                  {i === 0 && AreaIcon && <AreaIcon size={14} aria-hidden className="shrink-0 text-gold-deep" />}
                  <span className="truncate">{c.label}</span>
                </Link>
              ) : (
                <span aria-current="page" className="flex min-w-0 items-center gap-1.5 truncate px-1.5 py-1 font-medium text-charcoal">
                  {i === 0 && AreaIcon && <AreaIcon size={14} aria-hidden className="shrink-0 text-gold-deep" />}
                  <span className="truncate">{c.label}</span>
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>

      <button
        type="button"
        onClick={openAdminPalette}
        title={`${t("search.label")} (Ctrl K)`}
        className="hidden min-w-44 items-center gap-2 rounded-md border border-border-subtle bg-white px-2.5 py-1.5 text-xs text-charcoal/50 shadow-sm transition-colors hover:border-gold hover:text-charcoal md:flex"
      >
        <Search size={13} aria-hidden /> <span className="flex-1 truncate text-left">{t("search.placeholder")}</span>
      </button>
      {tasks.length > 0 && <NewMenu tasks={tasks} />}
      <Link
        href="/"
        title={t("topbar.viewStore")}
        className="hidden items-center gap-1.5 rounded-md border border-border-subtle bg-white px-2.5 py-1.5 text-xs text-charcoal/70 shadow-sm transition-colors hover:border-gold hover:text-charcoal sm:flex"
      >
        <ExternalLink size={13} aria-hidden /> {t("topbar.viewStore")}
      </Link>
    </div>
  );
}

function NewMenu({ tasks }: { tasks: MenuTask[] }) {
  const t = useTranslations("admin");
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // Closes on a click elsewhere or Escape, and when a page opens.
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    if (open) setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={box} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-1.5 rounded-md bg-gold px-3 py-1.5 text-xs font-medium text-night shadow-sm transition-colors hover:bg-gold-soft"
      >
        <Plus size={14} aria-hidden /> {t("topbar.new")}
        <ChevronDown size={13} aria-hidden className={cn("transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div role="menu" className="admin-pop absolute right-0 top-full z-40 mt-2 w-64 overflow-hidden rounded-xl border border-border-subtle bg-white py-1.5 shadow-xl shadow-charcoal/10">
          {tasks.map((task) => (
            <Link
              key={task.href + task.task}
              role="menuitem"
              href={task.href}
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-charcoal/80 transition-colors hover:bg-ivory-soft hover:text-charcoal"
            >
              <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-md bg-gold/15 text-gold-deep">
                <Plus size={13} />
              </span>
              {t(`search.tasks.${task.task}` as "search.tasks.addGem")}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
