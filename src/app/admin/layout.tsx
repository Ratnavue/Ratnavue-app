import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { auth } from "@/lib/auth";
import { APP_PATH_HEADER } from "@/lib/market-shared";
import { firstStaffPath, staffCanAccessPath } from "@/lib/staff-permissions";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { clientMessages } from "@/lib/client-messages";
import { ADMIN_NAV_COOKIE, ADMIN_NAV_OPEN_COOKIE, AdminSidebar } from "@/components/admin/AdminSidebar";
import { AdminTopBar } from "@/components/admin/AdminTopBar";
import { AdminCommandPalette } from "@/components/admin/AdminCommandPalette";
import { AdminToaster } from "@/components/admin/AdminToaster";
import { AdminFilterMemory } from "@/components/admin/AdminFilterMemory";
import { getAttention, navCounts } from "@/lib/admin-attention";
import { getActiveCustomLocales } from "@/lib/locales";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Ratnavue Admin" }, robots: { index: false } };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const session = await auth();
  // Defense in depth: middleware already gates /admin, but every server
  // entry point re-checks so nothing depends solely on the edge layer.
  // Same split as middleware.ts: no session at all -> prompt sign-in;
  // signed in but the wrong role -> the themed access-denied page, not a
  // login prompt they can't do anything useful with.
  if (!session?.user) {
    redirect("/account/login?callbackUrl=/admin");
  }
  const pathname = (await headers()).get(APP_PATH_HEADER) ?? "";
  // STAFF: the precise, fresh-from-the-database check of which areas an
  // admin has switched on for them (the edge proxy only sees the sign-in
  // copy).
  if (session.user.role === "STAFF") {
    const permissions = session.user.staffPermissions;
    // No dashboard area: /admin just sends them to the first area they have.
    if (pathname === "/admin" && !permissions.includes("dashboard")) redirect(firstStaffPath(permissions) ?? "/unauthorized");
    if (!staffCanAccessPath(permissions, pathname)) redirect("/unauthorized");
  } else if (session.user.role !== "ADMIN") {
    redirect("/unauthorized");
  }

  const [locale, customLocales, messages, cookieStore, attention] = await Promise.all([getLocale(), getActiveCustomLocales(), getMessages(), cookies(), getAttention(session.user).catch(() => [])]);
  const navHidden = cookieStore.get(ADMIN_NAV_COOKIE)?.value === "hidden";
  const openCookie = cookieStore.get(ADMIN_NAV_OPEN_COOKIE)?.value;
  const openAreas = openCookie === undefined ? null : decodeURIComponent(openCookie).split(",").filter(Boolean);
  const roleLabel = (await getTranslations("admin.sidebar"))(session.user.role === "STAFF" ? "roleStaff" : "roleAdmin");
  const user = { name: session.user.name || session.user.email || "", role: roleLabel };
  const language = { locale, customLocales: customLocales.map((l) => ({ code: l.code, nativeName: l.nativeName })) };

  return (
    // flex-col (mobile top bar, then content stacked) below lg, flex-row
    // (permanent sidebar beside content) at lg+ — see AdminSidebar for the
    // matching responsive split of its own markup. Unconditionally flex
    // (not `lg:flex`) is what actually matters here, not the direction:
    // the content column below needs to be a flex item at every
    // breakpoint so `flex-1` gives it a definite height for
    // AdminPageLoader's `absolute inset-0` to fill — a plain block box's
    // height is derived from its in-flow children, and during the
    // loading fallback its only child is that same `absolute` (so
    // flow-height-contributing-zero) loader, collapsing the whole column
    // to just its own padding. Verified live: below lg this was rendering
    // the spinner squashed into a ~48px strip under the mobile top bar
    // instead of filling the screen.
    // data-theme="light": the back office stays on the light palette even
    // after a client-side hop from a storefront page in the dark theme (see
    // lib/theme.ts's resolveTheme, which covers full page loads).
    // text-charcoal: re-sets the inherited ink here. <body> computes its own
    // colour from the visitor's theme, and that computed colour is what
    // inherits — so in dark mode, admin text without a colour class of its
    // own came through as near-white on this light page.
    // The admin namespaces of messages/*.json reach only these pages (lib/client-messages.ts).
    <NextIntlClientProvider messages={clientMessages(messages, { admin: true })}>
    <div data-theme="light" className="admin-shell flex min-h-[calc(100vh-1px)] flex-col bg-ivory-soft text-charcoal print:block print:bg-white lg:flex-row">
      <AdminSidebar role={session.user.role} staffPermissions={session.user.staffPermissions} language={language} user={user} hidden={navHidden} openAreas={openAreas} counts={navCounts(attention)} />
      <AdminCommandPalette role={session.user.role} staffPermissions={session.user.staffPermissions} />
      <AdminToaster />
      <Suspense fallback={null}>
        <AdminFilterMemory />
      </Suspense>
      {/* relative: lets AdminPageLoader (the Suspense fallback — see
          admin/loading.tsx) cover this box exactly via `absolute inset-0`
          — see the matching comment on MainWrapper's <main> for why a
          percentage height on the loader itself isn't reliable here. */}
      <div className="flex min-w-0 flex-1 flex-col">
        <AdminTopBar role={session.user.role} staffPermissions={session.user.staffPermissions} />
        {/* Wide enough to use a big screen, capped so a table on a very wide
            one doesn't stretch past reading. */}
        <div className="relative mx-auto w-full max-w-[1600px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8 print:max-w-none print:p-0">{children}</div>
      </div>
    </div>
    </NextIntlClientProvider>
  );
}
