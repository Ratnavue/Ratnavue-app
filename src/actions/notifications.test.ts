import { beforeEach, describe, expect, it, vi } from "vitest";
import de from "../../messages/de.json";

const { getNotificationsMock } = vi.hoisted(() => ({ getNotificationsMock: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "u1" } }) }));
vi.mock("@/lib/notifications", () => ({ getNotificationsForUser: getNotificationsMock }));
// Browsing in German; no admin wording overrides.
vi.mock("@/lib/translations", () => ({ getTranslationOverrides: async () => ({}), applyOverrides: (m: unknown) => m }));
vi.mock("@/lib/email-i18n", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/email-i18n")>()), requestLocale: async () => "de" }));

import { pollNotifications } from "./notifications";

const row = (over: Record<string, unknown>) => ({
  id: "n1", type: "STATUS_CHANGE", message: "English text", requestType: "order", requestId: "o1",
  messageKey: null, messageValues: null, readAt: null, createdAt: new Date("2026-12-22T10:00:00Z"), ...over,
});

describe("pollNotifications", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows each message in the language the customer is browsing in", async () => {
    getNotificationsMock.mockResolvedValue({
      unreadCount: 1,
      items: [row({ messageKey: "quoteStatus", messageValues: { status: { t: "status.QUOTED" } } })],
    });
    const { items } = await pollNotifications();
    expect(items[0].message).toBe(de.emails.notify.quoteStatus.replace("{status}", de.emails.status.QUOTED));
  });

  it("recognises an older row by its English text", async () => {
    getNotificationsMock.mockResolvedValue({ unreadCount: 0, items: [row({ message: "Order ORD-7 has been delivered." })] });
    const { items } = await pollNotifications();
    expect(items[0].message).toBe(de.emails.notify.orderDelivered.replace("{order}", "ORD-7"));
  });

  it("keeps the stored English for text it doesn't know and for a key the wording no longer has", async () => {
    getNotificationsMock.mockResolvedValue({ unreadCount: 0, items: [row({}), row({ id: "n2", messageKey: "gone" })] });
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { items } = await pollNotifications();
    error.mockRestore();
    expect(items.map((n) => n.message)).toEqual(["English text", "English text"]);
  });
});
