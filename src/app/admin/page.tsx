import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import {
  AlertTriangle, ArrowDownRight, ArrowUpRight, CheckCircle2, ChevronRight, Clock, Gavel, Gem, HandCoins, Inbox, LayoutGrid, MessageSquare, MessagesSquare,
  PackageCheck, Receipt, RotateCcw, Search, ShoppingBag, Sparkles, Star, ThumbsUp, Truck, Users, type LucideIcon,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { hasStaffArea, marketFilterFor } from "@/lib/rbac";
import { getAttention, type AttentionKey } from "@/lib/admin-attention";
import { moneyByCurrency } from "@/lib/payments-shared";
import { getOwedRows } from "@/lib/trade-payments";
import { dateTag, ledgerMoney, monthlyTotals, todayInColombo } from "@/lib/trade-shared";
import { getExpenseTypes, getLedgerEntries } from "@/lib/trade";
import { expenseTotalsByGroup } from "@/lib/cost-types-shared";
import { cn } from "@/lib/utils";
import { MonthlyMoneyChart } from "@/components/admin/charts/MonthlyMoneyChart";

const TIME_ZONE = "Asia/Colombo";

const ATTENTION_ICONS: Record<AttentionKey, LucideIcon> = {
  unread: MessagesSquare,
  buyerReplies: MessageSquare,
  toShip: Truck,
  refunds: RotateCcw,
  quotes: Receipt,
  sourcing: Search,
  buyerReactions: ThumbsUp,
  awaitingPayment: Clock,
  auctions: Gavel,
  wholesale: Users,
  reviews: Star,
  owedLate: HandCoins,
  stonesLate: Gem,
};

// One page for two audiences. An ADMIN sees everything. A STAFF member with
// the "dashboard" area sees only the figures for their own store(s), and
// only the parts of the back office they also have (quote counts need the
// "requests" area, and so on); business-wide numbers — money, customers,
// auctions — stay admin-only. A single-store member never sees the other
// store's totals.
export default async function AdminDashboardPage() {
  const [session, t, locale] = await Promise.all([auth(), getTranslations("admin"), getLocale()]);
  const user = session?.user;
  if (!user || !hasStaffArea(user, "dashboard")) notFound();

  const isAdmin = user.role === "ADMIN";
  const scoped = marketFilterFor(user);
  const inMarket = scoped ? { market: scoped } : {};
  const can = (area: "orders" | "catalog" | "requests" | "reviews") => hasStaffArea(user, area);
  const showRequests = can("requests");

  // This month and the five before it, by the business's calendar (Sri Lanka).
  const today = todayInColombo();
  const [year, month] = today.split("-").map(Number);
  const thisMonth = new Date(Date.UTC(year, month - 1, 1));
  const lastMonth = new Date(Date.UTC(year, month - 2, 1));
  const sixMonthsAgo = new Date(Date.UTC(year, month - 6, 1));
  const endOfToday = new Date(`${today}T23:59:59.999Z`);
  const ymd = (d: Date) => d.toISOString().slice(0, 10);
  const none = <T,>(value: T) => Promise.resolve(value);

  const [gemCount, jewelryCount, soldGems, customerCount, recentQuotes, recentSourcing, owed, stonesOut, activity, ledger] = await Promise.all([
    prisma.gemstone.count({ where: inMarket }),
    prisma.jewelryPiece.count({ where: inMarket }),
    prisma.gemstone.count({ where: { stockStatus: "SOLD", ...inMarket } }),
    isAdmin ? prisma.user.count({ where: { role: "CUSTOMER" } }) : none(0),
    showRequests ? prisma.quoteRequest.findMany({ orderBy: { createdAt: "desc" }, take: 5, include: { user: true, gemstone: true, jewelry: true } }) : none([]),
    showRequests ? prisma.sourcingRequest.findMany({ orderBy: { createdAt: "desc" }, take: 5, include: { user: true } }) : none([]),
    isAdmin ? getOwedRows() : none(null),
    isAdmin ? prisma.stoneOut.findMany({ where: { backOn: null }, select: { dueOn: true } }) : none([]),
    isAdmin ? prisma.activityLog.findMany({ orderBy: { createdAt: "desc" }, take: 8 }) : none([]),
    isAdmin ? getLedgerEntries(sixMonthsAgo, endOfToday) : none(null),
  ]);

  // Expense totals are business-wide money: admins only.
  const [expenseTypes, recentExpenses] = isAdmin
    ? await Promise.all([
        getExpenseTypes(),
        prisma.tradeExpense.findMany({ where: { spentAt: { gte: lastMonth } }, select: { category: true, taxPeriod: true, amount: true, currency: true, spentAt: true } }),
      ])
    : [[], []];
  const expensesNow = expenseTotalsByGroup(recentExpenses.filter((e) => e.spentAt >= thisMonth), expenseTypes);
  const expensesBefore = expenseTotalsByGroup(recentExpenses.filter((e) => e.spentAt < thisMonth), expenseTypes);
  const expenseGroups = [...new Set([...expensesNow, ...expensesBefore].map((g) => g.group))];
  const amountsOf = (list: typeof expensesNow, group: string) => list.find((g) => g.group === group)?.amounts ?? [];
  const monthName = (d: Date) => d.toLocaleDateString(locale, { month: "long", timeZone: "UTC" });

  const startOfToday = Date.parse(`${today}T00:00:00Z`);
  const late = (rows: { dueOn: Date | null }[]) => rows.filter((r) => r.dueOn && r.dueOn.getTime() < startOfToday).length;
  const sum = (rows: { deal: { owed: number; currency: string } }[]) => moneyByCurrency(rows.map((r) => ({ amount: Math.abs(r.deal.owed), currency: r.deal.currency })));

  const attention = (await getAttention(user, { owed })).map((a) => ({ ...a, icon: ATTENTION_ICONS[a.key] }));

  // Money, in rupees (the books' own currency); dollar sales show beside it.
  const months = ledger ? monthlyTotals(ledger.entries.filter((e) => e.currency === "LKR"), sixMonthsAgo, endOfToday, locale) : [];
  const now = months.at(-1);
  const before = months.at(-2);
  const usdThisMonth = ledger ? ledger.entries.filter((e) => e.currency === "USD" && e.at >= thisMonth && ["store", "direct", "commission"].includes(e.kind)).reduce((s, e) => s + e.amount, 0) : 0;

  // The greeting goes by the hour in Sri Lanka.
  const hour = Number(new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: TIME_ZONE }));
  const greeting = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
  const firstName = (user.name ?? "").trim().split(/\s+/)[0];
  const tag = dateTag(locale);
  const todayLabel = new Date().toLocaleDateString(tag, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TIME_ZONE });

  const quick: { href: string; label: string; icon: LucideIcon }[] = [
    ...(isAdmin ? [{ href: "/admin/ledger/new", label: t("search.tasks.ledgerSale"), icon: ShoppingBag }] : []),
    ...(can("catalog") ? [{ href: "/admin/gems/new", label: t("search.tasks.addGem"), icon: Gem }] : []),
    ...(showRequests ? [{ href: "/admin/external-buyers", label: t("search.tasks.sourcingRequest"), icon: Inbox }] : []),
    { href: "/admin/menu", label: t("sidebar.browse"), icon: LayoutGrid },
  ];

  return (
    <div>
      {/* Hello, and the day's quick ways in. */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-charcoal/55">{todayLabel}</p>
          <h1 className="mt-1 font-serif text-3xl text-charcoal sm:text-4xl">
            {firstName ? t(`dashboard.greeting.${greeting}`, { name: firstName }) : t("dashboard.title")}
          </h1>
          {!isAdmin && scoped && <p className="mt-1 text-sm text-charcoal/65">{t(scoped === "lk" ? "dashboard.scopeLk" : "dashboard.scopeIntl")}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {quick.map((q) => (
            <Link key={q.href} href={q.href} className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-white px-3 py-2 text-sm text-charcoal/80 shadow-sm transition-colors hover:border-gold hover:text-charcoal">
              <q.icon size={15} aria-hidden className="text-gold-deep" /> {q.label}
            </Link>
          ))}
        </div>
      </div>

      {/* This month's money, against last month, with six months behind it. */}
      {now && before && (
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          <MoneyTile label={t("dashboard.money.in")} value={now.moneyIn} previous={before.moneyIn} trend={months.map((m) => m.moneyIn)} upIsGood vsLabel={(p) => t("dashboard.money.vs", { change: p, month: monthName(lastMonth) })} href="/admin/ledger" extra={usdThisMonth > 0 ? t("dashboard.money.plusUsd", { amount: ledgerMoney(usdThisMonth, "USD") }) : undefined} />
          <MoneyTile label={t("dashboard.money.out")} value={now.moneyOut} previous={before.moneyOut} trend={months.map((m) => m.moneyOut)} upIsGood={false} vsLabel={(p) => t("dashboard.money.vs", { change: p, month: monthName(lastMonth) })} href="/admin/expenses" />
          <MoneyTile label={t("dashboard.money.net")} value={now.net} previous={before.net} trend={months.map((m) => m.net)} upIsGood vsLabel={(p) => t("dashboard.money.vs", { change: p, month: monthName(lastMonth) })} href="/admin/ledger" />
        </div>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {/* What's waiting on you, most pressing first. */}
          <section className="rounded-xl border border-border-subtle bg-surface p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-serif text-xl text-charcoal">{t("dashboard.attention.title")}</h2>
              {attention.length > 0 && <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">{attention.reduce((s, a) => s + a.count, 0)}</span>}
            </div>
            {attention.length === 0 ? (
              <p className="mt-4 flex items-center gap-2.5 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                <CheckCircle2 size={18} aria-hidden className="text-emerald-600" /> {t("dashboard.attention.clear")}
              </p>
            ) : (
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {attention.map((a) => (
                  <li key={a.key}>
                    <Link
                      href={a.href}
                      className={cn(
                        "group flex items-center gap-3 rounded-lg border px-3.5 py-3 transition-colors",
                        a.urgent ? "border-amber-200 bg-amber-50/60 hover:border-amber-300 hover:bg-amber-50" : "border-border-subtle bg-white hover:border-gold"
                      )}
                    >
                      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", a.urgent ? "bg-amber-100 text-amber-800" : "bg-gold/10 text-gold-deep")}>
                        <a.icon size={17} aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1 text-sm text-charcoal">{t(`dashboard.attention.${a.key}` as "dashboard.attention.quotes", { count: a.count })}</span>
                      <span className="font-serif text-2xl tabular-nums text-charcoal">{a.count}</span>
                      <ChevronRight size={16} aria-hidden className="shrink-0 text-charcoal/30 transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {months.length > 0 && (
            <section className="rounded-xl border border-border-subtle bg-surface p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-serif text-xl text-charcoal">{t("dashboard.money.chartTitle")}</h2>
                <Link href="/admin/ledger" className="text-xs text-charcoal/65 underline">{t("dashboard.details")}</Link>
              </div>
              <div className="mt-4">
                <MonthlyMoneyChart months={months} currency="LKR" />
              </div>
            </section>
          )}

          {showRequests && (
            <div className="grid gap-6 lg:grid-cols-2">
              <RecentList
                title={t("dashboard.recentQuotes")}
                href="/admin/quotes"
                viewAll={t("dashboard.viewAll")}
                empty={t("dashboard.noQuotes")}
                rows={recentQuotes.map((q) => ({ id: q.id, href: `/admin/quotes/${q.id}`, title: q.gemstone?.name ?? q.jewelry?.name ?? t("dashboard.configuredGem"), sub: q.user.email, status: t(`quoteStatus.${q.status}`), fresh: q.status === "SUBMITTED" }))}
              />
              <RecentList
                title={t("dashboard.recentSourcing")}
                href="/admin/sourcing"
                viewAll={t("dashboard.viewAll")}
                empty={t("dashboard.noSourcing")}
                rows={recentSourcing.map((r) => ({ id: r.id, href: `/admin/sourcing/${r.id}`, title: r.mineralDescription, sub: r.user.email, status: t(`quoteStatus.${r.status}`), fresh: r.status === "SUBMITTED" }))}
              />
            </div>
          )}
        </div>

        <div className="space-y-6">
          {/* The shop at a glance. */}
          <section className="rounded-xl border border-border-subtle bg-surface p-5">
            <h2 className="font-serif text-xl text-charcoal">{t("dashboard.glance")}</h2>
            <dl className="mt-3 divide-y divide-border-subtle/70">
              <GlanceRow icon={Gem} label={t("dashboard.gemsInCatalog")} value={gemCount} href={can("catalog") ? "/admin/gems" : undefined} />
              <GlanceRow icon={Sparkles} label={t("dashboard.jewelryInCatalog")} value={jewelryCount} href={can("catalog") ? "/admin/jewelry" : undefined} />
              <GlanceRow icon={PackageCheck} label={t("dashboard.soldGems")} value={soldGems} href={can("catalog") ? "/admin/gems?stockStatus=SOLD" : undefined} />
              {isAdmin && <GlanceRow icon={Users} label={t("dashboard.customers")} value={customerCount} href="/admin/customers" />}
            </dl>
          </section>

          {owed && (
            <section className="rounded-xl border border-border-subtle bg-surface p-5">
              <h2 className="font-serif text-xl text-charcoal">{t("dashboard.owedTitle")}</h2>
              <dl className="mt-3 divide-y divide-border-subtle/70">
                <OwedRow label={t("dashboard.owedToYou")} value={sum(owed.toMe)} late={late(owed.toMe)} lateLabel={(n) => t("dashboard.late", { count: n })} href="/admin/owed" />
                <OwedRow label={t("dashboard.youOwe")} value={sum([...owed.toSuppliers, ...owed.toMakers, ...owed.toGiveBack])} late={late([...owed.toSuppliers, ...owed.toMakers])} lateLabel={(n) => t("dashboard.late", { count: n })} href="/admin/owed" />
                <OwedRow label={t("dashboard.stonesOut")} value={String(stonesOut.length)} late={late(stonesOut)} lateLabel={(n) => t("dashboard.late", { count: n })} href="/admin/stones-out" />
              </dl>
            </section>
          )}

          {isAdmin && (
            <section className="rounded-xl border border-border-subtle bg-surface p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-serif text-xl text-charcoal">{t("dashboard.expensesByGroup")}</h2>
                <Link href={`/admin/expenses?${new URLSearchParams({ from: ymd(thisMonth), to: today })}`} className="text-xs text-charcoal/65 underline">
                  {t("dashboard.details")}
                </Link>
              </div>
              {expenseGroups.length === 0 ? (
                <p className="mt-3 text-sm text-charcoal/65">
                  {t("dashboard.noExpenses", { last: monthName(lastMonth), current: monthName(thisMonth) })} <Link href="/admin/expenses" className="text-gold-deep underline">{t("dashboard.addOne")}</Link>
                </p>
              ) : (
                <table className="mt-3 w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-charcoal/55">
                      <th className="px-1 py-1.5 font-medium">{t("dashboard.group")}</th>
                      <th className="px-1 py-1.5 text-right font-medium">{t("dashboard.soFar", { month: monthName(thisMonth) })}</th>
                      <th className="px-1 py-1.5 text-right font-medium">{monthName(lastMonth)}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {expenseGroups.map((group) => (
                      <tr key={group}>
                        <td className="px-1 py-2 text-charcoal">{group}</td>
                        <td className="px-1 py-2 text-right tabular-nums text-charcoal">{moneyOrDash(amountsOf(expensesNow, group))}</td>
                        <td className="px-1 py-2 text-right tabular-nums text-charcoal/65">{moneyOrDash(amountsOf(expensesBefore, group))}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-charcoal/20 font-medium">
                      <td className="px-1 pt-2 text-charcoal">{t("dashboard.total")}</td>
                      <td className="px-1 pt-2 text-right tabular-nums text-charcoal">{moneyOrDash(expensesNow.flatMap((g) => g.amounts))}</td>
                      <td className="px-1 pt-2 text-right tabular-nums text-charcoal/65">{moneyOrDash(expensesBefore.flatMap((g) => g.amounts))}</td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </section>
          )}

          {isAdmin && (
            <section className="rounded-xl border border-border-subtle bg-surface p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-serif text-xl text-charcoal">{t("dashboard.activity")}</h2>
                <Link href="/admin/activity" className="text-xs text-charcoal/65 underline">{t("dashboard.viewAll")}</Link>
              </div>
              {activity.length === 0 ? (
                <p className="mt-3 text-sm text-charcoal/65">{t("dashboard.noActivity")}</p>
              ) : (
                <ol className="relative mt-4 space-y-3 border-l border-border-subtle pl-4">
                  {activity.map((e) => (
                    <li key={e.id} className="relative text-sm">
                      <span aria-hidden className="absolute -left-[21px] top-1.5 size-2.5 rounded-full border-2 border-surface bg-gold" />
                      {e.href ? <Link href={e.href} className="text-charcoal hover:text-gold-deep [overflow-wrap:anywhere]">{e.summary}</Link> : <span className="text-charcoal [overflow-wrap:anywhere]">{e.summary}</span>}
                      <p className="text-xs text-charcoal/55">
                        {e.byName} · {e.createdAt.toLocaleString(tag, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TIME_ZONE })}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

/** "Rs 12,000 + $40", or a dash for nothing. */
function moneyOrDash(amounts: { amount: number; currency: string }[]): string {
  return amounts.length === 0 ? "—" : moneyByCurrency(amounts);
}

/**
 * One of the month's money figures: the amount, how it moved against last
 * month (green when that's good news, whichever way it went), and a small
 * six-month trend with this month in gold.
 */
function MoneyTile({ label, value, previous, trend, upIsGood, vsLabel, href, extra }: { label: string; value: number; previous: number; trend: number[]; upIsGood: boolean; vsLabel: (change: string) => string; href: string; extra?: string }) {
  const change = previous !== 0 ? (value - previous) / Math.abs(previous) : null;
  const up = change != null && change > 0;
  const good = change == null || change === 0 ? null : up === upIsGood;
  const Arrow = up ? ArrowUpRight : ArrowDownRight;
  const max = Math.max(...trend.map(Math.abs), 1);
  return (
    <Link href={href} className="block min-w-0 rounded-xl border border-border-subtle bg-surface p-5">
      <p className="text-sm text-charcoal/65">{label}</p>
      <div className="mt-1 flex items-end justify-between gap-3">
        <p className={cn("font-sans text-2xl font-semibold tabular-nums [overflow-wrap:anywhere]", value < 0 ? "text-red-700" : "text-charcoal")}>{ledgerMoney(value, "LKR")}</p>
        <div aria-hidden className="flex h-9 shrink-0 items-end gap-[3px]">
          {trend.map((v, i) => (
            <span key={i} className={cn("w-1.5 rounded-t-sm", i === trend.length - 1 ? "bg-gold" : "bg-charcoal/15")} style={{ height: `${Math.max(8, (Math.abs(v) / max) * 100)}%` }} />
          ))}
        </div>
      </div>
      {change != null && change !== 0 && (
        <p className={cn("mt-1.5 inline-flex items-center gap-1 text-xs font-medium", good ? "text-emerald-700" : "text-red-700")}>
          <Arrow size={13} aria-hidden /> {vsLabel(`${up ? "+" : "−"}${Math.round(Math.abs(change) * 100)}%`)}
        </p>
      )}
      {extra && <p className="mt-1 text-xs text-charcoal/55">{extra}</p>}
    </Link>
  );
}

function GlanceRow({ icon: Icon, label, value, href }: { icon: LucideIcon; label: string; value: number; href?: string }) {
  const body = (
    <>
      <dt className="flex min-w-0 items-center gap-2.5 text-sm text-charcoal/75">
        <Icon size={15} aria-hidden className="shrink-0 text-gold-deep" /> {label}
      </dt>
      <dd className="font-serif text-xl tabular-nums text-charcoal">{value.toLocaleString()}</dd>
    </>
  );
  return href ? (
    <Link href={href} className="-mx-2 flex items-center justify-between gap-3 rounded-md px-2 py-2.5 transition-colors hover:bg-ivory-soft">{body}</Link>
  ) : (
    <div className="flex items-center justify-between gap-3 py-2.5">{body}</div>
  );
}

function OwedRow({ label, value, late, lateLabel, href }: { label: string; value: string; late: number; lateLabel: (count: number) => string; href: string }) {
  return (
    <Link href={href} className="-mx-2 flex items-center justify-between gap-3 rounded-md px-2 py-2.5 transition-colors hover:bg-ivory-soft">
      <dt className="text-sm text-charcoal/75">
        {label}
        {late > 0 && (
          <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">
            <AlertTriangle size={11} aria-hidden /> {lateLabel(late)}
          </span>
        )}
      </dt>
      <dd className="text-right font-medium tabular-nums text-charcoal [overflow-wrap:anywhere]">{value || "—"}</dd>
    </Link>
  );
}

function RecentList({ title, href, viewAll, empty, rows }: { title: string; href: string; viewAll: string; empty: string; rows: { id: string; href: string; title: string; sub: string; status: string; fresh: boolean }[] }) {
  return (
    <section className="rounded-xl border border-border-subtle bg-surface p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-lg text-charcoal">{title}</h2>
        <Link href={href} className="text-xs text-charcoal/65 underline">{viewAll}</Link>
      </div>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-charcoal/65">{empty}</p>
      ) : (
        <ul className="mt-3 divide-y divide-border-subtle/70">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={r.href} className="-mx-2 flex items-center gap-3 rounded-md px-2 py-2.5 transition-colors hover:bg-ivory-soft">
                <span aria-hidden className={cn("size-2 shrink-0 rounded-full", r.fresh ? "bg-gold" : "bg-charcoal/15")} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-charcoal">{r.title}</span>
                  <span className="block truncate text-xs text-charcoal/55">{r.sub}</span>
                </span>
                <span className="shrink-0 rounded-full bg-charcoal/5 px-2 py-0.5 text-[11px] text-charcoal/70">{r.status}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
