import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { summarizePromoterCommissions } from "@/lib/sales-referrals";
import { CopyLinkButton } from "@/components/account/CopyLinkButton";
import { RequestPayoutButton } from "@/components/account/RequestPayoutButton";
import { PromoterEarningsChart, PromoterVisitsChart } from "@/components/account/PromoterEarningsChart";
import { lastMonthKeys, monthlyEarnings, monthlyVisits } from "@/lib/promoter-earnings";
import { formatPrice } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account.salesReferral");
  return { title: t("title") };
}

export default async function SalesReferralPage() {
  const session = await auth();
  if (!session?.user) return null; // the hub layout already guards this

  const promoter = await prisma.salesReferralPromoter.findUnique({
    where: { userId: session.user.id },
    include: {
      commissions: {
        include: { order: { select: { orderNumber: true, paidAt: true } }, payoutRequest: { select: { status: true } } },
        orderBy: { createdAt: "desc" },
      },
      // Items taken out (lib/promoter-memos.ts), read-only here: what's
      // with them now, and the latest that came back or sold.
      // A scheduled list called off never reached them, so it isn't shown.
      memos: { where: { cancelledAt: null }, include: { items: true }, orderBy: { createdAt: "desc" }, take: 40 },
      // Their payouts, newest first. The admin's internal notes are never read here.
      payoutRequests: {
        select: { id: true, currency: true, amount: true, status: true, paymentReference: true, createdAt: true, resolvedAt: true },
        orderBy: { createdAt: "desc" },
        take: 50,
      },
    },
  });
  // No nav link points here unless this exists (AccountSidebar's
  // showSalesReferral), but a direct visit otherwise has nothing to show.
  if (!promoter) notFound();

  const now = new Date();
  // Link visits (lib/referral-visits.ts), from the first day of the earliest month charted.
  const since = new Date(`${lastMonthKeys(now, 12)[0]}-01T00:00:00Z`);
  const [t, tAccount, locale, visitDays] = await Promise.all([
    getTranslations("account.salesReferral"),
    getTranslations("account.rewards"),
    getLocale(),
    prisma.salesReferralVisitDay.findMany({ where: { promoterId: promoter.id, day: { gte: since } }, select: { day: true, visits: true } }),
  ]);
  const appUrl = process.env.AUTH_URL ?? "http://localhost:3000";
  const link = `${appUrl}/?ref=${promoter.token}`;

  const totals = summarizePromoterCommissions(promoter.commissions, now);
  // Commission by the month its order was paid (lib/promoter-earnings.ts).
  const paidCommissions = promoter.commissions.map((c) => ({ currency: c.currency, commissionAmount: c.commissionAmount, paidAt: c.order.paidAt ?? c.createdAt }));
  const earnings = monthlyEarnings(paidCommissions, now);
  const visits = monthlyVisits(visitDays, paidCommissions, now);
  const openMemos = promoter.memos.filter((m) => m.items.some((i) => i.status === "OUT"));
  const closedMemos = promoter.memos.filter((m) => !m.items.some((i) => i.status === "OUT"));
  const date = (d: Date) => d.toLocaleDateString(locale);
  const memoBlock = (m: (typeof promoter.memos)[number]) => {
    const open = m.items.some((i) => i.status === "OUT");
    // Planned for a later day (lib/promoter-memos.ts): held for them, not with them yet.
    const scheduled = m.wentOutAt == null;
    const overdue = open && !scheduled && m.dueBack != null && m.dueBack < now;
    const currency = m.market === "lk" ? "LKR" : "USD";
    return (
      <li key={m.id} className="rounded-lg border border-border-subtle p-3">
        <p className="font-medium text-charcoal">{m.number} · {m.customerName}</p>
        <p className={`text-xs ${overdue ? "font-medium text-red-700" : "text-charcoal/55"}`}>
          {scheduled && m.goesOutOn
            ? t("holding.goesOutOn", { date: m.goesOutOn.toLocaleDateString(locale, { timeZone: "UTC" }) })
            : t("holding.outOn", { date: date(m.wentOutAt ?? m.createdAt) })}
          {open && m.dueBack && ` · ${overdue ? t("holding.overdue", { date: date(m.dueBack) }) : t("holding.dueOn", { date: date(m.dueBack) })}`}
        </p>
        <ul className="mt-2 space-y-1">
          {m.items.map((i) => (
            <li key={i.id} className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className={i.status === "OUT" ? "text-charcoal" : "text-charcoal/55"}>
                {i.label}
                {i.description ? ` — ${i.description}` : ""}
                {i.value != null && <span className="text-charcoal/50"> · {formatPrice(i.value, currency)}</span>}
              </span>
              <span className={`text-xs ${i.status === "OUT" ? "font-medium text-gold-deep" : "text-charcoal/55"}`}>
                {i.status === "SOLD" && i.salePrice != null
                  ? t("holding.soldFor", { price: formatPrice(i.salePrice, currency) })
                  : scheduled && i.status === "OUT"
                    ? t("holding.status.HELD")
                    : t(`holding.status.${i.status}`)}
              </span>
            </li>
          ))}
        </ul>
      </li>
    );
  };

  return (
    <div>
      <p className="text-xs uppercase tracking-widest text-gold-deep">{tAccount("kicker")}</p>
      <h1 className="mt-2 font-serif text-3xl text-charcoal">{t("title")}</h1>
      <p className="mt-2 text-sm text-charcoal/70">
        {t("intro", { rate: promoter.commissionRate })}
      </p>

      <div className="mt-6">
        <CopyLinkButton value={link} />
        {!promoter.active && <p className="mt-2 text-sm text-red-700">{t("deactivated")}</p>}
      </div>

      {totals.length > 0 && (
        <div className="mt-6 space-y-3">
          {totals.map((tot) => (
            <div key={tot.currency} className="rounded-xl border border-border-subtle bg-surface p-4">
              <p className="text-sm text-charcoal">
                <span className="font-medium">{tot.currency}</span> — {t("totals", { earned: tot.earned.toFixed(2), pending: tot.pending.toFixed(2), requested: tot.requested.toFixed(2), paid: tot.paid.toFixed(2) })}
              </p>
              <div className="mt-3">
                {tot.eligible > 0 ? (
                  <RequestPayoutButton currency={tot.currency} amount={tot.eligible} />
                ) : (
                  <p className="text-xs text-charcoal/55">{t("nothingEligible")}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {(promoter.commissions.length > 0 || visits.total > 0) && (
        <div id="earnings" className="mt-6 scroll-mt-24 rounded-xl border border-border-subtle bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{t("earnings.title")}</p>
          <p className="mt-1 text-sm text-charcoal/60">{t("earnings.intro")}</p>
          {earnings.length === 0 && <p className="mt-3 text-sm text-charcoal/55">{t("earnings.none")}</p>}
          <div className="mt-4 space-y-8">
            {earnings.map((e) => (
              <PromoterEarningsChart key={e.currency} data={e} />
            ))}
            {visits.total > 0 && <PromoterVisitsChart data={visits} />}
          </div>
        </div>
      )}

      <div id="payouts" className="mt-6 scroll-mt-24 rounded-xl border border-border-subtle bg-surface p-5">
        <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{t("payouts.title")}</p>
        {promoter.payoutRequests.length === 0 ? (
          <p className="mt-2 text-sm text-charcoal/55">{t("payouts.none")}</p>
        ) : (
          <ul className="mt-3 divide-y divide-border-subtle text-sm">
            {promoter.payoutRequests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
                <span>
                  <span className="font-medium text-charcoal">{r.currency} {r.amount.toFixed(2)}</span>
                  <span className="ml-2 text-xs text-charcoal/55">
                    {r.status === "REQUESTED" ? t("payouts.requestedOn", { date: date(r.createdAt) }) : t("payouts.resolvedOn", { date: date(r.resolvedAt ?? r.createdAt) })}
                  </span>
                  {r.status === "PAID" && r.paymentReference && <span className="block text-xs text-charcoal/60">{t("payouts.reference", { ref: r.paymentReference })}</span>}
                </span>
                <span className={`rounded-full px-2 py-0.5 text-xs ${r.status === "PAID" ? "bg-green-50 text-green-800" : r.status === "DENIED" ? "bg-charcoal/5 text-charcoal/60" : "bg-amber-50 text-amber-900"}`}>
                  {t(`payouts.status.${r.status}`)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div id="items-out" className="mt-6 scroll-mt-24 rounded-xl border border-border-subtle bg-surface p-5">
        <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{t("holding.title")}</p>
        <p className="mt-1 text-sm text-charcoal/60">{t("holding.intro")}</p>
        {openMemos.length === 0 ? (
          <p className="mt-3 text-sm text-charcoal/55">{t("holding.none")}</p>
        ) : (
          <ul className="mt-3 space-y-3 text-sm text-charcoal/75">{openMemos.map(memoBlock)}</ul>
        )}
        {closedMemos.length > 0 && (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm text-charcoal/70">{t("holding.history", { count: closedMemos.length })}</summary>
            <ul className="mt-3 space-y-3 text-sm text-charcoal/75">{closedMemos.map(memoBlock)}</ul>
          </details>
        )}
      </div>

      <div className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
        <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{t("attributed")}</p>
        {promoter.commissions.length === 0 ? (
          <p className="mt-2 text-sm text-charcoal/55">{t("none")}</p>
        ) : (
          <ul className="mt-3 space-y-2 text-sm text-charcoal/75">
            {promoter.commissions.map((c) => (
              <li key={c.id}>
                {c.order.orderNumber} — {c.order.paidAt ? new Date(c.order.paidAt).toLocaleDateString(locale) : "—"} — <span className="font-medium text-charcoal">{c.currency} {c.commissionAmount.toFixed(2)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
