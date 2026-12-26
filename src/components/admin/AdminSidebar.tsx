"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { LayoutGrid, LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { signOutAction } from "@/actions/auth";
import { cn } from "@/lib/utils";
import { EXPORT_LINKS, navKey, staffCanAccessPath, staffNavLinks } from "@/lib/staff-permissions";
import { FormBusy } from "@/components/layout/BusyOverlay";
import { AdminLanguageSelect } from "@/components/admin/AdminLanguageSelect";
import { AdminNavSearch } from "@/components/admin/AdminNavSearch";
import type { NavEntry } from "@/lib/admin-nav-search";

/** Whether the desktop sidebar is put away ("hidden") — read by admin/layout.tsx. */
export const ADMIN_NAV_COOKIE = "admin-nav";

interface Language {
  locale: string;
  customLocales: { code: string; nativeName: string }[];
}

const NAV = [
  { href: "/admin", label: "Dashboard", exact: true },
  { href: "/admin/analytics", label: "Analytics" },
  { href: "/admin/gems", label: "Gemstones" },
  { href: "/admin/jewelry", label: "Jewelry" },
  { href: "/admin/media", label: "Media" },
  { href: "/admin/messages", label: "Messages" },
  { href: "/admin/quotes", label: "Quote Requests" },
  { href: "/admin/sourcing", label: "Sourcing Requests" },
  { href: "/admin/external-buyers", label: "External Buyers" },
  { href: "/admin/design-studio", label: "Design Studio" },
  { href: "/admin/carts", label: "Submitted Carts" },
  { href: "/admin/discount-codes", label: "Discount Codes" },
  { href: "/admin/bundles", label: "Bundles" },
  { href: "/admin/reviews", label: "Reviews" },
  { href: "/admin/auctions", label: "Auctions" },
  { href: "/admin/invoices", label: "Invoices" },
  { href: "/admin/customers", label: "Customers" },
  { href: "/admin/staff", label: "Staff Accounts" },
  { href: "/admin/wholesale-applications", label: "Wholesale Applications" },
  { href: "/admin/sales", label: "Sales" },
  { href: "/admin/orders", label: "Retail Orders" },
  { href: "/admin/commerce-settings", label: "Commerce Settings" },
  { href: "/admin/site-status", label: "Site Status" },
  { href: "/admin/shipping-zones", label: "Shipping Zones" },
  { href: "/admin/translations", label: "Translations" },
  { href: "/admin/sales-referrals", label: "Sales Referrals" },
];

// The private ledger: the business's own books, never shown to customers.
const BUSINESS = [
  { href: "/admin/quick", label: "Quick Actions" },
  { href: "/admin/ledger", label: "Performance & Ledger" },
  { href: "/admin/expenses", label: "Expenses" },
  { href: "/admin/owed", label: "Money Owed" },
  { href: "/admin/lots", label: "Lots" },
  { href: "/admin/stones-out", label: "Stones Out" },
  { href: "/admin/stock-report", label: "Stock Report" },
  { href: "/admin/suppliers", label: "Suppliers" },
  { href: "/admin/makers", label: "Makers & Designers" },
  { href: "/admin/making-costs", label: "Making Costs" },
  { href: "/admin/customers/manual", label: "Manual Customers" },
  { href: "/admin/taxes", label: "Tax Payments" },
  { href: "/admin/expense-types", label: "Cost Types" },
  { href: "/admin/documents", label: "Business Documents" },
  { href: "/admin/business-profile", label: "Business Profile" },
  { href: "/admin/thank-you-cards", label: "Thank-you Cards" },
  { href: "/admin/backup", label: "Backup & Excel" },
  { href: "/admin/activity", label: "Activity" },
  { href: "/admin/recycle-bin", label: "Recycle Bin" },
];

const MASTER_DATA = [
  { href: "/admin/master-data/minerals", label: "Minerals" },
  { href: "/admin/master-data/cuts", label: "Cuts" },
  { href: "/admin/master-data/clarity", label: "Clarity Scale" },
  { href: "/admin/master-data/specialties", label: "Specialities" },
  { href: "/admin/master-data/treatments", label: "Treatments" },
  { href: "/admin/master-data/origins", label: "Origins" },
  { href: "/admin/master-data/certification-labs", label: "Certification Labs" },
];

const PAGE_CONTENT = [
  { href: "/admin/content/home", label: "Home Page" },
  { href: "/admin/content/about", label: "About Page" },
  { href: "/admin/content/social", label: "Social Profiles" },
  { href: "/admin/content/social-reviews", label: "Social Reviews" },
  { href: "/admin/promotions", label: "Seasonal Promotions" },
  { href: "/admin/site-looks", label: "Seasonal Looks & Effects" },
  { href: "/admin/alt-collections", label: "Collections" },
];

const REWARDS = [
  { href: "/admin/loyalty-settings", label: "Loyalty Settings" },
  { href: "/admin/referrals", label: "Referrals" },
  { href: "/admin/business-accounts", label: "Business Accounts" },
];

