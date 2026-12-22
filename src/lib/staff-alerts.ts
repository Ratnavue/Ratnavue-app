import { prisma } from "@/lib/prisma";
import { sendEmail, SALES_EMAIL } from "@/lib/email";
import { staffAlertEmail } from "@/lib/email-templates";
import { formatPrice } from "@/lib/utils";
import { getCommerceSettings } from "@/lib/commerce-settings";
import { emailTranslator, type EmailT } from "@/lib/email-i18n";

// Alerts to the shop's sales inbox (SALES_EMAIL, or SALES_ALERT_EMAIL when
// set) when something new comes in: an order, or a quote, custom design or
// sourcing request. Replying goes straight to the customer. Best-effort:
// never throws, so an alert can't get in the way of the order itself.
// Written in the alert language chosen on /admin/site-status.

export function salesInbox(): string {
  return process.env.SALES_ALERT_EMAIL?.trim() || SALES_EMAIL;
}

const base = () => process.env.AUTH_URL ?? "http://localhost:3000";

const PAYMENT_KEYS: Record<string, string> = { WIRE_TRANSFER: "payWire", COD: "payCod", PAYHERE_CARD: "payCard" };

/** The shop's chosen alert language; English if it can't be read. */
async function alertTranslator(): Promise<EmailT> {
  let locale = "en";
  try {
    locale = (await getCommerceSettings()).salesAlertLocale;
  } catch (error) {
    console.warn("Could not read the sales alert language:", error);
  }
  return emailTranslator(locale);
}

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
    const t = await alertTranslator();
    const store = t(order.market === "lk" ? "salesAlert.storeLk" : "salesAlert.storeIntl");
    const paymentKey = PAYMENT_KEYS[order.paymentMethod];
    const content = staffAlertEmail({
      subject: t("salesAlert.orderSubject", { order: order.orderNumber, total, store }),
      heading: t("salesAlert.orderHeading", { order: order.orderNumber }),
      rows: [
        [t("salesAlert.total"), total],
        [t("salesAlert.payment"), paymentKey ? t(`salesAlert.${paymentKey}`) : order.paymentMethod],
        [t("salesAlert.store"), store],
        [t("salesAlert.customer"), [order.shipName || order.user?.name, customerEmail].filter(Boolean).join(" · ")],
        [t("salesAlert.phone"), order.shipPhone],
        [t("salesAlert.shipTo"), [order.shipCity, order.shipCountry].filter(Boolean).join(", ")],
      ].filter((row): row is [string, string] => !!row[1]),
      items: order.items.map((item) => (item.quantity > 1 ? `${item.label} × ${item.quantity}` : item.label)),
      actionUrl: `${base()}/admin/orders/${order.id}`,
      actionLabel: t("salesAlert.openOrder"),
    }, t);
    const result = await sendEmail({ to: salesInbox(), ...content, ...(customerEmail ? { replyTo: customerEmail } : {}) });
    if (!result.ok) console.warn(`New order alert not sent for ${order.orderNumber}: ${result.error}`);
  } catch (error) {
    console.warn(`New order alert failed for order ${orderId}:`, error);
  }
}

const REQUEST_PATHS = { quote: "quotes", design: "quotes", sourcing: "sourcing" } as const;

/** A customer sent a quote, custom design or sourcing request. */
export async function alertNewRequest(kind: keyof typeof REQUEST_PATHS, requestId: string, userId: string, summary: string): Promise<void> {
  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, name: true, phone: true } });
    const t = await alertTranslator();
    const content = staffAlertEmail({
      subject: user?.name ? t(`salesAlert.${kind}From`, { name: user.name }) : t(`salesAlert.${kind}`),
      heading: t(`salesAlert.${kind}`),
      rows: [
        [t("salesAlert.customer"), [user?.name, user?.email].filter(Boolean).join(" · ")],
        [t("salesAlert.phone"), user?.phone ?? ""],
        [t("salesAlert.request"), summary.length > 400 ? `${summary.slice(0, 400)}…` : summary],
      ].filter((row): row is [string, string] => !!row[1]),
      actionUrl: `${base()}/admin/${REQUEST_PATHS[kind]}/${requestId}`,
      actionLabel: t("salesAlert.openRequest"),
    }, t);
    const result = await sendEmail({ to: salesInbox(), ...content, ...(user?.email ? { replyTo: user.email } : {}) });
    if (!result.ok) console.warn(`New request alert not sent for ${kind} ${requestId}: ${result.error}`);
  } catch (error) {
    console.warn(`New request alert failed for ${kind} ${requestId}:`, error);
  }
}
