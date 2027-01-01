// Edge-safe (no Prisma/auth imports) — proxy.ts uses this too.

export const STAFF_AREAS = ["dashboard", "orders", "promoterOrders", "catalog", "priceList", "content", "requests", "messages", "reviews", "export"] as const;
export type StaffArea = (typeof STAFF_AREAS)[number];

export const STAFF_AREA_LABELS: Record<StaffArea, { label: string; short: string; description: string }> = {
  dashboard: { label: "Dashboard & analytics", short: "Dashboard", description: "See the dashboard and the revenue and order analytics for their store(s). Profit, cost prices, points, referrals and other business-wide figures stay admin-only." },
  orders: { label: "Orders", short: "Orders", description: "Mark bank transfers paid, add tracking, revert a payment, chat on an order." },
  promoterOrders: { label: "Their own promoter orders", short: "Own orders", description: "The Orders page, showing only the orders credited to them as a sales promoter. Has no effect with Orders on, which shows every order." },
  catalog: { label: "Gems & Jewelry", short: "Gems & Jewelry", description: "Add and edit listings, photos, stock and visibility, put items in collections and set their order. No deleting, featuring, cost price, or price changes on existing items." },
  priceList: { label: "Price list (view only)", short: "Price list", description: "See every gem and jewelry listing of their store(s) with its retail and reference price. Nothing can be changed, and cost prices are never shown." },
  content: { label: "Home & About pages, social profiles & reviews", short: "Home, About & Social", description: "Edit the text, images and slideshow on the home page (limited to their store) and the About page, and add, edit or hide their store's social profiles and social reviews (not delete). Not promotions, payment instructions, page visibility or pricing." },
  requests: { label: "Messages, quotes & sourcing", short: "Messages & requests", description: "Reply to chats, work quote and sourcing requests, and keep the external buyers, their requests and share links. These have no store, so they aren't limited by market." },
  messages: { label: "Customer messages", short: "Messages", description: "Read and reply to customer chats from the Messages inbox. Not the quote, sourcing or external-buyer pages themselves." },
  reviews: { label: "Review moderation", short: "Reviews", description: "Approve or reject customer reviews." },
  export: { label: "Export intelligence", short: "Export", description: "Use the export dashboard and profit check, and keep its duty, VAT, price and fare data up to date. Shows item cost prices for the profit check." },
};

const AREA_PATHS: Record<StaffArea, string[]> = {
  // The dashboard itself is the bare /admin page — matched exactly in
  // staffAreaForPath, since as a prefix it would swallow every admin page.
  dashboard: ["/admin/analytics"],
  orders: ["/admin/orders"],
  promoterOrders: ["/admin/orders"],
  catalog: ["/admin/gems", "/admin/jewelry", "/admin/collection-order"],
  priceList: ["/admin/price-list"],
  content: ["/admin/content"],
  requests: ["/admin/messages", "/admin/quotes", "/admin/sourcing", "/admin/external-buyers", "/admin/support", "/admin/design-studio"],
  messages: ["/admin/messages", "/admin/support"],
  reviews: ["/admin/reviews"],
  export: ["/admin/export"],
};

// Sub-pages of an allowed prefix that stay admin-only regardless.
const ADMIN_ONLY_PATTERNS = [/^\/admin\/orders\/manual(\/|$)/, /^\/admin\/sourcing\/[^/]+\/build-order(\/|$)/];

export function parseStaffPermissions(value: unknown): StaffArea[] {
  if (!Array.isArray(value)) return [];
  return STAFF_AREAS.filter((area) => value.includes(area));
}

export function staffAreaForPath(pathname: string): StaffArea | null {
  if (pathname === "/admin") return "dashboard";
  if (ADMIN_ONLY_PATTERNS.some((re) => re.test(pathname))) return null;
  for (const area of STAFF_AREAS) {
    if (AREA_PATHS[area].some((p) => pathname === p || pathname.startsWith(p + "/"))) return area;
  }
  return null;
}

/** Every area that opens this page (Orders and own promoter orders share one). */
export function staffAreasForPath(pathname: string): StaffArea[] {
  if (pathname === "/admin") return ["dashboard"];
  if (ADMIN_ONLY_PATTERNS.some((re) => re.test(pathname))) return [];
  return STAFF_AREAS.filter((area) => AREA_PATHS[area].some((p) => pathname === p || pathname.startsWith(p + "/")));
}

export function staffCanAccessPath(permissions: readonly string[], pathname: string): boolean {
  // The tile menu lists only what they may open, so anyone with an area can use it.
  if (pathname === "/admin/menu") return permissions.length > 0;
  return staffAreasForPath(pathname).some((area) => permissions.includes(area));
}

export function firstStaffPath(permissions: readonly string[]): string | null {
  for (const area of STAFF_AREAS) {
    if (!permissions.includes(area)) continue;
    return area === "dashboard" ? "/admin" : AREA_PATHS[area][0];
  }
  return null;
}

/** A menu entry's key under admin.nav in messages/*.json: its address after /admin. */
export function navKey(href: string): string {
  return href === "/admin" ? "dashboard" : href.slice("/admin/".length).replaceAll("/", "_");
}

/** The export dashboard's pages — the admin sidebar's Export section, and a STAFF member's with the export area. */
export const EXPORT_LINKS = [
  { href: "/admin/export", label: "Export Overview", exact: true },
  { href: "/admin/export/profit", label: "Profit Check" },
  { href: "/admin/export/data", label: "Export Data" },
];

export function staffNavLinks(permissions: readonly string[]): { href: string; label: string; exact?: boolean }[] {
  const links: { href: string; label: string; exact?: boolean }[] = [];
  if (permissions.includes("dashboard")) {
    links.push({ href: "/admin", label: "Dashboard", exact: true }, { href: "/admin/analytics", label: "Analytics" });
  }
  if (permissions.includes("orders") || permissions.includes("promoterOrders")) links.push({ href: "/admin/orders", label: "Orders" });
  if (permissions.includes("catalog")) {
    links.push({ href: "/admin/gems", label: "Gemstones" }, { href: "/admin/jewelry", label: "Jewelry" }, { href: "/admin/collection-order", label: "Collection Order" });
  }
  if (permissions.includes("priceList")) links.push({ href: "/admin/price-list", label: "Price List" });
  if (permissions.includes("content")) {
    links.push({ href: "/admin/content/home", label: "Home Page" }, { href: "/admin/content/about", label: "About Page" }, { href: "/admin/content/social", label: "Social Profiles" }, { href: "/admin/content/social-reviews", label: "Social Reviews" });
  }
  if (permissions.includes("requests")) {
    links.push(
      { href: "/admin/messages", label: "Messages" },
      { href: "/admin/quotes", label: "Quote Requests" },
      { href: "/admin/sourcing", label: "Sourcing Requests" },
      { href: "/admin/external-buyers", label: "External Buyers" },
      { href: "/admin/design-studio", label: "Design Studio" },
    );
  }
  if (permissions.includes("messages") && !permissions.includes("requests")) links.push({ href: "/admin/messages", label: "Messages" });
  if (permissions.includes("reviews")) links.push({ href: "/admin/reviews", label: "Reviews" });
  if (permissions.includes("export")) links.push(...EXPORT_LINKS);
  return links;
}
