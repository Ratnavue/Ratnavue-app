import { staffCanAccessPath } from "@/lib/staff-permissions";

/**
 * The admin's features as a tree, like a till's menu: an area, sometimes a
 * part of it, then the page or task. /admin/menu shows one level at a time
 * as tiles. Pages are named by their admin.nav key, tasks by their
 * admin.search.tasks key, areas by admin.menu.groups.
 */
export type MenuIcon =
  | "sales" | "catalog" | "customers" | "business" | "money" | "stock" | "records"
  | "masterData" | "website" | "rewards" | "export" | "settings" | "insights";

export interface MenuPage { kind: "page"; href: string }
export interface MenuTask { kind: "task"; href: string; task: string; adminOnly?: boolean }
export interface MenuGroup { kind: "group"; key: MenuIcon; items: MenuNode[] }
export type MenuNode = MenuPage | MenuTask | MenuGroup;

const page = (path: string): MenuPage => ({ kind: "page", href: path ? `/admin/${path}` : "/admin" });
const task = (path: string, key: string, adminOnly = false): MenuTask => ({ kind: "task", href: `/admin/${path}`, task: key, adminOnly });
const group = (key: MenuIcon, items: MenuNode[]): MenuGroup => ({ kind: "group", key, items });

export const ADMIN_MENU: MenuGroup[] = [
  group("insights", [page(""), page("analytics")]),
  group("sales", [
    page("orders"), page("sales"), page("carts"), page("invoices"), page("auctions"), page("discount-codes"), page("bundles"), page("sales-referrals"),
    task("orders/manual/new", "manualSale", true), task("auctions/new", "newAuction", true),
  ]),
  group("catalog", [
    page("gems"), page("jewelry"), page("collection-order"), page("media"), page("design-studio"),
    group("masterData", ["minerals", "cuts", "clarity", "specialties", "treatments", "origins", "certification-labs"].map((p) => page(`master-data/${p}`))),
    task("gems/new", "addGem"), task("jewelry/new", "addJewelry"),
  ]),
  group("customers", [
    page("messages"), page("quotes"), page("sourcing"), page("external-buyers"), page("customers"), page("wholesale-applications"), page("business-accounts"), page("reviews"),
    task("external-buyers", "sourcingRequest"),
  ]),
  group("business", [
    group("money", [page("quick"), page("ledger"), page("expenses"), page("owed"), page("taxes"), page("expense-types"), task("ledger/new", "ledgerSale", true)]),
    group("stock", [page("lots"), page("stones-out"), page("stock-report"), page("suppliers"), page("makers"), page("making-costs")]),
    group("records", [page("customers/manual"), page("documents"), page("business-profile"), page("thank-you-cards"), page("backup"), page("activity"), page("recycle-bin")]),
  ]),
  group("website", [page("content/home"), page("content/about"), page("content/social"), page("content/social-reviews"), page("promotions"), page("site-looks"), page("alt-collections"), page("translations")]),
  group("rewards", [page("loyalty-settings"), page("referrals")]),
  group("export", [page("export"), page("export/profit"), page("export/data")]),
  group("settings", [page("commerce-settings"), page("shipping-zones"), page("site-status"), page("staff")]),
];

/** The menu as this person may see it: a staff member's areas only, with empty areas dropped. */
export function menuFor(role: string, permissions: readonly string[]): MenuGroup[] {
  if (role !== "STAFF") return ADMIN_MENU;
  const keep = (node: MenuNode): MenuNode | null => {
    if (node.kind === "group") {
      const items = node.items.map(keep).filter((n): n is MenuNode => n !== null);
      return items.length ? { ...node, items } : null;
    }
    if (node.kind === "task" && node.adminOnly) return null;
    return staffCanAccessPath(permissions, node.href) ? node : null;
  };
  return ADMIN_MENU.map(keep).filter((n): n is MenuGroup => n !== null);
}

/** The groups along a path like "business.money", or null when it leads nowhere. */
export function menuTrail(menu: MenuGroup[], at: string): MenuGroup[] | null {
  const trail: MenuGroup[] = [];
  let level: MenuNode[] = menu;
  for (const key of at.split(".").filter(Boolean)) {
    const next = level.find((n): n is MenuGroup => n.kind === "group" && n.key === key);
    if (!next) return null;
    trail.push(next);
    level = next.items;
  }
  return trail;
}

/** How many pages and tasks sit under a group, at any depth. */
export function menuCount(node: MenuGroup): number {
  return node.items.reduce((n, item) => n + (item.kind === "group" ? menuCount(item) : 1), 0);
}
