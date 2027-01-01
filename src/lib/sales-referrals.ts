import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { accountRecipients, sendEmail, SUPPORT_EMAIL } from "@/lib/email";
import { payoutPaidEmail } from "@/lib/email-templates";
import { emailTranslator } from "@/lib/email-i18n";

export { SALES_REF_COOKIE, SALES_REF_COOKIE_MAX_AGE_SECONDS } from "@/lib/sales-referrals-shared";

const PAYOUT_ELIGIBLE_AFTER_DAYS = 30;

export async function getActivePromoterIdByToken(token: string): Promise<string | null> {
  const promoter = await prisma.salesReferralPromoter.findUnique({ where: { token }, select: { id: true, active: true } });
  return promoter?.active ? promoter.id : null;
}

/** A signed-in account's own referral code, if it's an active promoter:
 * the storefront then offers "copy my referral link" (account menu,
 * product pages). Null for everyone else. */
export async function getActivePromoterToken(userId: string | undefined | null): Promise<string | null> {
  if (!userId) return null;
  const promoter = await prisma.salesReferralPromoter.findUnique({ where: { userId }, select: { token: true, active: true } });
  return promoter?.active ? promoter.token : null;
}

interface CommissionOrderItem {
  quantity: number;
  lineTotal: number;
  gemstone: { costPrice: number | null } | null;
  jewelry: { costPrice: number | null } | null;
  jewelryVariant: { costPrice: number | null } | null;
}

// Same per-item cost fallback chain (variant override, else the piece's
// own costPrice) as gem-dig.ts's orderProfit — an item with no recorded
// cost contributes $0 cost here too, never a free pass to inflate the
// promoter's commission.
function totalItemCost(items: CommissionOrderItem[]): number {
  let cost = 0;
  for (const item of items) {
    const unitCost = item.jewelryVariant?.costPrice ?? item.gemstone?.costPrice ?? item.jewelry?.costPrice ?? null;
    if (unitCost != null) cost += unitCost * item.quantity;
  }
  return cost;
}

export const DEFAULT_COMMISSION_RATE = 50;

/** profit = total - item cost - the order's own real VAT - the order's
 * own real handling fee (never a fixed/guessed rate), floored at 0.
 * Commission is the promoter's rate (percent) of that. */
export function computeSalesReferralCommission(
  order: { total: number; taxAmount: number; handlingFeeAmount: number },
  items: CommissionOrderItem[],
  ratePercent: number = DEFAULT_COMMISSION_RATE,
): { profit: number; commissionAmount: number } {
  const cost = totalItemCost(items);
  const profit = Math.max(0, order.total - cost - order.taxAmount - order.handlingFeeAmount);
  return { profit, commissionAmount: (profit * ratePercent) / 100 };
}

/** Called once from finalizePaidOrder (lib/orders.ts), after the order's
 * own PAID-guard already ensures this runs at most once per order — no
 * extra idempotency check needed here beyond that. Silently does
 * nothing for an order with no attribution, a since-deactivated
 * promoter, or zero profit (no commission row is worth tracking for a
 * $0 payout, same "skip rather than show a hollow reward" reasoning as
 * isGemDigEligible). */
export async function settleSalesReferralCommission(order: {
  id: string;
  referredByPromoterId: string | null;
  currency: string;
  total: number;
  taxAmount: number;
  handlingFeeAmount: number;
  paidAt: Date | null;
}): Promise<void> {
  if (!order.referredByPromoterId) return;
  const promoter = await prisma.salesReferralPromoter.findUnique({ where: { id: order.referredByPromoterId }, select: { active: true, commissionRate: true } });
  if (!promoter?.active) return;

  const full = await prisma.order.findUnique({
    where: { id: order.id },
    select: {
      items: {
        select: {
          quantity: true,
          lineTotal: true,
          gemstone: { select: { costPrice: true } },
          jewelry: { select: { costPrice: true } },
          jewelryVariant: { select: { costPrice: true } },
        },
      },
    },
  });
  if (!full) return;

  const rate = promoter.commissionRate;
  const { profit, commissionAmount } = computeSalesReferralCommission(order, full.items, rate);
  if (commissionAmount <= 0) return;

  const eligibleAt = new Date((order.paidAt ?? new Date()).getTime() + PAYOUT_ELIGIBLE_AFTER_DAYS * 24 * 60 * 60 * 1000);
  await prisma.salesReferralCommission.create({
    data: { promoterId: order.referredByPromoterId, orderId: order.id, currency: order.currency, orderTotal: order.total, profit, rate, commissionAmount, eligibleAt },
  });
}

