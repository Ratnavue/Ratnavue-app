import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock, sendEmailMock, rateLimitMock } = vi.hoisted(() => ({
  prismaMock: { newsletterSubscriber: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn(), count: vi.fn() } },
  sendEmailMock: vi.fn(),
  rateLimitMock: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/email", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/email")>()), sendEmail: sendEmailMock, SUPPORT_EMAIL: "support@ratnavue.com" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: rateLimitMock, getClientIp: async () => "1.2.3.4" }));
vi.mock("@/lib/market", () => ({ getMarket: async () => "lk" }));
// Signed up while browsing in French; no admin wording overrides.
vi.mock("@/lib/translations", () => ({ getTranslationOverrides: async () => ({}), applyOverrides: (m: unknown) => m }));
vi.mock("@/lib/email-i18n", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/email-i18n")>()), requestLocale: async () => "fr" }));

import { confirmNewArrivals, subscribeToNewArrivals } from "@/actions/newsletter";
import { confirmToken } from "@/lib/email-unsubscribe";

const input = { email: " Guest@Example.com ", gems: true, jewelry: false, frequency: "weekly" as const, website: "" };

describe("subscribeToNewArrivals", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.AUTH_URL = "https://ratnavue.com";
    rateLimitMock.mockResolvedValue({ allowed: true, remaining: 1 });
    sendEmailMock.mockResolvedValue({ ok: true });
    prismaMock.newsletterSubscriber.findUnique.mockResolvedValue(null);
    prismaMock.newsletterSubscriber.create.mockResolvedValue({ id: "s1" });
  });

  it("saves the sign-up unconfirmed and emails a confirmation link", async () => {
    expect(await subscribeToNewArrivals(input)).toEqual({ ok: true });
    expect(prismaMock.newsletterSubscriber.create).toHaveBeenCalledWith({ data: { email: "guest@example.com", gems: true, jewelry: false, frequency: "weekly", market: "lk", locale: "fr" } });
    const email = sendEmailMock.mock.calls[0][0];
    expect(email.subject).toBe((await import("../../messages/fr.json")).emails.confirmSubscription.subject);
    expect(email.to).toBe("guest@example.com");
    expect(email.text).toContain(`https://ratnavue.com/email/confirm?s=s1&t=${confirmToken("s1")}`);
  });

  it("only updates the choices of an already-confirmed address, with the same answer", async () => {
    prismaMock.newsletterSubscriber.findUnique.mockResolvedValue({ id: "s1", confirmedAt: new Date() });
    expect(await subscribeToNewArrivals(input)).toEqual({ ok: true });
    expect(sendEmailMock).not.toHaveBeenCalled();
    expect(prismaMock.newsletterSubscriber.update).toHaveBeenCalled();
  });

  it("refuses bad input, bots and too many tries", async () => {
    expect(await subscribeToNewArrivals({ ...input, email: "nope" })).toEqual({ ok: false, error: "invalidEmail" });
    expect(await subscribeToNewArrivals({ ...input, gems: false })).toEqual({ ok: false, error: "pickOne" });
    expect(await subscribeToNewArrivals({ ...input, website: "spam.example" })).toEqual({ ok: false, error: "failed" });
    rateLimitMock.mockResolvedValue({ allowed: false, remaining: 0 });
    expect(await subscribeToNewArrivals(input)).toEqual({ ok: false, error: "tooMany" });
    expect(sendEmailMock).not.toHaveBeenCalled();
  });
});

describe("confirmNewArrivals", () => {
  const form = (s: string, t: string) => {
    const data = new FormData();
    data.set("s", s);
    data.set("t", t);
    return data;
  };

  it("confirms with a valid link only", async () => {
    prismaMock.newsletterSubscriber.updateMany.mockResolvedValue({ count: 1 });
    expect(await confirmNewArrivals(form("s1", confirmToken("s1")))).toEqual({ ok: true });
    expect(await confirmNewArrivals(form("s1", confirmToken("s2")))).toEqual({ ok: false });
    expect(prismaMock.newsletterSubscriber.updateMany).toHaveBeenCalledTimes(1);
  });
});
