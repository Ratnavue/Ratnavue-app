import { prisma } from "@/lib/prisma";
import type { ChatRequestType } from "@/lib/chat";
import type { NotificationType } from "@prisma/client";
import { sendEmail, SUPPORT_EMAIL } from "@/lib/email";
import { notificationEmail } from "@/lib/email-templates";
import { withMarket, type Market } from "@/lib/market-shared";
import { isUserDisabled } from "@/lib/user-status";

/** Everything ChatRequestType covers (a quote, a sourcing request, or the
 * general support thread), plus "order" — a payment/cancellation update,
 * which has no chat thread of its own but still links back to something the
 * customer owns (see lib/orders.ts and app/api/payhere/notify/route.ts) —
 * and "referral", a rewards bonus being paid out (see lib/rewards.ts). */
export type NotificationRequestType = ChatRequestType | "order" | "referral";

/** Fires a customer-facing notification — see the Notification model's own
 * doc comment for why this is a discrete row rather than reusing
 * ChatThread's running "unread since" scheme. Called from sendChatMessage
 * (an admin's reply), updateQuoteRequest/updateSourcingRequest (a status
 * change), and lib/orders.ts / the PayHere webhook (an order paid, failed,
 * or cancelled) — never from the customer's own actions, since they don't
 * need to be notified of their own message/request/cancellation. */
export async function createNotification(input: {
  userId: string;
  type: NotificationType;
  message: string;
  requestType: NotificationRequestType;
  requestId: string;
  /** Also email it (the default). false where the caller already sends
   * its own, fuller email for the same event (order paid, shipped,
   * delivered; a new staff or wholesale account). */
  email?: boolean;
}): Promise<void> {
  await prisma.notification.create({
    data: {
      userId: input.userId,
      type: input.type,
      message: input.message,
      requestType: input.requestType,
      requestId: input.requestId,
    },
  });
  if (input.email !== false) await emailNotification(input);
}

/** Where a notification leads, the same page the bell links to. */
export function notificationPath(requestType: string, requestId: string): string {
  if (requestType === "quote") return `/account/quotes/${requestId}`;
  if (requestType === "sourcing") return `/account/sourcing/${requestId}`;
  if (requestType === "order") return `/account/orders/${requestId}`;
  if (requestType === "referral") return "/account/rewards";
  return "/account/support";
}

function notificationSubject(type: NotificationType, requestType: string): { subject: string; actionLabel: string } {
  if (type === "CHAT_REPLY") return { subject: "You have a new message from Ratnavue", actionLabel: "Read and reply" };
  if (requestType === "order") return { subject: "An update on your Ratnavue order", actionLabel: "View order" };
  if (requestType === "quote") return { subject: "An update on your quote request", actionLabel: "View request" };
  if (requestType === "sourcing") return { subject: "An update on your sourcing request", actionLabel: "View request" };
  if (requestType === "referral") return { subject: "You've earned rewards points", actionLabel: "View rewards" };
  return { subject: "An update on your Ratnavue account", actionLabel: "Open your account" };
}

/** "We've received your request" by email — for a customer's own
 * submission, so no bell notification (they just did it), but a record in
 * their inbox with a link to follow it. Best-effort, never throws. */
export async function emailRequestReceipt(userId: string, kind: "quote" | "sourcing" | "design", requestId: string): Promise<void> {
  const copy = {
    quote: { subject: "We've received your quote request", message: "Thank you. We'll review your quote request and reply with a price, usually within one business day. You can follow it and message us from your account." },
    sourcing: { subject: "We've received your sourcing request", message: "Thank you. Our team will start looking for the stone you described and get back to you with options. You can follow it and message us from your account." },
    design: { subject: "We've received your custom design", message: "Thank you. Our jewelers will review your design and reply with a quote. You can follow it and message us from your account." },
  }[kind];
  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, disabledAt: true, disabledUntil: true } });
    if (!user?.email || isUserDisabled(user)) return;
    const base = process.env.AUTH_URL ?? "http://localhost:3000";
    const path = kind === "sourcing" ? `/account/sourcing/${requestId}` : kind === "quote" ? `/account/quotes/${requestId}` : "/account/custom-designs";
    const content = notificationEmail({ ...copy, actionLabel: "View request", actionUrl: base + withMarket(path, "intl") });
    const result = await sendEmail({ to: user.email, ...content, replyTo: SUPPORT_EMAIL });
    if (!result.ok) console.warn(`Request receipt email not sent to user ${userId}: ${result.error}`);
  } catch (error) {
    console.warn(`Request receipt email failed for user ${userId}:`, error);
  }
}