// ---------- Promoter management (admin) ----------

export async function designatePromoter(userId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await prisma.salesReferralPromoter.create({ data: { userId } });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { ok: false, error: "This user is already a sales referral promoter." };
    }
    throw err;
  }
  return { ok: true };
}

/** Whether a profit share (percent) is one an admin may set. */
export function isValidCommissionRate(rate: number): boolean {
  return Number.isFinite(rate) && rate >= 0 && rate <= 100;
}

/** A promoter's profit share from now on; earlier commissions keep theirs. */
export async function setPromoterCommissionRate(promoterId: string, rate: number): Promise<void> {
  await prisma.salesReferralPromoter.update({ where: { id: promoterId }, data: { commissionRate: Math.round(rate * 100) / 100 } });
}

// Never a hard delete: SalesReferralCommission/SalesReferralPayoutRequest
// both reference a promoter with ON DELETE RESTRICT, so a promoter with
// any real history can't be deleted out from under it anyway —
// deactivating keeps their link dead (checkout attribution stops
// resolving) without losing that history, same "flag don't destroy"
// reasoning as every other active/inactive toggle in this app.
export async function setPromoterActive(promoterId: string, active: boolean): Promise<void> {
  await prisma.salesReferralPromoter.update({ where: { id: promoterId }, data: { active } });
}

// ---------- Payout requests ----------

export interface PromoterCurrencyTotals {
  currency: string;
  earned: number;
  eligible: number;
  pending: number;
  /** On a payout request that has not been resolved yet. */
  requested: number;
  paid: number;
}

/**
 * Per-currency commission totals, shared by the promoter's own page and
 * the admin promoter list. Unrequested commissions are eligible (past
 * eligibleAt) or pending; requested ones are "requested" until the payout
 * request is PAID. A DENIED request releases its commissions
 * (payoutRequestId goes back to null), so they count as unrequested again.
 */
export function summarizePromoterCommissions(
  commissions: { currency: string; commissionAmount: number; eligibleAt: Date; payoutRequestId: string | null; payoutRequest: { status: string } | null }[],
  now: Date,
): PromoterCurrencyTotals[] {
  const byCurrency = new Map<string, PromoterCurrencyTotals>();
  for (const c of commissions) {
    const bucket = byCurrency.get(c.currency) ?? { currency: c.currency, earned: 0, eligible: 0, pending: 0, requested: 0, paid: 0 };
    bucket.earned += c.commissionAmount;
    if (c.payoutRequestId == null) {
      if (c.eligibleAt <= now) bucket.eligible += c.commissionAmount;
      else bucket.pending += c.commissionAmount;
    } else if (c.payoutRequest?.status === "PAID") {
      bucket.paid += c.commissionAmount;
    } else {
      bucket.requested += c.commissionAmount;
    }
    byCurrency.set(c.currency, bucket);
  }
  return [...byCurrency.values()];
}

export interface EligibleCommissionsSummary {
  currency: string;
  amount: number;
  count: number;
}

export async function getEligibleUnpaidCommissions(promoterId: string): Promise<EligibleCommissionsSummary[]> {
  const rows = await prisma.salesReferralCommission.groupBy({
    by: ["currency"],
    where: { promoterId, payoutRequestId: null, eligibleAt: { lte: new Date() } },
    _sum: { commissionAmount: true },
    _count: { _all: true },
  });
  return rows.map((r) => ({ currency: r.currency, amount: r._sum.commissionAmount ?? 0, count: r._count._all }));
}

/** Bundles every currently-eligible, not-yet-requested commission in one
 * currency into a new payout request — the whole select+link happens in
 * one transaction so two concurrent requests can't double-claim the same
 * commission, same conditional-claim discipline checkout.ts/
 * discount-codes.ts already use for their own races. */
