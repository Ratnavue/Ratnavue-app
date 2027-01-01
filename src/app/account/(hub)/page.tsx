import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "@/components/ui/MarketLink";
import { CreditCard, MessageCircle, Package, ShoppingBag } from "lucide-react";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getMarket } from "@/lib/market";
import { getConversationsForCustomer, getGeneralThreadInfo } from "@/lib/chat";
import { DESIGN_QUOTE_WHERE, buildConversationRows, designKind, designLabel, getHubCounts, hubWords } from "@/lib/account-hub";
import { QuoteStatusBadge } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { OrderCard, orderCardInclude } from "@/components/account/OrderCard";
import { ConversationRow } from "@/components/account/ConversationRow";
import { SectionCard, EmptyNote } from "@/components/account/SectionCard";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account.nav");
  return { title: t("myAccount") };
}

export default async function AccountOverviewPage() {
  const session = await auth();
  if (!session?.user) return null; // proxy.ts guards this route

  const userId = session.user.id;
  const market = await getMarket();
  const [counts, user, recentOrders, conversations, general, sourcing, designs, promoter] = await Promise.all([
    getHubCounts(userId, market),
    // Not embedded in the session/JWT (only role is) — cheap enough to read
    // fresh here rather than plumb it through auth.ts for one banner.
    prisma.user.findUnique({ where: { id: userId }, select: { wholesaleStatus: true } }),
    prisma.order.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 2, include: orderCardInclude }),
    getConversationsForCustomer(userId),
    getGeneralThreadInfo(userId),
    prisma.sourcingRequest.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 3 }),
    prisma.quoteRequest.findMany({ where: { userId, ...DESIGN_QUOTE_WHERE }, orderBy: { createdAt: "desc" }, take: 3 }),
    // A sales promoter: the items they have out with them now.
    prisma.salesReferralPromoter.findUnique({
      where: { userId },
      select: {
        memos: {
          // Gone out: a list scheduled for a later day isn't with them yet.
          where: { wentOutAt: { not: null }, items: { some: { status: "OUT" } } },
          select: { id: true, number: true, customerName: true, dueBack: true, items: { where: { status: "OUT" }, select: { id: true, label: true } } },
          orderBy: { createdAt: "desc" },
        },
      },
    }),
  ]);

  const [t, locale] = await Promise.all([getTranslations("account"), getLocale()]);
  const words = hubWords(t);
  const conversationRows = buildConversationRows(conversations, general, words).slice(0, 4);
  const firstName = session.user.name?.split(" ")[0];
  const now = new Date();

  const tiles = [
    { href: "/account/orders?status=pending", label: t("overview.tiles.awaiting"), value: counts.ordersAwaitingPayment, icon: CreditCard, attention: counts.ordersAwaitingPayment > 0 },
    { href: "/account/orders?status=paid", label: t("overview.tiles.paid"), value: counts.ordersPaid, icon: Package, attention: false },
    { href: "/account/messages", label: t("overview.tiles.unread"), value: counts.unreadMessages, icon: MessageCircle, attention: counts.unreadMessages > 0 },
    { href: "/account/retail-cart", label: t("overview.tiles.cart"), value: counts.cartItems, icon: ShoppingBag, attention: false },
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-widest text-gold-deep">{t("kicker")}</p>
        <h1 className="mt-2 font-serif text-3xl text-charcoal sm:text-4xl">{firstName ? t("overview.welcome", { name: firstName }) : t("overview.welcomeAnon")}</h1>
        <p className="mt-1 text-sm text-charcoal/60">{t("overview.intro")}</p>
      </div>

      {user?.wholesaleStatus === "PENDING" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {t("overview.wholesalePending")}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {tiles.map(({ href, label, value, icon: Icon, attention }) => (
          <Link
            key={label}
            href={href}
            className={`rounded-xl border bg-surface p-4 transition-colors hover:border-gold sm:p-5 ${attention ? "border-gold/60" : "border-border-subtle"}`}
          >
            <span className="flex items-center justify-between">
              <span className="font-serif text-3xl text-charcoal">{value}</span>
              <Icon size={18} className={attention ? "text-gold-deep" : "text-charcoal/35"} />
            </span>
            <span className="mt-1 block text-sm text-charcoal/65">{label}</span>
          </Link>
        ))}
      </div>

      {promoter && (
        <SectionCard title={t("salesReferral.holding.title")} href="/account/sales-referral#items-out" hrefLabel={t("viewAll")}>
          {promoter.memos.length === 0 ? (
            <EmptyNote>{t("salesReferral.holding.none")}</EmptyNote>
          ) : (
            promoter.memos.map((m) => {
              const overdue = m.dueBack != null && m.dueBack < now;
              return (
                <Link
                  key={m.id}
                  href="/account/sales-referral#items-out"
                  className="flex items-center justify-between gap-3 border-b border-border-subtle px-5 py-3 last:border-0 hover:bg-ivory-soft"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-charcoal">{m.items.map((i) => i.label).join(", ")}</span>
                    <span className="text-xs text-charcoal/65">{m.number} · {m.customerName}</span>
                  </span>
                  {m.dueBack && (
                    <span className={`shrink-0 text-xs ${overdue ? "font-medium text-red-700" : "text-charcoal/60"}`}>
                      {overdue ? t("salesReferral.holding.overdue", { date: m.dueBack.toLocaleDateString(locale) }) : t("salesReferral.holding.dueOn", { date: m.dueBack.toLocaleDateString(locale) })}
                    </span>
                  )}
                </Link>
              );
            })
          )}
        </SectionCard>
      )}

      <SectionCard title={t("overview.recentOrders")} href="/account/orders" hrefLabel={t("viewAll")}>
        {recentOrders.length === 0 ? (
          <EmptyNote>
            {t.rich("overview.noOrders", {
              gems: (chunks) => <Link href="/gems" className="text-gold-deep underline">{chunks}</Link>,
              jewelry: (chunks) => <Link href="/jewelry" className="text-gold-deep underline">{chunks}</Link>,
            })}
          </EmptyNote>
        ) : (
          <div className="space-y-4 p-4">
            {recentOrders.map((order) => (
              <OrderCard key={order.id} order={order} compact />
            ))}
          </div>
        )}
      </SectionCard>

      {/* minmax(0,1fr): without it a grid column grows to fit its widest unwrapped
          text (a message preview) and pushes the whole page wider than a phone. */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        <SectionCard title={t("overview.messages")} href="/account/messages" hrefLabel={t("viewAll")}>
          <div>
            {conversationRows.map((row) => (
              <ConversationRow key={row.key} item={row} />
            ))}
          </div>
        </SectionCard>

        <SectionCard title={t("overview.sourcing")} href="/account/sourcing" hrefLabel={t("viewAll")}>
          {sourcing.length === 0 ? (
            <EmptyNote>
              {t.rich("overview.sourcingEmpty", { link: (chunks) => <Link href="/sourcing" className="text-gold-deep underline">{chunks}</Link> })}
            </EmptyNote>
          ) : (
            sourcing.map((r) => (
              <Link
                key={r.id}
                href={`/account/sourcing/${r.id}`}
                className="flex items-center justify-between gap-3 border-b border-border-subtle px-5 py-3 last:border-0 hover:bg-ivory-soft"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-charcoal">{r.mineralDescription}</span>
                  <span className="text-xs text-charcoal/65">{r.createdAt.toLocaleDateString(locale)}</span>
                </span>
                <QuoteStatusBadge status={r.status} />
              </Link>
            ))
          )}
        </SectionCard>

        <SectionCard title={t("overview.designs")} href="/account/custom-designs" hrefLabel={t("viewAll")}>
          {designs.length === 0 ? (
            <EmptyNote>
              {t.rich("overview.designsEmpty", { link: (chunks) => <Link href="/configurator" className="text-gold-deep underline">{chunks}</Link> })}
            </EmptyNote>
          ) : (
            designs.map((d) => (
              <Link
                key={d.id}
                href={`/account/quotes/${d.id}`}
                className="flex items-center justify-between gap-3 border-b border-border-subtle px-5 py-3 last:border-0 hover:bg-ivory-soft"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-charcoal">{designLabel(d, words)}</span>
                  <span className="text-xs text-charcoal/65">{designKind(d, words)} · {d.createdAt.toLocaleDateString(locale)}</span>
                </span>
                <QuoteStatusBadge status={d.status} />
              </Link>
            ))
          )}
        </SectionCard>

        <SectionCard title={t("overview.quickActions")}>
          <div className="flex flex-wrap gap-3 p-5">
            <LinkButton href="/gems" variant="primary" size="sm">{t("overview.shopGems")}</LinkButton>
            <LinkButton href="/jewelry" variant="outline" size="sm">{t("overview.shopJewelry")}</LinkButton>
            <LinkButton href="/configurator" variant="outline" size="sm">{t("overview.designGem")}</LinkButton>
            <LinkButton href="/sourcing" variant="outline" size="sm">{t("overview.requestSourcing")}</LinkButton>
            <LinkButton href="/account/messages?type=general" variant="outline" size="sm">{t("overview.chatSupport")}</LinkButton>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
