import { prisma } from "@/lib/prisma";
import { cancelPendingOrder } from "@/lib/orders";

// A card order is created when the customer is sent to PayHere, before
// they pay. If they close the tab instead of paying or pressing Cancel,
// it would sit "awaiting payment" for ever. After this long it is
// cancelled for them: no one takes that long at PayHere's card form.
export const CARD_ORDER_TIMEOUT_HOURS = 3;

// Vercel runs our cron only once a day, so the sweep also runs whenever
// someone opens the orders pages or starts a checkout — but at most this
// often per server instance, as it costs a query.
const SWEEP_EVERY_MS = 5 * 60 * 1000;
let lastSweep = 0;

/**
 * Cancels checkout card orders still unpaid CARD_ORDER_TIMEOUT_HOURS after
 * they were placed. Orders an admin made from a quote, a sourcing request
 * or an auction win have their own deadlines and are left alone. Card
 * orders hold no stock, and the customer's cart is kept, so this releases
 * nothing; it only stops the order showing as awaiting payment. No email
 * or notification: the customer walked away from the payment themselves.
 * A payment that still arrives later marks the order paid as usual.
 */
export async function cancelStaleCardOrders(now = new Date()): Promise<{ cancelled: number }> {
  const cutoff = new Date(now.getTime() - CARD_ORDER_TIMEOUT_HOURS * 60 * 60 * 1000);
  const stale = await prisma.order.findMany({
    where: {
      status: "PENDING_PAYMENT",
      paymentMethod: "PAYHERE_CARD",
      createdAt: { lt: cutoff },
      quoteRequestId: null,
      sourcingRequestId: null,
      auctionId: null,
    },
    select: { id: true },
    orderBy: { createdAt: "asc" },
    take: 100,
  });
  let cancelled = 0;
  for (const { id } of stale) {
    try {
      if ((await cancelPendingOrder(id, { notifyCustomer: false })).cancelled) cancelled++;
    } catch (error) {
      console.error(`Could not cancel unpaid card order ${id}:`, error);
    }
  }
  return { cancelled };
}

/** The sweep, at most every few minutes, never failing the caller. */
export async function sweepStaleCardOrders(): Promise<void> {
  const now = Date.now();
  if (now - lastSweep < SWEEP_EVERY_MS) return;
  lastSweep = now;
  await cancelStaleCardOrders(new Date(now)).catch((error) => console.error("Could not sweep unpaid card orders:", error));
}

/** For tests. */
export function resetSweepClock() {
  lastSweep = 0;
}
