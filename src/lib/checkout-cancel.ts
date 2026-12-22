import { prisma } from "@/lib/prisma";
import { cancelPendingOrder } from "@/lib/orders";

/**
 * A card checkout the customer backed out of on PayHere (the
 * /checkout/cancel page it sends them back to). Only the order's own
 * account may cancel it, and only while it's still unpaid. This is a plain
 * server function, not a server action, so it can't be called from outside
 * that page. The cart is left as it was, so they can try again.
 */
export async function cancelOwnUnpaidCardOrder(orderId: string, userId: string): Promise<{ cancelled: boolean }> {
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { userId: true, status: true, paymentMethod: true } });
  if (!order || order.userId !== userId) return { cancelled: false };
  // A bank-transfer or cash-on-delivery order is held for the customer and
  // released from their orders page or by an admin, never from here.
  if (order.status !== "PENDING_PAYMENT" || order.paymentMethod !== "PAYHERE_CARD") return { cancelled: false };
  // Their own doing: no "your order was cancelled" notification or email.
  return cancelPendingOrder(orderId, { notifyCustomer: false });
}