export async function requestSalesReferralPayout(promoterId: string, currency: string): Promise<{ ok: true } | { ok: false; error: string }> {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.salesReferralCommission.findMany({
      where: { promoterId, currency, payoutRequestId: null, eligibleAt: { lte: new Date() } },
      select: { id: true, commissionAmount: true },
    });
    if (rows.length === 0) return { ok: false, error: "Nothing is eligible for payout yet." };
    const amount = rows.reduce((sum, r) => sum + r.commissionAmount, 0);
    const payout = await tx.salesReferralPayoutRequest.create({ data: { promoterId, currency, amount } });
    await tx.salesReferralCommission.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { payoutRequestId: payout.id } });
    return { ok: true };
  });
}

export type PayoutResult = { ok: true } | { ok: false; error: "notWaiting" | "nothingEligible" };

/** Resolves a waiting request. Denying unlinks the commissions (not
 * deleted) rather than destroying them, so they're simply eligible for a
 * future payout request again. Only a request still REQUESTED changes, so
 * a double click or a stale page can't pay a denied one or deny a paid
 * one. A paid one is emailed to the promoter. */
export async function resolveSalesReferralPayout(
  payoutId: string,
  resolution: "PAID" | "DENIED",
  opts: { paymentReference?: string; adminNotes?: string } = {},
): Promise<PayoutResult> {
  const changed = await prisma.$transaction(async (tx) => {
    const res = await tx.salesReferralPayoutRequest.updateMany({
      where: { id: payoutId, status: "REQUESTED" },
      data: { status: resolution, paymentReference: opts.paymentReference, adminNotes: opts.adminNotes, resolvedAt: new Date() },
    });
    if (res.count !== 1) return false;
    if (resolution === "DENIED") {
      await tx.salesReferralCommission.updateMany({ where: { payoutRequestId: payoutId }, data: { payoutRequestId: null } });
    }
    return true;
  });
  if (!changed) return { ok: false, error: "notWaiting" };
  if (resolution === "PAID") await emailPayoutPaid(payoutId);
  return { ok: true };
}

/** The admin pays a promoter what's eligible in one currency without
 * waiting for them to ask: the same claim as a request, recorded as paid
 * at once, and emailed to the promoter. */
export async function payPromoterNow(
  promoterId: string,
  currency: string,
  opts: { paymentReference?: string; adminNotes?: string } = {},
): Promise<PayoutResult & { payoutId?: string }> {
  const payoutId = await prisma.$transaction(async (tx) => {
    const rows = await tx.salesReferralCommission.findMany({
      where: { promoterId, currency, payoutRequestId: null, eligibleAt: { lte: new Date() } },
      select: { id: true, commissionAmount: true },
    });
    if (rows.length === 0) return null;
    const amount = rows.reduce((sum, r) => sum + r.commissionAmount, 0);
    const payout = await tx.salesReferralPayoutRequest.create({
      data: { promoterId, currency, amount, status: "PAID", paymentReference: opts.paymentReference, adminNotes: opts.adminNotes, resolvedAt: new Date() },
    });
    // Conditional, like a request: a commission claimed meanwhile rolls this back.
    const linked = await tx.salesReferralCommission.updateMany({ where: { id: { in: rows.map((r) => r.id) }, payoutRequestId: null }, data: { payoutRequestId: payout.id } });
    if (linked.count !== rows.length) throw new Error("PAYOUT_RACE");
    return payout.id;
  }).catch((error) => {
    if (error instanceof Error && error.message === "PAYOUT_RACE") return null;
    throw error;
  });
  if (!payoutId) return { ok: false, error: "nothingEligible" };
  await emailPayoutPaid(payoutId);
  return { ok: true, payoutId };
}

/** "Your payout has been sent", to the promoter in their language. Best-effort. */
async function emailPayoutPaid(payoutId: string): Promise<void> {
  try {
    const payout = await prisma.salesReferralPayoutRequest.findUniqueOrThrow({
      where: { id: payoutId },
      select: { amount: true, currency: true, paymentReference: true, promoter: { select: { user: { select: { email: true, secondaryEmail: true, locale: true } } } } },
    });
    const user = payout.promoter.user;
    const content = payoutPaidEmail({ amount: `${payout.currency} ${payout.amount.toFixed(2)}`, reference: payout.paymentReference }, await emailTranslator(user.locale ?? "en"));
    const result = await sendEmail({ to: accountRecipients(user), ...content, replyTo: SUPPORT_EMAIL });
    if (!result.ok) console.warn(`Payout email not sent for ${payoutId}: ${result.error}`);
  } catch (error) {
    console.warn(`Payout email failed for ${payoutId}:`, error);
  }
}
