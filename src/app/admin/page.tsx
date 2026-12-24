import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { hasStaffArea, marketFilterFor } from "@/lib/rbac";
import { getAuctionDisplayState } from "@/lib/auctions";
import { moneyByCurrency } from "@/lib/payments-shared";
import { getOwedRows } from "@/lib/trade-payments";
import { todayInColombo } from "@/lib/trade-shared";
import { getExpenseTypes } from "@/lib/trade";
import { expenseTotalsByGroup } from "@/lib/cost-types-shared";

// One page for two audiences. An ADMIN sees everything. A STAFF member with
// the "dashboard" area sees only the figures for their own store(s), and
// only the parts of the back office they also have (quote counts need the
// "requests" area, and so on); business-wide numbers — customers, auctions —
// stay admin-only. A single-store member never sees the other store's totals.
export default async function AdminDashboardPage() {
  const [session, t, locale] = await Promise.all([auth(), getTranslations("admin"), getLocale()]);
  const user = session?.user;
  if (!user || !hasStaffArea(user, "dashboard")) notFound();

  const isAdmin = user.role === "ADMIN";
  const scoped = marketFilterFor(user);
  const inMarket = scoped ? { market: scoped } : {};
  const can = (area: "orders" | "catalog" | "requests") => hasStaffArea(user, area);

  const showRequests = can("requests");
  // This month and last, by the business's calendar (Sri Lanka).
  const today = todayInColombo();
  const [year, month] = today.split("-").map(Number);
  const thisMonth = new Date(Date.UTC(year, month - 1, 1));
  const lastMonth = new Date(Date.UTC(year, month - 2, 1));
  const ymd = (d: Date) => d.toISOString().slice(0, 10);
  const [gemCount, jewelryCount, soldGems, pendingOrders, newQuotes, newSourcing, customerCount, recentQuotes, recentSourcing, closedActiveAuctions, owed, stonesOut] = await Promise.all([
    prisma.gemstone.count({ where: inMarket }),
    prisma.jewelryPiece.count({ where: inMarket }),
    prisma.gemstone.count({ where: { stockStatus: "SOLD", ...inMarket } }),
    prisma.order.count({ where: { status: "PENDING_PAYMENT", ...inMarket } }),
    showRequests ? prisma.quoteRequest.count({ where: { status: "SUBMITTED" } }) : Promise.resolve(0),
    showRequests ? prisma.sourcingRequest.count({ where: { status: "SUBMITTED" } }) : Promise.resolve(0),
    isAdmin ? prisma.user.count({ where: { role: "CUSTOMER" } }) : Promise.resolve(0),
    showRequests ? prisma.quoteRequest.findMany({ orderBy: { createdAt: "desc" }, take: 5, include: { user: true, gemstone: true, jewelry: true } }) : Promise.resolve([]),
    showRequests ? prisma.sourcingRequest.findMany({ orderBy: { createdAt: "desc" }, take: 5, include: { user: true } }) : Promise.resolve([]),
    // Effective state is computed, not stored (see lib/auctions.ts), so
    // "awaiting confirmation" can't be a plain `where` filter — pull every
    // closed-but-still-Active auction and count in JS. Cheap at this
    // site's expected auction volume.
    isAdmin ? prisma.auction.findMany({ where: { status: "ACTIVE", endsAt: { lt: new Date() } }, include: { bids: true } }) : Promise.resolve([]),
    isAdmin ? getOwedRows() : null,
    isAdmin ? prisma.stoneOut.findMany({ where: { backOn: null }, select: { dueOn: true } }) : [],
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
  const awaitingConfirmation = closedActiveAuctions.filter((a) => getAuctionDisplayState(a) === "AWAITING_CONFIRMATION").length;
  const startOfToday = Date.parse(`${todayInColombo()}T00:00:00Z`);
  const late = (rows: { dueOn: Date | null }[]) => rows.filter((r) => r.dueOn && r.dueOn.getTime() < startOfToday).length;
  const sum = (rows: { deal: { owed: number; currency: string } }[]) => moneyByCurrency(rows.map((r) => ({ amount: Math.abs(r.deal.owed), currency: r.deal.currency })));

  return (
    <div>
      <h1 className="font-serif text-3xl text-charcoal">{t("dashboard.title")}</h1>
      {!isAdmin && scoped && <p className="mt-1 text-sm text-charcoal/65">{t(scoped === "lk" ? "dashboard.scopeLk" : "dashboard.scopeIntl")}</p>}

      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {showRequests && <StatCard label={t("dashboard.newQuotes")} value={newQuotes} href="/admin/quotes?status=SUBMITTED" highlight />}
        {showRequests && <StatCard label={t("dashboard.newSourcing")} value={newSourcing} href="/admin/sourcing?status=SUBMITTED" highlight />}
        {isAdmin && <StatCard label={t("dashboard.auctionsAwaiting")} value={awaitingConfirmation} href="/admin/auctions" highlight />}
        <StatCard label={t("dashboard.ordersAwaiting")} value={pendingOrders} href={can("orders") ? "/admin/orders?status=PENDING_PAYMENT" : undefined} highlight />
        <StatCard label={t("dashboard.gemsInCatalog")} value={gemCount} href={can("catalog") ? "/admin/gems" : undefined} />
        <StatCard label={t("dashboard.jewelryInCatalog")} value={jewelryCount} href={can("catalog") ? "/admin/jewelry" : undefined} />
        <StatCard label={t("dashboard.soldGems")} value={soldGems} href={can("catalog") ? "/admin/gems?stockStatus=SOLD" : undefined} />
        {isAdmin && <StatCard label={t("dashboard.customers")} value={customerCount} href="/admin/customers" />}
      </div>

      {owed && (
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <MoneyCard label={t("dashboard.owedToYou")} value={sum(owed.toMe)} late={late(owed.toMe)} lateLabel={(n) => t("dashboard.late", { count: n })} href="/admin/owed" />
          <MoneyCard label={t("dashboard.youOwe")} value={sum([...owed.toSuppliers, ...owed.toGiveBack])} late={late(owed.toSuppliers)} lateLabel={(n) => t("dashboard.late", { count: n })} href="/admin/owed" />
          <MoneyCard label={t("dashboard.stonesOut")} value={String(stonesOut.length)} late={late(stonesOut)} lateLabel={(n) => t("dashboard.late", { count: n })} href="/admin/stones-out" />
        </div>
      )}

      {isAdmin && (
        <div className="mt-4 rounded-xl border border-border-subtle bg-surface p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-serif text-lg text-charcoal">{t("dashboard.expensesByGroup")}</p>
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
                  <th className="pb-2 font-medium">{t("dashboard.group")}</th>
                  <th className="pb-2 text-right font-medium">{t("dashboard.soFar", { month: monthName(thisMonth) })}</th>
                  <th className="pb-2 text-right font-medium">{monthName(lastMonth)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {expenseGroups.map((group) => (
                  <tr key={group}>
                    <td className="py-2 text-charcoal">{group}</td>
                    <td className="py-2 text-right tabular-nums text-charcoal">{moneyOrDash(amountsOf(expensesNow, group))}</td>
                    <td className="py-2 text-right tabular-nums text-charcoal/65">{moneyOrDash(amountsOf(expensesBefore, group))}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-charcoal/20 font-medium">
                  <td className="pt-2 text-charcoal">{t("dashboard.total")}</td>
                  <td className="pt-2 text-right tabular-nums text-charcoal">{moneyOrDash(expensesNow.flatMap((g) => g.amounts))}</td>
                  <td className="pt-2 text-right tabular-nums text-charcoal/65">{moneyOrDash(expensesBefore.flatMap((g) => g.amounts))}</td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      )}

      {showRequests && (
        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-border-subtle bg-surface p-5">
            <div className="flex items-center justify-between">
              <p className="font-serif text-lg text-charcoal">{t("dashboard.recentQuotes")}</p>
              <Link href="/admin/quotes" className="text-xs text-charcoal/65 underline">{t("dashboard.viewAll")}</Link>
            </div>
            <ul className="mt-4 space-y-3">
              {recentQuotes.map((q) => (
                <li key={q.id} className="text-sm">
                  <Link href={`/admin/quotes/${q.id}`} className="text-charcoal hover:text-gold">
                    {q.gemstone?.name ?? q.jewelry?.name ?? t("dashboard.configuredGem")}
                  </Link>
                  <span className="text-charcoal/65"> — {q.user.email} — {t(`quoteStatus.${q.status}`)}</span>
                </li>
              ))}
              {recentQuotes.length === 0 && <p className="text-sm text-charcoal/65">{t("dashboard.noQuotes")}</p>}
            </ul>
          </div>

          <div className="rounded-xl border border-border-subtle bg-surface p-5">
            <div className="flex items-center justify-between">
              <p className="font-serif text-lg text-charcoal">{t("dashboard.recentSourcing")}</p>
              <Link href="/admin/sourcing" className="text-xs text-charcoal/65 underline">{t("dashboard.viewAll")}</Link>
            </div>
            <ul className="mt-4 space-y-3">
              {recentSourcing.map((r) => (
                <li key={r.id} className="text-sm">
                  <Link href={`/admin/sourcing/${r.id}`} className="text-charcoal hover:text-gold">
                    {r.mineralDescription}
                  </Link>
                  <span className="text-charcoal/65"> — {r.user.email} — {t(`quoteStatus.${r.status}`)}</span>
                </li>
              ))}
              {recentSourcing.length === 0 && <p className="text-sm text-charcoal/65">{t("dashboard.noSourcing")}</p>}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

/** "Rs 12,000 + $40", or a dash for nothing. */
function moneyOrDash(amounts: { amount: number; currency: string }[]): string {
  return amounts.length === 0 ? "—" : moneyByCurrency(amounts);
}

function MoneyCard({ label, value, late, lateLabel, href }: { label: string; value: string; late: number; lateLabel: (count: number) => string; href: string }) {
  return (
    <Link href={href} className="min-w-0 rounded-xl border border-border-subtle bg-surface p-5 transition-shadow hover:shadow-md">
      <p className="font-serif text-2xl text-charcoal [overflow-wrap:anywhere]">{value}</p>
      <p className="mt-1 text-xs uppercase tracking-wide text-charcoal/65">{label}</p>
      {late > 0 && <p className="mt-1 text-xs text-red-700">{lateLabel(late)}</p>}
    </Link>
  );
}

function StatCard({ label, value, href, highlight }: { label: string; value: number; href?: string; highlight?: boolean }) {
  const className = `rounded-xl border p-5 transition-shadow ${href ? "hover:shadow-md" : ""} ${
    highlight && value > 0 ? "border-gold/40 bg-gold-soft/15" : "border-border-subtle bg-surface"
  }`;
  const body = (
    <>
      <p className="font-serif text-3xl text-charcoal">{value}</p>
      <p className="mt-1 text-xs uppercase tracking-wide text-charcoal/65">{label}</p>
    </>
  );
  return href ? (
    <Link href={href} className={className}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}