/** Best-effort: never throws, so a mail problem can't undo or block the
 * event that raised the notification. A suspended account gets none. */
async function emailNotification(input: { userId: string; type: NotificationType; message: string; requestType: string; requestId: string }): Promise<void> {
  try {
    const user = await prisma.user.findUnique({ where: { id: input.userId }, select: { email: true, disabledAt: true, disabledUntil: true } });
    if (!user?.email || isUserDisabled(user)) return;
    // An order lives on one storefront; link to it there.
    let market: Market = "intl";
    if (input.requestType === "order") {
      const order = await prisma.order.findUnique({ where: { id: input.requestId }, select: { market: true } });
      if (order?.market === "lk") market = "lk";
    }
    const base = process.env.AUTH_URL ?? "http://localhost:3000";
    const { subject, actionLabel } = notificationSubject(input.type, input.requestType);
    const content = notificationEmail({ subject, message: input.message, actionLabel, actionUrl: base + withMarket(notificationPath(input.requestType, input.requestId), market) });
    const result = await sendEmail({ to: user.email, ...content, replyTo: SUPPORT_EMAIL });
    if (!result.ok) console.warn(`Notification email not sent to user ${input.userId}: ${result.error}`);
  } catch (error) {
    console.warn(`Notification email failed for user ${input.userId}:`, error);
  }
}

const RECENT_LIMIT = 20;

/** The bell dropdown's data — the customer's most recent, non-dismissed
 * notifications (read and unread both, so the list doesn't empty out the
 * moment everything's read) plus a separate unread count for the badge. A
 * dismissed notification is excluded from both — gone for good, not just
 * marked read. */
export async function getNotificationsForUser(userId: string) {
  const [items, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId, dismissedAt: null },
      orderBy: { createdAt: "desc" },
      take: RECENT_LIMIT,
    }),
    prisma.notification.count({ where: { userId, readAt: null, dismissedAt: null } }),
  ]);
  return { items, unreadCount };
}

export async function markNotificationRead(id: string, userId: string): Promise<void> {
  // Scoped by userId too, not just id — same "never trust the id alone"
  // rule every other owned-resource action in this app follows.
  await prisma.notification.updateMany({ where: { id, userId, readAt: null }, data: { readAt: new Date() } });
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  await prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
}

/** Called when a customer opens a request's own detail page — clears
 * every notification tied to it in one go, rather than requiring them to
 * find and dismiss each one from the bell individually. */
export async function markNotificationsReadForRequest(requestType: NotificationRequestType, requestId: string, userId: string): Promise<void> {
  await prisma.notification.updateMany({ where: { userId, requestType, requestId, readAt: null }, data: { readAt: new Date() } });
}

/** The bell's per-row "×" — hides one notification for good, read or not. */
export async function dismissNotification(id: string, userId: string): Promise<void> {
  await prisma.notification.updateMany({ where: { id, userId, dismissedAt: null }, data: { dismissedAt: new Date() } });
}

/** The bell's "Clear all" — dismisses everything currently showing. */
export async function dismissAllNotifications(userId: string): Promise<void> {
  await prisma.notification.updateMany({ where: { userId, dismissedAt: null }, data: { dismissedAt: new Date() } });
}
