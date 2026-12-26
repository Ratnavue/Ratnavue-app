import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import {
  Archive, BarChart3, BookOpen, Boxes, ChevronRight, Database, FileText, Gem, Gift, Globe, LayoutGrid, Plus, Settings, Ship, ShoppingBag, Users, Wallet,
  type LucideIcon,
} from "lucide-react";
import { auth } from "@/lib/auth";
import { menuCount, menuFor, menuTrail, type MenuIcon, type MenuNode } from "@/lib/admin-menu";
import { navKey } from "@/lib/staff-permissions";

export const metadata = { title: "Menu" };

const ICONS: Record<MenuIcon, LucideIcon> = {
  insights: BarChart3,
  sales: ShoppingBag,
  catalog: Gem,
  customers: Users,
  business: BookOpen,
  money: Wallet,
  stock: Boxes,
  records: Archive,
  masterData: Database,
  website: Globe,
  rewards: Gift,
  export: Ship,
  settings: Settings,
};

const TILE = "group flex min-h-28 flex-col justify-between gap-3 rounded-xl border p-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold";

/**
 * Every admin feature as tiles, one level at a time, the way a till's menu
 * works: pick an area, then (for the bigger ones) a part of it, then the
 * page or task. The level shown is ?at=area.part, so Back steps out.
 */
export default async function AdminMenuPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const at = typeof sp.at === "string" ? sp.at : "";
  const session = await auth();
  const menu = menuFor(session?.user.role ?? "", session?.user.staffPermissions ?? []);
  const trail = menuTrail(menu, at);
  if (!trail) notFound();
  const [t, tAdmin] = await Promise.all([getTranslations("admin.menu"), getTranslations("admin")]);

  const items: MenuNode[] = trail.length ? trail[trail.length - 1].items : menu;
  const pathTo = (depth: number) => trail.slice(0, depth).map((g) => g.key).join(".");
  const href = (path: string) => (path ? `/admin/menu?${new URLSearchParams({ at: path })}` : "/admin/menu");
  const pageLabel = (target: string) => (tAdmin.has(`nav.${navKey(target)}`) ? tAdmin(`nav.${navKey(target)}` as "nav.dashboard") : target);
  const groups = items.filter((n) => n.kind === "group");
  const pages = items.filter((n) => n.kind === "page");
  const tasks = items.filter((n) => n.kind === "task");

  return (
    <div className="mx-auto max-w-5xl">
      <nav aria-label={t("trail")} className="flex flex-wrap items-center gap-1 text-sm text-charcoal/65">
        <Link href="/admin/menu" className="inline-flex items-center gap-1.5 rounded px-1 py-0.5 hover:text-charcoal">
          <LayoutGrid size={14} aria-hidden /> {t("title")}
        </Link>
        {trail.map((g, i) => (
          <span key={g.key} className="inline-flex items-center gap-1">
            <ChevronRight size={14} aria-hidden className="text-charcoal/40" />
            {i === trail.length - 1 ? (
              <span aria-current="page" className="px-1 text-charcoal">{t(`groups.${g.key}`)}</span>
            ) : (
              <Link href={href(pathTo(i + 1))} className="rounded px-1 py-0.5 hover:text-charcoal">{t(`groups.${g.key}`)}</Link>
            )}
          </span>
        ))}
      </nav>
      <h1 className="mt-2 font-serif text-3xl text-charcoal">{trail.length ? t(`groups.${trail[trail.length - 1].key}`) : t("title")}</h1>
      {!trail.length && <p className="mt-1 text-sm text-charcoal/65">{t("intro")}</p>}

      {groups.length > 0 && (
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {groups.map((g) => {
            const Icon = ICONS[g.key];
            return (
              <li key={g.key}>
                <Link href={href([pathTo(trail.length), g.key].filter(Boolean).join("."))} className={`${TILE} border-border-subtle bg-surface hover:border-gold`}>
                  <span className="flex items-start justify-between">
                    <Icon size={28} strokeWidth={1.5} aria-hidden className="text-gold-deep" />
                    <ChevronRight size={18} aria-hidden className="text-charcoal/35 transition-transform group-hover:translate-x-0.5" />
                  </span>
                  <span>
                    <span className="block text-base text-charcoal">{t(`groups.${g.key}`)}</span>
                    <span className="block text-xs text-charcoal/60">{t("count", { count: menuCount(g) })}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {pages.length > 0 && (
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {pages.map((p) => (
            <li key={p.href}>
              <Link href={p.href} className={`${TILE} border-border-subtle bg-surface hover:border-gold`}>
                <FileText size={22} strokeWidth={1.5} aria-hidden className="text-charcoal/45" />
                <span className="text-base text-charcoal">{pageLabel(p.href)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {tasks.length > 0 && (
        <>
          <h2 className="mt-8 text-xs uppercase tracking-wide text-charcoal/60">{t("tasks")}</h2>
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {tasks.map((task) => (
              <li key={task.task}>
                <Link href={task.href} className={`${TILE} border-gold/40 bg-gold/5 hover:border-gold`}>
                  <Plus size={22} strokeWidth={1.5} aria-hidden className="text-gold-deep" />
                  <span className="text-base text-charcoal">{tAdmin(`search.tasks.${task.task}` as "search.tasks.addGem")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
