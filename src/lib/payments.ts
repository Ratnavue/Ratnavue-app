import type { OrderStatus, PaymentMethod } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { finalizePaidOrder, cancelPendingOrder, revertOrderToUnpaid, recomputeJewelryAvailability } from "@/lib/orders";
import { PAYMENT_EPSILON, balanceDue, isFullyPaid, recordOutstandingBalance, roundMoney, sumPayments } from "@/lib/payment-ledger";
import { formatPrice } from "@/lib/utils";

// Admin operations on an order's payments and payment status — the
// ledger is OrderPayment (prisma/schema.prisma), its arithmetic
// lib/payment-ledger.ts. Every status change goes through the existing
// order lifecycle (finalizePaidOrder, cancelPendingOrder,
// revertOrderToUnpaid) so stock, points and notifications stay consistent.
//
// The rule people can rely on: an order turns PAID by itself the moment
// its payments cover its total; it is never moved back automatically when
// money is taken away (a payment moved or deleted) — that is an admin's
// decision, made with the status control.

export type Actor = { id: string; role: "ADMIN" | "STAFF" };
export type PaymentResult = { ok: true; message?: string } | { ok: false; error: string };

/** The methods a payment can be recorded with (the admin form's choices). */
export const RECORDABLE_METHODS = ["CASH", "WIRE_TRANSFER", "PAYHERE_CARD", "COD"] as const satisfies readonly PaymentMethod[];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: "Cash",
  WIRE_TRANSFER: "Bank transfer",
  PAYHERE_CARD: "Card",
  COD: "Cash on delivery",
};

function money(amount: number, currency: string): string {
  return formatPrice(amount, currency === "LKR" ? "LKR" : "USD");
}

async function loadOrder(orderId: string) {
  return prisma.order.findUnique({ where: { id: orderId }, include: { payments: true, items: true } });
}
type LoadedOrder = NonNullable<Awaited<ReturnType<typeof loadOrder>>>;

/**
 * An order whose items were never (or are no longer) held for it — a failed
 * card payment releases nothing it reserved — can only be completed if none
 * of its one-of-a-kind items has been sold to someone else in the meantime.
 */
async function soldElsewhere(order: LoadedOrder): Promise<string | null> {
  for (const item of order.items) {
    if (item.jewelryVariantId) {
      const v = await prisma.jewelryVariant.findUnique({ where: { id: item.jewelryVariantId }, select: { stockStatus: true } });
      if (v?.stockStatus === "SOLD") return item.label;
    } else if (item.jewelryId) {
      const j = await prisma.jewelryPiece.findUnique({ where: { id: item.jewelryId }, select: { stockStatus: true } });
      if (j?.stockStatus === "SOLD") return item.label;
    } else if (item.gemstoneId) {
      const g = await prisma.gemstone.findUnique({ where: { id: item.gemstoneId }, select: { stockStatus: true } });
      if (g?.stockStatus === "SOLD") return item.label;
    }
  }
  return null;
}

/**
 * Moves an order to PAID once its payments cover its total — through
 * finalizePaidOrder the first time (items sold, points, receipt), or just
 * the status for an order that was paid before and reverted. Returns a
 * human note about what happened (or why it didn't).
 */
export async function settleIfFullyPaid(orderId: string, actor: Actor): Promise<string | undefined> {
  const order = await loadOrder(orderId);
  if (!order || !isFullyPaid(order.total, order.payments)) return undefined;

  switch (order.status) {
    case "PENDING_PAYMENT":
    case "PAYMENT_FAILED": {
      if (order.needsShippingDetails) return "Paid in full — it will be marked paid once the customer adds shipping details.";
      if (order.status === "PAYMENT_FAILED") {
        const taken = await soldElsewhere(order);
        if (taken) return `Paid in full, but ${taken} has since been sold elsewhere — the order was left as it is.`;
      }
      await finalizePaidOrder(order.id, { recordedById: actor.id });
      return "Paid in full — the order is now marked paid.";
    }
    case "PAYMENT_REVERSED":
      await prisma.order.update({ where: { id: order.id }, data: { status: "PAID" } });
      return "Paid in full again — the order is back to paid.";
    case "SHIPPED":
      // A cash-on-delivery order that shipped before its money came in.
      if (order.paidAt == null) {
        await finalizePaidOrder(order.id, { recordedById: actor.id });
        return "Paid in full.";
      }
      return undefined;
    default:
      return undefined;
  }
}

