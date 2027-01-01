import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { summarizePromoterCommissions } from "@/lib/sales-referrals";
import { SalesReferralPayoutQueue, type PayoutRequestRow } from "@/components/admin/SalesReferralPayoutQueue";
import { PromoterPayoutBalances, type PayoutBalanceRow } from "@/components/admin/PromoterPayoutBalances";
import { Pagination } from "@/components/ui/Pagination";
import { CARD_TABLE, CARD_THEAD, CARD_TBODY, CARD_TR, CARD_TD, CARD_FIRST } from "@/components/admin/responsive-table";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 25;
const STATUS_STYLES: Record<string, string> = {
  PAID: "bg-green-50 text-green-800",
  DENIED: "bg-charcoal/5 text-charcoal/60",
  REQUESTED: "bg-amber-50 text-amber-900",
};

/** Promoter payouts in one place: what's owed, requests waiting, paying
 * what's ready without a request, and every payout made. Admin-only (the
 * admin layout; no staff area opens it). */
export default async function PromoterPayoutsPage({ searchParams }: PageProps<"/admin/sales-referrals/payouts">) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const promoterFilter = typeof sp.promoter === "string" && sp.promoter ? sp.promoter : undefined;
  const [t, locale] = await Promise.all([getTranslations("admin.salesReferrals.payouts"), getLocale()]);
  const now = new Date();

  const historyWhere = { status: { in: ["PAID" as const, "DENIED" as const] }, ...(promoterFilter ? { promoterId: promoterFilter } : {}) };
  const [promoters, waiting, history, historyTotal] = await Promise.all([
    prisma.salesReferralPromoter.findMany({
      include: {
        user: { select: { name: true, email: true } },
        commissions: { select: { currency: true, commissionAmount: true, eligibleAt: true, payoutRequestId: true, payoutRequest: { select: { status: true } } } },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.salesReferralPayoutRequest.findMany({
      where: { status: "REQUESTED" },
      include: { promoter: { include: { user: { select: { name: true, email: true } } } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.salesReferralPayoutRequest.findMany({
      where: historyWhere,
      include: { promoter: { include: { user: { select: { name: true, email: true } } } } },
      orderBy: [{ resolvedAt: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.salesReferralPayoutRequest.count({ where: historyWhere }),
  ]);

  const nameOf = (p: { user: { name: string | null; email: string } }) => p.user.name ?? p.user.email;

  const balances: PayoutBalanceRow[] = promoters.flatMap((p) =>
    summarizePromoterCommissions(p.commissions, now).map((tot) => {
      const next = p.commissions
        .filter((c) => c.currency === tot.currency && c.payoutRequestId == null && c.eligibleAt > now)
        .reduce<Date | null>((min, c) => (min == null || c.eligibleAt < min ? c.eligibleAt : min), null);
      return {
        promoterId: p.id,
        name: nameOf(p),
        currency: tot.currency,
        ready: tot.eligible,
        onHold: tot.pending,
        nextReadyAt: next?.toISOString() ?? null,
        requested: tot.requested,
        paid: tot.paid,
      };
    }),
  );
  // Whoever can be paid now first.
  balances.sort((a, b) => Number(b.ready > 0) - Number(a.ready > 0) || b.ready - a.ready);

  // Across every promoter, per currency.
  const totals = new Map<string, { owed: number; ready: number; paid: number }>();
  for (const b of balances) {
    const sum = totals.get(b.currency) ?? { owed: 0, ready: 0, paid: 0 };
    sum.owed += b.ready + b.onHold + b.requested;
    sum.ready += b.ready;
    sum.paid += b.paid;
    totals.set(b.currency, sum);
  }

  const requests: PayoutRequestRow[] = waiting.map((r) => ({ id: r.id, promoterName: nameOf(r.promoter), currency: r.currency, amount: r.amount, createdAt: r.createdAt.toISOString() }));
  const totalPages = Math.max(1, Math.ceil(historyTotal / PAGE_SIZE));
  const date = (d: Date | null) => (d ? d.toLocaleDateString(locale) : "—");

  return (
    <div>
      <Link href="/admin/sales-referrals" className="text-sm text-charcoal/60 hover:text-gold-deep">← {t("back")}</Link>
      <h1 className="mt-2 font-serif text-3xl text-charcoal">{t("title")}</h1>
      <p className="mt-1 text-sm text-charcoal/60">{t("intro")}</p>

      {totals.size > 0 && (
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {[...totals.entries()].flatMap(([currency, sum]) => [
            { key: `${currency}-ready`, label: t("totals.ready", { currency }), value: sum.ready, strong: sum.ready > 0 },
            { key: `${currency}-owed`, label: t("totals.owed", { currency }), value: sum.owed, strong: false },
            { key: `${currency}-paid`, label: t("totals.paid", { currency }), value: sum.paid, strong: false },
          ]).map((tile) => (
            <div key={tile.key} className={cn("rounded-xl border bg-surface p-4", tile.strong ? "border-gold/60" : "border-border-subtle")}>
              <p className="font-serif text-2xl text-charcoal">{tile.value.toFixed(2)}</p>
              <p className="mt-1 text-sm text-charcoal/65">{tile.label}</p>
            </div>
          ))}
        </div>
      )}

      <div className="mt-6">
        <SalesReferralPayoutQueue requests={requests} />
      </div>

      <div className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
        <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{t("balances.heading")}</p>
        <p className="mt-1 text-sm text-charcoal/60">{t("balances.intro")}</p>
        <PromoterPayoutBalances rows={balances} />
      </div>

      <div className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{t("history.heading")}</p>
          {promoters.length > 1 && (
            <form method="get" className="flex items-center gap-2">
              <label htmlFor="payout-promoter" className="sr-only">{t("history.promoter")}</label>
              <select id="payout-promoter" name="promoter" defaultValue={promoterFilter ?? ""} className="rounded-md border border-border-subtle bg-surface px-2 py-1 text-sm">
                <option value="">{t("history.allPromoters")}</option>
                {promoters.map((p) => (
                  <option key={p.id} value={p.id}>{nameOf(p)}</option>
                ))}
              </select>
              <button type="submit" className="rounded-md border border-border-subtle px-3 py-1 text-sm hover:border-gold">{t("history.show")}</button>
            </form>
          )}
        </div>
        {history.length === 0 ? (
          <p className="mt-2 text-sm text-charcoal/55">{t("history.none")}</p>
        ) : (
          <table className={cn(CARD_TABLE, "mt-3")}>
            <thead className={CARD_THEAD}>
              <tr>
                <th className="px-4 py-3">{t("history.col.date")}</th>
                <th className="px-4 py-3">{t("history.col.promoter")}</th>
                <th className="px-4 py-3">{t("history.col.amount")}</th>
                <th className="px-4 py-3">{t("history.col.status")}</th>
                <th className="px-4 py-3">{t("history.col.reference")}</th>
              </tr>
            </thead>
            <tbody className={CARD_TBODY}>
              {history.map((h) => (
                <tr key={h.id} className={CARD_TR}>
                  <td className={cn(CARD_TD, CARD_FIRST)}>{date(h.resolvedAt ?? h.createdAt)}</td>
                  <td data-label={t("history.col.promoter")} className={CARD_TD}>{nameOf(h.promoter)}</td>
                  <td data-label={t("history.col.amount")} className={cn(CARD_TD, "font-medium text-charcoal")}>{h.currency} {h.amount.toFixed(2)}</td>
                  <td data-label={t("history.col.status")} className={CARD_TD}>
                    <span className={cn("rounded-full px-2 py-0.5 text-xs", STATUS_STYLES[h.status])}>{t(`history.status.${h.status}`)}</span>
                  </td>
                  <td data-label={t("history.col.reference")} className={cn(CARD_TD, "text-charcoal/70")}>
                    {h.paymentReference ?? "—"}
                    {h.adminNotes && <span className="block text-xs text-charcoal/55">{h.adminNotes}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pagination currentPage={page} totalPages={totalPages} searchParams={sp} />
      </div>
    </div>
  );
}
