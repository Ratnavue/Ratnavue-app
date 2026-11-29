import type { PaymentMethod } from "@prisma/client";
import { prisma } from "@/lib/prisma";

// The payments ledger's arithmetic (see OrderPayment in prisma/schema.prisma).
// Kept free of the order lifecycle (lib/orders.ts imports this, and
// lib/payments.ts builds the admin operations on both).

/** Below this, an amount is treated as zero — float sums of cents never land exactly. */
export const PAYMENT_EPSILON = 0.005;

/** Rounds to cents. */
export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function sumPayments(payments: readonly { amount: number }[]): number {
  return roundMoney(payments.reduce((sum, p) => sum + p.amount, 0));
}

/** What's still owed on an order (never negative). */
export function balanceDue(total: number, payments: readonly { amount: number }[]): number {
  return Math.max(0, roundMoney(total - sumPayments(payments)));
}

export function isFullyPaid(total: number, payments: readonly { amount: number }[]): boolean {
  return balanceDue(total, payments) <= PAYMENT_EPSILON;
}

/**
 * Records whatever part of an order's total isn't yet covered by its
 * payments as one more payment — called when an order is marked paid by a
 * route that doesn't itself record money (PayHere's webhook, the "mark
 * paid" button, a COD collection), so every paid order's payments add up to
 * its total. A no-op when the payments already cover it.
 */
export async function recordOutstandingBalance(
  order: { id: string; total: number },
  input: { method: PaymentMethod; reference: string | null; note: string; recordedById: string | null },
): Promise<void> {
  const agg = await prisma.orderPayment.aggregate({ where: { orderId: order.id }, _sum: { amount: true } });
  const outstanding = roundMoney(order.total - (agg._sum.amount ?? 0));
  if (outstanding <= PAYMENT_EPSILON) return;
  await prisma.orderPayment.create({
    data: {
      orderId: order.id,
      amount: outstanding,
      method: input.method,
      reference: input.reference,
      note: input.note,
      recordedById: input.recordedById,
    },
  });
}