export async function recordPayment(
  orderId: string,
  input: { amount: number; method: PaymentMethod; reference?: string | null; note?: string | null; receivedAt?: Date | null },
  actor: Actor,
): Promise<PaymentResult> {
  const order = await loadOrder(orderId);
  if (!order) return { ok: false, error: "Order not found." };
  if (order.status === "CANCELLED") return { ok: false, error: "This order is cancelled — it can't take payments." };
  const amount = roundMoney(input.amount);
  if (!(amount > 0)) return { ok: false, error: "Enter an amount above zero." };

  const owed = balanceDue(order.total, order.payments);
  if (owed <= PAYMENT_EPSILON) return { ok: false, error: "This order is already paid in full." };
  if (amount > owed + PAYMENT_EPSILON) return { ok: false, error: `That's more than the ${money(owed, order.currency)} still owed.` };

  await prisma.orderPayment.create({
    data: {
      orderId: order.id,
      amount,
      method: input.method,
      reference: input.reference?.trim() || null,
      note: input.note?.trim() || null,
      receivedAt: input.receivedAt ?? new Date(),
      recordedById: actor.id,
    },
  });

  const settled = await settleIfFullyPaid(order.id, actor);
  const left = roundMoney(owed - amount);
  return { ok: true, message: settled ?? `Recorded — ${money(left, order.currency)} still owed.` };
}

/**
 * Moves a payment to another order (it was paid against the wrong one).
 * Same currency only, and never more than the target still owes. The
 * target turns PAID if this covers it; the source order's status is left
 * for the admin to decide (see the module comment).
 */
export async function movePayment(paymentId: string, targetOrderNumber: string, actor: Actor, reason?: string | null): Promise<PaymentResult> {
  const payment = await prisma.orderPayment.findUnique({ where: { id: paymentId }, include: { order: { include: { payments: true } } } });
  if (!payment) return { ok: false, error: "Payment not found." };
  const target = await prisma.order.findUnique({ where: { orderNumber: targetOrderNumber.trim().toUpperCase() }, include: { payments: true } });
  if (!target) return { ok: false, error: `No order ${targetOrderNumber.trim()}.` };
  if (target.id === payment.orderId) return { ok: false, error: "That's the order it's already on." };
  if (target.currency !== payment.order.currency) return { ok: false, error: `${target.orderNumber} is in ${target.currency}, this payment is in ${payment.order.currency}.` };
  if (target.status === "CANCELLED") return { ok: false, error: `${target.orderNumber} is cancelled.` };
  const owed = balanceDue(target.total, target.payments);
  if (payment.amount > owed + PAYMENT_EPSILON) {
    return { ok: false, error: `${target.orderNumber} only owes ${money(owed, target.currency)} — this payment is ${money(payment.amount, target.currency)}.` };
  }

  const why = reason?.trim();
  await prisma.orderPayment.update({
    where: { id: payment.id },
    data: {
      orderId: target.id,
      movedFromOrderNumber: payment.order.orderNumber,
      movedAt: new Date(),
      note: why ? [payment.note, `Moved: ${why}`].filter(Boolean).join(" · ") : payment.note,
    },
  });

  const settled = await settleIfFullyPaid(target.id, actor);
  const sourceOwed = balanceDue(payment.order.total, payment.order.payments.filter((p) => p.id !== payment.id));
  const sourceNote = sourceOwed > PAYMENT_EPSILON ? ` ${payment.order.orderNumber} now has ${money(sourceOwed, payment.order.currency)} owing — change its status if needed.` : "";
  return { ok: true, message: `Moved to ${target.orderNumber}.${settled ? ` ${settled}` : ""}${sourceNote}` };
}

/** Deletes a payment recorded by mistake. The order's status is left as it is (see the module comment). */
export async function deletePayment(paymentId: string): Promise<PaymentResult> {
  const payment = await prisma.orderPayment.findUnique({ where: { id: paymentId }, include: { order: { include: { payments: true } } } });
  if (!payment) return { ok: false, error: "Payment not found." };
  await prisma.orderPayment.delete({ where: { id: payment.id } });
  const owed = balanceDue(payment.order.total, payment.order.payments.filter((p) => p.id !== payment.id));
  return { ok: true, message: owed > PAYMENT_EPSILON ? `Deleted — ${money(owed, payment.order.currency)} now owing.` : "Deleted." };
}

/** The payment statuses an admin can move an order to from where it is now. */
export function statusChangesFrom(status: OrderStatus): ("PAID" | "PAYMENT_REVERSED" | "CANCELLED")[] {
  switch (status) {
    case "PENDING_PAYMENT":
    case "PAYMENT_FAILED":
      return ["PAID", "CANCELLED"];
    case "PAYMENT_REVERSED":
      return ["PAID", "CANCELLED"];
    case "PAID":
      return ["PAYMENT_REVERSED"];
    default:
      return [];
  }
}