// Things to do, not just pages to open — found only through the search.
// adminOnly ones never show for staff; the rest show when the staff
// member's areas cover the page.
const TASKS = [
  { href: "/admin/external-buyers", key: "sourcingRequest", english: "Register a buyer's sourcing request" },
  { href: "/admin/orders/manual/new", key: "manualSale", english: "Record a manual sale", adminOnly: true },
  { href: "/admin/gems/new", key: "addGem", english: "Add a gemstone" },
  { href: "/admin/jewelry/new", key: "addJewelry", english: "Add a jewelry piece" },
  { href: "/admin/auctions/new", key: "newAuction", english: "Start an auction", adminOnly: true },
  { href: "/admin/ledger/new", key: "ledgerSale", english: "Record a ledger sale", adminOnly: true },
];

// A STAFF account only sees the areas an admin switched on for them (see
// lib/staff-permissions.ts) — proxy.ts/admin/layout.tsx and every action do
// the real enforcement; this is just what they're shown.

// Shared by both the always-visible desktop sidebar and the mobile
// full-screen drawer, so the two link lists can't drift apart.
function NavLinks({ pathname, onNavigate, role, staffPermissions, language, shortcut }: { pathname: string; onNavigate?: () => void; role: string; staffPermissions: string[]; language: Language; shortcut?: boolean }) {
  const t = useTranslations("admin");
  const [query, setQuery] = useState("");
  // An entry added without a translation yet shows its English label.
  const label = (item: { href: string; label: string }) => (t.has(`nav.${navKey(item.href)}`) ? t(`nav.${navKey(item.href)}` as "nav.dashboard") : item.label);
  const isActive = (href: string, exact?: boolean) => (exact ? pathname === href : pathname.startsWith(href));

  function section(items: typeof NAV) {
    return items.map((item) => (
      <Link
        key={item.href}
        href={item.href}
        onClick={onNavigate}
        className={cn(
          "block rounded-md px-3 py-2 text-sm transition-colors hover:bg-white/10 hover:text-cream",
          isActive(item.href, item.exact) && "bg-white/10 text-cream"
        )}
      >
        {label(item)}
      </Link>
    ));
  }

  const isStaff = role === "STAFF";
  const groups: [string | undefined, { href: string; label: string }[]][] = isStaff
    ? [[undefined, staffNavLinks(staffPermissions)]]
    : [
        [undefined, NAV],
        [t("sidebar.myBusiness"), BUSINESS],
        [t("sidebar.export"), EXPORT_LINKS],
        [t("sidebar.masterData"), MASTER_DATA],
        [t("sidebar.cms"), PAGE_CONTENT],
        [t("sidebar.rewards"), REWARDS],
      ];
  const entries: NavEntry[] = [
    ...TASKS.filter((task) => !isStaff || (!task.adminOnly && staffCanAccessPath(staffPermissions, task.href))).map((task) => ({
      href: task.href,
      label: t(`search.tasks.${task.key}` as "search.tasks.addGem"),
      english: task.english,
      group: t("search.tasksGroup"),
    })),
    ...groups.flatMap(([group, items]) => items.map((item) => ({ href: item.href, label: label(item), english: item.label, group }))),
  ];
  const search = (
    <>
      <AdminNavSearch entries={entries} query={query} onQuery={setQuery} onNavigate={onNavigate} shortcut={shortcut} />
      {!query && (
        <Link
          href="/admin/menu"
          onClick={onNavigate}
          className={cn("mt-2 flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors hover:bg-white/10 hover:text-cream", pathname === "/admin/menu" && "bg-white/10 text-cream")}
        >
          <LayoutGrid size={15} aria-hidden className="text-gold" /> {t("sidebar.browse")}
        </Link>
      )}
    </>
  );

  if (isStaff) {
    return (
      <>
        {search}
        {!query && <div className="mt-4 space-y-1">{section(staffNavLinks(staffPermissions))}</div>}
        <div className="mt-8"><AdminLanguageSelect {...language} /></div>
        <Link href="/" onClick={onNavigate} className="mt-3 block px-3 text-xs text-cream/40 hover:text-cream/70">
          {t("sidebar.backToStore")}
        </Link>
        <form action={signOutAction} className="mt-2">
          <FormBusy />
          <button type="submit" className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-cream/40 transition-colors hover:text-cream/70">
            <LogOut size={13} /> {t("sidebar.signOut")}
          </button>
        </form>
      </>
    );
  }

  return (
    <>
      {search}
      {!query && (
      <>
      <div className="mt-4 space-y-1">{section(NAV)}</div>

      <p className="mt-8 px-3 text-xs uppercase tracking-wide text-cream/40">{t("sidebar.myBusiness")}</p>
      <div className="mt-2 space-y-1">{section(BUSINESS)}</div>

      <p className="mt-8 px-3 text-xs uppercase tracking-wide text-cream/40">{t("sidebar.export")}</p>
      <div className="mt-2 space-y-1">{section(EXPORT_LINKS)}</div>

      <p className="mt-8 px-3 text-xs uppercase tracking-wide text-cream/40">{t("sidebar.masterData")}</p>
      <div className="mt-2 space-y-1">{section(MASTER_DATA)}</div>

      <p className="mt-8 px-3 text-xs uppercase tracking-wide text-cream/40">{t("sidebar.cms")}</p>
      <div className="mt-2 space-y-1">{section(PAGE_CONTENT)}</div>

      <p className="mt-8 px-3 text-xs uppercase tracking-wide text-cream/40">{t("sidebar.rewards")}</p>
      <div className="mt-2 space-y-1">{section(REWARDS)}</div>
      </>
      )}

      <div className="mt-8"><AdminLanguageSelect {...language} /></div>
      <Link href="/" onClick={onNavigate} className="mt-3 block px-3 text-xs text-cream/40 hover:text-cream/70">
        {t("sidebar.backToStore")}
      </Link>

      {/* Admin had no sign-out affordance anywhere in /admin/* before this —
          the only way out was to already know to go to /account first. */}
      <form action={signOutAction} className="mt-2">
        <FormBusy />
        <button
          type="submit"
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-cream/40 transition-colors hover:text-cream/70"
        >
          <LogOut size={13} /> {t("sidebar.signOut")}
        </button>
      </form>
    </>
  );
}

