import { prisma } from "@/lib/prisma";
import { sendEmail, SALES_EMAIL } from "@/lib/email";
import { staffAlertEmail } from "@/lib/email-templates";
import { formatPrice } from "@/lib/utils";

// Alerts to the shop's sales inbox (SALES_EMAIL, or SALES_ALERT_EMAIL when
// set) when something new comes in: an order, or a quote, custom design or
// sourcing request. Replying goes straight to the customer. Best-effort:
// never throws, so an alert can't get in the way of the order itself.

export function salesInbox(): string {
  return process.env.SALES_ALERT_EMAIL?.trim() || SALES_EMAIL;
}

const base = () => process.env.AUTH_URL ?? "http://localhost:3000";

const PAYMENT_LABELS: Record<string, string> = {
  WIRE_TRANSFER: "Bank transfer (awaiting payment)",
  COD: "Cash on delivery",
  PAYHERE_CARD: "Card (paid)",
};

/** A new order: a bank transfer or cash-on-delivery order when it's placed,
 * a card order once its payment arrives. */
export async function alertNewOrder(orderId: string): Promise<void> {
  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true, orderNumber: true, market: true, currency: true, total: true, paymentMethod: true,
        shipName: true, shipPhone: true, shipCity: true, shipCountry: true, buyerEmail: true,
        user: { select: { email: true, name: true } },
        items: { select: { label: true, quantity: true } },
      },
    });
    if (!order) return;
    const customerEmail = order.user?.email ?? order.buyerEmail ?? null;
    const total = formatPrice(order.total, order.currency === "LKR" ? "LKR" : "USD");
    const content = staffAlertEmail({
      subject: `New order ${order.orderNumber}: ${total} (${order.market === "lk" ? "Sri Lanka" : "International"})`,
      heading: `New order ${order.orderNumber}`,
      rows: [
        ["Total", total],
        ["Payment", PAYMENT_LABELS[order.paymentMethod] ?? order.paymentMethod],
        ["Store", order.market === "lk" ? "Sri Lanka" : "International"],
        ["Customer", [order.shipName || order.user?.name, customerEmail].filter(Boolean).join(" · ")],
        ["Phone", order.shipPhone],
        ["Ship to", [order.shipCity, order.shipCountry].filter(Boolean).join(", ")],
      ].filter((row): row is [string, string] => !!row[1]),
      items: order.items.map((item) => (item.quantity > 1 ? `${item.label} × ${item.quantity}` : item.label)),
      actionUrl: `${base()}/admin/orders/${order.id}`,
      actionLabel: "Open the order",
    });
    const result = await sendEmail({ to: salesInbox(), ...content, ...(customerEmail ? { replyTo: customerEmail } : {}) });
    if (!result.ok) console.warn(`New order alert not sent for ${order.orderNumber}: ${result.error}`);
  } catch (error) {
    console.warn(`New order alert failed for order ${orderId}:`, error);
  }
}

const REQUEST_COPY = {
  quote: { name: "quote request", path: "quotes" },
  design: { name: "custom design request", path: "quotes" },
  sourcing: { name: "sourcing request", path: "sourcing" },
} as const;

/** A customer sent a quote, custom design or sourcing request. */
export async function alertNewRequest(kind: keyof typeof REQUEST_COPY, requestId: string, userId: string, summary: string): Promise<void> {
  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, name: true, phone: true } });
    const copy = REQUEST_COPY[kind];
    const content = staffAlertEmail({
      subject: `New ${copy.name}${user?.name ? ` from ${user.name}` : ""}`,
      heading: `New ${copy.name}`,
      rows: [
        ["Customer", [user?.name, user?.email].filter(Boolean).join(" · ")],
        ["Phone", user?.phone ?? ""],
        ["Request", summary.length > 400 ? `${summary.slice(0, 400)}…` : summary],
      ].filter((row): row is [string, string] => !!row[1]),
      actionUrl: `${base()}/admin/${copy.path}/${requestId}`,
      actionLabel: "Open the request",
    });
    const result = await sendEmail({ to: salesInbox(), ...content, ...(user?.email ? { replyTo: user.email } : {}) });
    if (!result.ok) console.warn(`New request alert not sent for ${kind} ${requestId}: ${result.error}`);
  } catch (error) {
    console.warn(`New request alert failed for ${kind} ${requestId}:`, error);
  }
}