/**
 * An admin moving an order between payment statuses:
 *  - PAID: from unpaid or failed, through the normal paid pipeline (any
 *    balance not yet recorded is recorded as a payment); from reversed,
 *    the status only — everything else already happened the first time.
 *  - PAYMENT_REVERSED: from paid, with a reason (revertOrderToUnpaid).
 *  - CANCELLED: from unpaid, failed or reversed, releasing its items —
 *    only once no payments are left on it (move or delete them first), so
 *    money is never left on a cancelled order.
 */
export async function changeOrderStatus(
  orderId: string,
  target: "PAID" | "PAYMENT_REVERSED" | "CANCELLED",
  actor: Actor,
  reason?: string | null,
): Promise<PaymentResult> {
  const order = await loadOrder(orderId);
  if (!order) return { ok: false, error: "Order not found." };
  if (!statusChangesFrom(order.status).includes(target)) return { ok: false, error: "That change isn't possible from this order's current status." };

  if (target === "PAID") {
    if (order.status === "PAYMENT_REVERSED") {
      await recordOutstandingBalance(order, { method: order.paymentMethod, reference: null, note: "Recorded when the order was marked paid again.", recordedById: actor.id });
      await prisma.order.update({ where: { id: order.id }, data: { status: "PAID" } });
      return { ok: true, message: "Marked paid again." };
    }
    if (order.needsShippingDetails) return { ok: false, error: "The customer hasn't added shipping details for this order yet." };
    if (order.status === "PAYMENT_FAILED") {
      const taken = await soldElsewhere(order);
      if (taken) return { ok: false, error: `${taken} has since been sold elsewhere.` };
    }
    await finalizePaidOrder(order.id, { recordedById: actor.id });
    return { ok: true, message: "Marked paid." };
  }

  if (target === "PAYMENT_REVERSED") {
    const why = reason?.trim();
    if (!why) return { ok: false, error: "A reason is required." };
    const result = await revertOrderToUnpaid(order.id, { byUserId: actor.id, byUserRole: actor.role, reason: why });
    return result.ok ? { ok: true, message: "Reverted to unpaid. Move or delete its payments if the money didn't land." } : { ok: false, error: result.error ?? "Couldn't revert this order." };
  }

  // CANCELLED
  const held = sumPayments(order.payments);
  if (held > PAYMENT_EPSILON) {
    return { ok: false, error: `It still has ${money(held, order.currency)} in payments — move or delete them first.` };
  }
  if (order.status === "PENDING_PAYMENT") {
    const { cancelled } = await cancelPendingOrder(order.id);
    if (!cancelled) return { ok: false, error: "This order couldn't be cancelled." };
  } else {
    // Failed: its items may still be held for it. Reversed: they were sold
    // to it and stay SOLD until now. Either way they go back on sale.
    await releaseItems(order, order.status === "PAYMENT_REVERSED" ? "SOLD" : "RESERVED");
    await prisma.order.update({ where: { id: order.id }, data: { status: "CANCELLED" } });
  }
  if (order.auctionId) {
    await prisma.auction.updateMany({ where: { id: order.auctionId, status: "WON" }, data: { status: "EXPIRED" } });
  }
  return { ok: true, message: "Cancelled — its items are back on sale." };
}

/** Puts an order's items back on sale, from the given state only (never touches an item in any other state). */
async function releaseItems(order: LoadedOrder, from: "RESERVED" | "SOLD"): Promise<void> {
  const gemstoneIds = order.items.map((i) => i.gemstoneId).filter((id): id is string => id != null);
  const variantItems = order.items.filter((i) => i.jewelryVariantId != null);
  const plainJewelryIds = order.items.filter((i) => i.jewelryId != null && i.jewelryVariantId == null).map((i) => i.jewelryId!);
  if (gemstoneIds.length > 0) await prisma.gemstone.updateMany({ where: { id: { in: gemstoneIds }, stockStatus: from }, data: { stockStatus: "AVAILABLE" } });
  if (plainJewelryIds.length > 0) await prisma.jewelryPiece.updateMany({ where: { id: { in: plainJewelryIds }, stockStatus: from }, data: { stockStatus: "AVAILABLE" } });
  if (variantItems.length > 0) {
    await prisma.jewelryVariant.updateMany({ where: { id: { in: variantItems.map((i) => i.jewelryVariantId!) }, stockStatus: from }, data: { stockStatus: "AVAILABLE" } });
    await recomputeJewelryAvailability(prisma, variantItems.map((i) => i.jewelryId!));
  }
}