function Logo({ children }: { children: ReactNode }) {
  return (
    <Link href="/admin" className="block px-2 font-serif text-xl text-cream">
      {children}
    </Link>
  );
}

export function AdminSidebar({ role, staffPermissions = [], language, hidden: startHidden = false }: { role: string; staffPermissions?: string[]; language: Language; hidden?: boolean }) {
  const t = useTranslations("admin.sidebar");
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // The desktop sidebar can be put away for more room; a cookie keeps the
  // choice, so the server draws the page the same way next time.
  const [hidden, setHidden] = useState(startHidden);
  function toggleHidden() {
    const next = !hidden;
    setHidden(next);
    document.cookie = `${ADMIN_NAV_COOKIE}=${next ? "hidden" : "shown"}; path=/admin; max-age=31536000; samesite=lax`;
  }

  // Close the drawer on navigation. Adjusted during render (React's
  // documented pattern for "reset state when a prop changes") rather than
  // in an effect, which would set state synchronously right after the
  // first render and trigger an extra one.
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    if (open) setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  return (
    <>
      {/* Mobile top bar: the permanent 240px desktop sidebar has no room on
          a phone screen — it used to render unconditionally and squeeze
          every admin page's real content into a ~130px sliver. Below lg,
          navigation instead lives behind this bar's toggle. */}
      <div className="sticky top-0 z-40 flex items-center justify-between border-b border-white/10 bg-night px-4 py-3 print:hidden lg:hidden">
        <Logo>{t("title")}</Logo>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={t("toggleMenu")}
          className="text-cream"
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {open && (
        // flex h-dvh flex-col + overflow-hidden on this outer box, with
        // overflow-y-auto on a separate inner flex-1 region below — not
        // overflow-y-auto directly on this fixed element. The two
        // combined (scrolling a position:fixed element via its own
        // overflow) is a known WebKit/iOS Safari bug where touch-scroll
        // silently does nothing; Navbar.tsx's mobile menu already solves
        // this the same way. The link list has grown past one phone
        // screen (25+ entries across three sections), so this isn't
        // optional here.
        <div className="fixed inset-0 z-50 flex h-dvh flex-col overflow-hidden bg-night text-cream/80 lg:hidden">
          <div className="flex shrink-0 items-center justify-between px-6 py-6">
            <Logo>{t("title")}</Logo>
            <button type="button" onClick={() => setOpen(false)} aria-label={t("closeMenu")} className="text-cream">
              <X size={22} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-4 pb-8">
            <NavLinks pathname={pathname} onNavigate={() => setOpen(false)} role={role} staffPermissions={staffPermissions} language={language} />
          </div>
        </div>
      )}

      {/* Desktop sidebar, lg+ only. Sticky with its own scroll, so the search
          stays in reach however far down a page is read. */}
      {hidden ? (
        <button
          type="button"
          onClick={toggleHidden}
          aria-label={t("showMenu")}
          title={t("showMenu")}
          className="fixed left-0 top-4 z-30 hidden rounded-r-md border border-l-0 border-white/10 bg-night p-1.5 text-cream/80 shadow-md hover:text-cream print:hidden lg:block"
        >
          <PanelLeftOpen size={18} />
        </button>
      ) : (
      <nav className="hidden w-60 shrink-0 border-r border-white/10 bg-night px-4 py-8 text-cream/80 print:hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:overflow-y-auto">
        <div className="flex items-center justify-between gap-2">
          <Logo>{t("title")}</Logo>
          <button type="button" onClick={toggleHidden} aria-label={t("hideMenu")} title={t("hideMenu")} className="rounded p-1 text-cream/50 hover:bg-white/10 hover:text-cream">
            <PanelLeftClose size={18} />
          </button>
        </div>
        <div className="mt-8">
          <NavLinks pathname={pathname} role={role} staffPermissions={staffPermissions} language={language} shortcut />
        </div>
      </nav>
      )}
    </>
  );
}
