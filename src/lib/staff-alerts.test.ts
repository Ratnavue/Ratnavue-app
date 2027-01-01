import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock, sendEmailMock, settings } = vi.hoisted(() => ({
  prismaMock: { order: { findUnique: vi.fn() }, user: { findUnique: vi.fn() } },
  sendEmailMock: vi.fn(),
  settings: { salesAlertLocale: "en" },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/email", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/email")>()), sendEmail: sendEmailMock, SALES_EMAIL: "sales@ratnavue.com" }));
vi.mock("@/lib/commerce-settings", () => ({ getCommerceSettings: async () => settings }));
vi.mock("@/lib/translations", () => ({ getTranslationOverrides: async () => ({}), applyOverrides: (m: unknown) => m }));
import de from "../../messages/de.json";

import { alertNewOrder, alertNewRequest, salesInbox } from "@/lib/staff-alerts";

describe("staff alerts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.SALES_ALERT_EMAIL;
    settings.salesAlertLocale = "en";
    process.env.AUTH_URL = "https://ratnavue.com";
    sendEmailMock.mockResolvedValue({ ok: true });
  });

  it("go to the sales inbox unless another address is set", () => {
    expect(salesInbox()).toBe("sales@ratnavue.com");
    process.env.SALES_ALERT_EMAIL = "owner@ratnavue.com";
    expect(salesInbox()).toBe("owner@ratnavue.com");
  });

  it("describe a new order, link to it, and reply to the customer", async () => {
    prismaMock.order.findUnique.mockResolvedValue({
      id: "o1", orderNumber: "LK-2026-0042", market: "lk", currency: "LKR", total: 45000, paymentMethod: "WIRE_TRANSFER",
      shipName: "Amara Perera", shipPhone: "+94 77 123 4567", shipCity: "Kandy", shipCountry: "Sri Lanka", buyerEmail: null,
      user: { email: "amara@example.com", name: "Amara" },
      items: [{ label: "Blue Sapphire", quantity: 1 }, { label: "Silver Ring", quantity: 2 }],
    });

    await alertNewOrder("o1");

    const email = sendEmailMock.mock.calls[0][0];
    expect(email.to).toBe("sales@ratnavue.com");
    expect(email.replyTo).toBe("amara@example.com");
    expect(email.subject).toBe("New order LK-2026-0042: Rs 45,000 (Sri Lanka)");
    expect(email.text).toContain("Payment: Bank transfer (awaiting payment)");
    expect(email.text).toContain("- Silver Ring × 2");
    expect(email.text).toContain("https://ratnavue.com/admin/orders/o1");
  });

  it("describe a new request", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ email: "amara@example.com", name: "Amara", phone: null });

    await alertNewRequest("sourcing", "s1", "u1", "Padparadscha · 2 ct");

    const email = sendEmailMock.mock.calls[0][0];
    expect(email.subject).toBe("New sourcing request from Amara");
    expect(email.text).toContain("Request: Padparadscha · 2 ct");
    expect(email.text).toContain("https://ratnavue.com/admin/sourcing/s1");
  });

  it("are written in the alert language chosen for the shop", async () => {
    settings.salesAlertLocale = "de";
    prismaMock.user.findUnique.mockResolvedValue({ email: "amara@example.com", name: "Amara", phone: null });

    await alertNewRequest("quote", "q1", "u1", "Ruby ring");

    const email = sendEmailMock.mock.calls[0][0];
    expect(email.subject).toBe(de.emails.salesAlert.quoteFrom.replace("{name}", "Amara"));
    expect(email.text).toContain(`${de.emails.salesAlert.request}: Ruby ring`);
    expect(email.text).toContain("https://ratnavue.com/admin/quotes/q1");
  });

  it("never throw", async () => {
    prismaMock.order.findUnique.mockRejectedValue(new Error("db down"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(alertNewOrder("o1")).resolves.toBeUndefined();
    warn.mockRestore();
  });
});
