import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { getUnreadCountsFor } from "@/lib/chat";
import { Pagination } from "@/components/ui/Pagination";
import { BackLink } from "@/components/admin/BackLink";
import { AdminMessagesInbox, type InboxRow } from "@/components/admin/AdminMessagesInbox";
import { cn } from "@/lib/utils";
import type { ConfiguredSpec } from "@/lib/validation/quote";

const PAGE_SIZE = 20;

type T = Awaited<ReturnType<typeof getTranslations<"admin.requests.messages">>>;

function quoteItemLabel(
  q: {
    gemstone: { name: string } | null;
    jewelry: { name: string } | null;
    configuredSpec: unknown;
    productType: string | null;
  },
  t: T,
): string {
  if (q.gemstone) return q.gemstone.name;
  if (q.jewelry) return q.jewelry.name;
  const spec = q.configuredSpec as ConfiguredSpec | null;
  if (spec?.mineralName) return t("configured", { mineral: spec.mineralName });
  return q.productType === "CUSTOM" ? t("customDesign") : t("item");
}

/** A unified view across both request types' chat threads — the two admin
 * list pages (/admin/quotes, /admin/sourcing) already show a per-row
 * unread badge, but there was nowhere to see every active conversation
 * across both at once, sorted by what actually needs a reply, or search
 * across them by customer. Small dataset (same order of magnitude as the
 * quotes/sourcing tables themselves), so this fetches both in full and
 * sorts/searches/paginates in memory — the same "fetch all, scan"
 * reasoning already used for other small tables in this codebase (see
 * e.g. resolveCollectionKeyBySlug), rather than a hand-rolled cross-table
 * SQL union. */
export default async function AdminMessagesPage({ searchParams }: PageProps<"/admin/messages">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().toLowerCase() : "";
  const sort = sp.sort === "unread" ? "unread" : "recent";
  const page = Math.max(1, Number(sp.page) || 1);

  const [session, t, common] = await Promise.all([auth(), getTranslations("admin.requests.messages"), getTranslations("admin.common")]);

  const supportChatLabel = t("supportChat");
  const [quotes, sourcing, general] = await Promise.all([
    prisma.quoteRequest.findMany({
      include: {
        user: { select: { name: true, email: true } },
        gemstone: { select: { name: true } },
        jewelry: { select: { name: true } },
        chatThread: { include: { messages: { orderBy: { createdAt: "desc" }, take: 1 } } },
      },
    }),
    prisma.sourcingRequest.findMany({
      include: {
        user: { select: { name: true, email: true } },
        chatThread: { include: { messages: { orderBy: { createdAt: "desc" }, take: 1 } } },
      },
    }),
    prisma.chatThread.findMany({
      where: { generalUserId: { not: null } },
      include: {
        generalUser: { select: { id: true, name: true, email: true } },
        messages: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    }),
  ]);

  let rows: InboxRow[] = [
    ...quotes
      .filter((r) => r.chatThread)
      .map((r) => ({
        requestType: "quote" as const,
        requestId: r.id,
        itemLabel: quoteItemLabel(r, t),
        customerName: r.user.name ?? r.user.email,
        customerEmail: r.user.email,
        status: r.status,
        lastMessageAt: r.chatThread!.messages[0]?.createdAt ?? r.chatThread!.createdAt,
        lastMessagePreview: r.chatThread!.messages[0]?.body ?? null,
        unread: 0,
      })),
    ...sourcing
      .filter((r) => r.chatThread)
      .map((r) => ({
        requestType: "sourcing" as const,
        requestId: r.id,
        itemLabel: r.mineralDescription,
        customerName: r.user.name ?? r.user.email,
        customerEmail: r.user.email,
        status: r.status,
        lastMessageAt: r.chatThread!.messages[0]?.createdAt ?? r.chatThread!.createdAt,
        lastMessagePreview: r.chatThread!.messages[0]?.body ?? null,
        unread: 0,
      })),
    ...general
      // A general thread is created the moment the customer opens
      // /account/support, before they've necessarily sent anything — only
      // show it here once there's an actual message to review.
      .filter((t) => t.messages.length > 0)
      .map((t) => ({
        requestType: "general" as const,
        requestId: t.generalUser!.id,
        itemLabel: supportChatLabel,
        customerName: t.generalUser!.name ?? t.generalUser!.email,
        customerEmail: t.generalUser!.email,
        status: null,
        lastMessageAt: t.messages[0]?.createdAt ?? t.createdAt,
        lastMessagePreview: t.messages[0]?.body ?? null,
        unread: 0,
      })),
  ];

  const unreadCounts = await getUnreadCountsFor(rows.map((r) => ({ requestType: r.requestType, requestId: r.requestId })), "ADMIN");
  rows = rows.map((r, i) => ({ ...r, unread: unreadCounts[i] }));

  if (q) {
    rows = rows.filter(
      (r) =>
        r.customerName.toLowerCase().includes(q) ||
        r.customerEmail.toLowerCase().includes(q) ||
        r.itemLabel.toLowerCase().includes(q) ||
        (r.lastMessagePreview?.toLowerCase().includes(q) ?? false),
    );
  }

  rows.sort((a, b) => {
    if (sort === "unread" && a.unread !== b.unread) return b.unread - a.unread;
    return (b.lastMessageAt?.getTime() ?? 0) - (a.lastMessageAt?.getTime() ?? 0);
  });

  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const totalUnread = rows.reduce((sum, r) => sum + r.unread, 0);

  return (
    <div>
      <BackLink href="/admin" label={common("backToDashboard")} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>
        {totalUnread > 0 && (
          <span className="flex items-center gap-1.5 rounded-full bg-gold px-3 py-1 text-xs font-medium text-night">
            <MessageCircle size={12} /> {t("unread", { count: totalUnread })}
          </span>
        )}
      </div>
      <p className="mt-1 text-sm text-charcoal/60">{t("intro")}</p>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <form action="/admin/messages" method="get" className="flex min-w-0 items-center gap-2">
          {sort === "unread" && <input type="hidden" name="sort" value="unread" />}
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder={t("search")}
            aria-label={t("search")}
            className="w-full min-w-0 rounded-full border border-border-subtle bg-surface px-4 py-2 text-sm focus:border-gold focus:outline-none sm:w-64"
          />
          <button type="submit" className="shrink-0 rounded-full border border-border-subtle px-4 py-2 text-sm text-charcoal/70 hover:border-charcoal/40">
            {t("searchButton")}
          </button>
        </form>

        <div className="flex gap-2">
          <Link
            href={q ? `/admin/messages?q=${encodeURIComponent(q)}` : "/admin/messages"}
            className={cn("rounded-full border px-3 py-1.5 text-xs", sort !== "unread" ? "border-charcoal bg-night text-cream" : "border-border-subtle text-charcoal/70")}
          >
            {t("recent")}
          </Link>
          <Link
            href={`/admin/messages?sort=unread${q ? `&q=${encodeURIComponent(q)}` : ""}`}
            className={cn("rounded-full border px-3 py-1.5 text-xs", sort === "unread" ? "border-charcoal bg-night text-cream" : "border-border-subtle text-charcoal/70")}
          >
            {t("unreadFirst")}
          </Link>
        </div>
      </div>

      {session?.user && <AdminMessagesInbox rows={pageRows} currentAdminId={session.user.id} />}

      <Pagination currentPage={page} totalPages={totalPages} searchParams={sp} />
    </div>
  );
}
