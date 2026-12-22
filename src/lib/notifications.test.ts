import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock, sendEmailMock } = vi.hoisted(() => ({
  prismaMock: {
    notification: { create: vi.fn() },
    user: { findUnique: vi.fn() },
    order: { findUnique: vi.fn() },
  },
  sendEmailMock: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/email", () => ({ sendEmail: sendEmailMock, SUPPORT_EMAIL: "support@ratnavue.com" }));

import { createNotification, emailRequestReceipt } from "@/lib/notifications";

const base = { userId: "u1", type: "STATUS_CHANGE" as const, message: "Your quote request is now <Accepted>.", requestType: "quote" as const, requestId: "q1" };

describe("createNotification email copy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.AUTH_URL = "https://ratnavue.com";
    prismaMock.user.findUnique.mockResolvedValue({ email: "c@example.com", disabledAt: null, disabledUntil: null });
    sendEmailMock.mockResolvedValue({ ok: true });
  });

  it("emails the customer a link to the same page the bell opens", async () => {
    await createNotification(base);

    expect(prismaMock.notification.create).toHaveBeenCalled();
    const sent = sendEmailMock.mock.calls[0][0];
    expect(sent.to).toBe("c@example.com");
    expect(sent.subject).toBe("An update on your quote request");
    expect(sent.replyTo).toBe("support@ratnavue.com");
    expect(sent.text).toContain("https://ratnavue.com/account/quotes/q1");
    // The message is escaped in the HTML.
    expect(sent.html).toContain("&lt;Accepted&gt;");
  });

  it("links an order on the Sri Lanka store there", async () => {
    prismaMock.order.findUnique.mockResolvedValue({ market: "lk" });
    await createNotification({ ...base, requestType: "order", requestId: "o1" });

    expect(sendEmailMock.mock.calls[0][0].text).toContain("https://ratnavue.com/lk/account/orders/o1");
  });

  it("sends nothing when the caller sends its own email, or the account is suspended", async () => {
    await createNotification({ ...base, email: false });
    prismaMock.user.findUnique.mockResolvedValue({ email: "c@example.com", disabledAt: new Date(), disabledUntil: null });
    await createNotification(base);

    expect(sendEmailMock).not.toHaveBeenCalled();
    expect(prismaMock.notification.create).toHaveBeenCalledTimes(2);
  });

  it("never throws when sending fails", async () => {
    sendEmailMock.mockRejectedValue(new Error("SMTP down"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(createNotification(base)).resolves.toBeUndefined();
    warn.mockRestore();
  });
});

describe("emailRequestReceipt", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.AUTH_URL = "https://ratnavue.com";
    prismaMock.user.findUnique.mockResolvedValue({ email: "c@example.com", disabledAt: null, disabledUntil: null });
    sendEmailMock.mockResolvedValue({ ok: true });
  });

  it("emails a receipt with a link to the request, without a bell notification", async () => {
    await emailRequestReceipt("u1", "sourcing", "s1");

    const sent = sendEmailMock.mock.calls[0][0];
    expect(sent.subject).toBe("We've received your sourcing request");
    expect(sent.text).toContain("https://ratnavue.com/account/sourcing/s1");
    expect(prismaMock.notification.create).not.toHaveBeenCalled();
  });
});
