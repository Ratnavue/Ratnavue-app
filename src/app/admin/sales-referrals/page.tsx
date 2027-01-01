import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { summarizePromoterCommissions } from "@/lib/sales-referrals";
import { visitDay } from "@/lib/visits-shared";
import { SalesReferralManager, type PromoterSummary } from "@/components/admin/SalesReferralManager";
import { SalesReferralPayoutQueue, type PayoutRequestRow } from "@/components/admin/SalesReferralPayoutQueue";

export default async function AdminSalesReferralsPage() {
  const t = await getTranslations("admin.salesReferrals");
  const appUrl = process.env.AUTH_URL ?? "http://localhost:3000";

  const now = new Date();
  // Visits to each promoter's link (lib/referral-visits.ts): the last 30
  // Sri Lanka days, today included, and since counting began.
  const last30 = visitDay(new Date(now.getTime() - 29 * 24 * 3600 * 1000));
  const [promoterRows, payoutRows, visitsAll, visitsRecent] = await Promise.all([
    prisma.salesReferralPromoter.findMany({
      include: {
        user: { select: { name: true, email: true } },
        commissions: { select: { currency: true, commissionAmount: true, eligibleAt: true, payoutRequestId: true, payoutRequest: { select: { status: true } } } },
        // What they have out with them now (lib/promoter-memos.ts).
        memos: {
          where: { items: { some: { status: "OUT" } } },
          select: { id: true, number: true, customerName: true, dueBack: true, goesOutOn: true, wentOutAt: true, items: { where: { status: "OUT" }, select: { label: true } } },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.salesReferralPayoutRequest.findMany({
      where: { status: "REQUESTED" },
      include: { promoter: { include: { user: { select: { name: true, email: true } } } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.salesReferralVisitDay.groupBy({ by: ["promoterId"], _sum: { visits: true } }),
    prisma.salesReferralVisitDay.groupBy({ by: ["promoterId"], where: { day: { gte: last30 } }, _sum: { visits: true } }),
  ]);
  const visitTotals = (rows: typeof visitsAll) => new Map(rows.map((r) => [r.promoterId, r._sum.visits ?? 0]));
  const allVisits = visitTotals(visitsAll);
  const recentVisits = visitTotals(visitsRecent);

  const promoters: PromoterSummary[] = promoterRows.map((p) => {
    // "pending" here is everything not yet on a payout request (eligible or
    // still in its 30-day hold), so pending + requested + paid = earned.
    const totals = summarizePromoterCommissions(p.commissions, now).map((t) => ({
      currency: t.currency,
      earned: t.earned,
      pending: t.eligible + t.pending,
      requested: t.requested,
      paid: t.paid,
    }));
    return {
      id: p.id,
      name: p.user.name,
      email: p.user.email,
      active: p.active,
      link: `${appUrl}/?ref=${p.token}`,
      salesCount: p.commissions.length,
      visits: { recent: recentVisits.get(p.id) ?? 0, total: allVisits.get(p.id) ?? 0 },
      commissionRate: p.commissionRate,
      totals,
      itemsOut: p.memos.map((m) => ({
        id: m.id,
        number: m.number,
        customerName: m.customerName,
        dueBack: m.dueBack?.toISOString() ?? null,
        // Scheduled for a later day (lib/promoter-memos.ts): held, not out yet.
        goesOutOn: m.wentOutAt == null ? (m.goesOutOn?.toISOString().slice(0, 10) ?? null) : null,
        overdue: m.wentOutAt != null && m.dueBack != null && m.dueBack < now,
        items: m.items.map((i) => i.label),
      })),
    };
  });

  const payoutRequests: PayoutRequestRow[] = payoutRows.map((r) => ({
    id: r.id,
    promoterName: r.promoter.user.name ?? r.promoter.user.email,
    currency: r.currency,
    amount: r.amount,
    createdAt: r.createdAt.toISOString(),
  }));

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>
          <p className="mt-1 text-sm text-charcoal/60">{t("intro")}</p>
        </div>
        <Link href="/admin/sales-referrals/payouts" className="rounded-md border border-border-subtle px-3 py-1.5 text-sm text-charcoal hover:border-gold">
          {t("payouts.open")}
        </Link>
      </div>

      <div className="mt-6">
        <SalesReferralPayoutQueue requests={payoutRequests} />
      </div>
      <div className="mt-6">
        <SalesReferralManager promoters={promoters} />
      </div>
    </div>
  );
}
