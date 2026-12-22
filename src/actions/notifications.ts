"use server";

import { auth } from "@/lib/auth";
import {
  getNotificationsForUser,
  markAllNotificationsRead as markAllRead,
  markNotificationRead as markOneRead,
  dismissNotification as dismissOne,
  dismissAllNotifications as dismissAll,
} from "@/lib/notifications";
import type { NotificationRequestType } from "@/lib/notifications";
import { emailTranslator, requestLocale, type EmailValue } from "@/lib/email-i18n";
import { legacyMessageKey } from "@/lib/notification-legacy";
import type { ActionResult } from "./auth";

/** The bell's polling endpoint — same "plain polling, not a websocket"
 * convention pollChatMessages already uses (see actions/chat.ts), for the
 * same reason: bridging NextAuth sessions into a realtime channel's own
 * auth isn't worth it for a feed this low-frequency. Returns an empty
 * result rather than an error when signed out, since the bell simply
 * doesn't render then. */
export async function pollNotifications() {
  const session = await auth();
  if (!session?.user) return { items: [], unreadCount: 0 };

  const { items, unreadCount } = await getNotificationsForUser(session.user.id);
  // In the language they are browsing in. An older row has no key saved:
  // its English text is recognised instead (lib/notification-legacy.ts).
  const t = items.length > 0 ? await emailTranslator(await requestLocale()) : null;
  // A key the wording no longer has falls back to the stored English.
  const translated = (n: (typeof items)[number]) => {
    if (!t) return n.message;
    const saved = n.messageKey ? { key: n.messageKey, values: (n.messageValues ?? undefined) as Record<string, EmailValue> | undefined } : legacyMessageKey(n.message);
    if (!saved) return n.message;
    const text = t(`notify.${saved.key}`, saved.values);
    return text.endsWith(`notify.${saved.key}`) ? n.message : text;
  };
  return {
    unreadCount,
    items: items.map((n) => ({
      id: n.id,
      type: n.type,
      message: translated(n),
      requestType: n.requestType as NotificationRequestType,
      requestId: n.requestId,
      readAt: n.readAt?.toISOString() ?? null,
      createdAt: n.createdAt.toISOString(),
    })),
  };
}

export type NotificationView = Awaited<ReturnType<typeof pollNotifications>>["items"][number];

export async function markNotificationRead(id: string): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user) return { ok: false, error: "Sign in required." };
  await markOneRead(id, session.user.id);
  return { ok: true };
}

export async function markAllNotificationsRead(): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user) return { ok: false, error: "Sign in required." };
  await markAllRead(session.user.id);
  return { ok: true };
}

/** Hides one notification from the bell for good — read or not. */
export async function dismissNotification(id: string): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user) return { ok: false, error: "Sign in required." };
  await dismissOne(id, session.user.id);
  return { ok: true };
}

/** "Clear all" — dismisses every notification currently showing. */
export async function dismissAllNotifications(): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user) return { ok: false, error: "Sign in required." };
  await dismissAll(session.user.id);
  return { ok: true };
}
