import { ADMIN_MENU, menuLeaves } from "@/lib/admin-menu";

// Admin lists remember their filters, search and page for the rest of the
// browser tab's life: set Orders to "Paid", open one, go to Gemstones, come
// back through the sidebar, and Orders is still on "Paid". Opening a list's
// own bare address while already on it (the "All" pill, or its sidebar link
// clicked again) clears what was remembered.

const STORAGE_KEY = "admin-filters";

/** The menu's pages: the only addresses whose filters are remembered. */
const LIST_PAGES: ReadonlySet<string> = new Set(
  menuLeaves(ADMIN_MENU)
    .filter((n) => n.kind === "page" && n.href !== "/admin")
    .map((n) => n.href),
);

export function isRememberedList(pathname: string): boolean {
  return LIST_PAGES.has(pathname);
}

function read(): Record<string, string> {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function write(map: Record<string, string>): void {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Storage full or blocked: lists just won't remember.
  }
}

/** Notes a list page's current query ("?status=PAID&page=2"), or forgets it when empty. */
export function rememberFilters(pathname: string, search: string): void {
  if (!isRememberedList(pathname)) return;
  const map = read();
  const query = search.startsWith("?") ? search.slice(1) : search;
  if (query) map[pathname] = query;
  else delete map[pathname];
  write(map);
}

/**
 * The address to open for a link: a bare list address gets back the filters
 * it last had, unless we are already on that list. Anything else — an
 * address with its own query or #, another site — is returned unchanged.
 */
export function withSavedFilters(href: string, currentPathname: string): string {
  if (typeof window === "undefined") return href;
  if (href.includes("?") || href.includes("#")) return href;
  if (!isRememberedList(href) || href === currentPathname) return href;
  const saved = read()[href];
  return saved ? `${href}?${saved}` : href;
}
