import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock, sendEmailMock } = vi.hoisted(() => ({
  prismaMock: {
    retailCart: { findMany: vi.fn(), update: vi.fn() },
    user: { findMany: vi.fn(), update: vi.fn() },
    gemstone: { findMany: vi.fn(), count: vi.fn() },
    jewelryPiece: { findMany: vi.fn(), count: vi.fn() },
    newsletterSubscriber: { findMany: vi.fn(), update: vi.fn() },
  },
  sendEmailMock: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/email", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/email")>()), sendEmail: sendEmailMock, SUPPORT_EMAIL: "support@ratnavue.com" }));
vi.mock("@/lib/promotion-items", () => ({
  getActivePromotionMaps: vi.fn(async () => ({ gemstonePrices: new Map(), jewelryPrices: new Map(), gemstoneDeals: new Map(), jewelryDeals: new Map() })),
  regularDisplayPrice: (row: { retailPrice: number | null }) => row.retailPrice,
}));

import { sendCartReminders, sendNewArrivals } from "@/lib/marketing-emails";

const now = new Date("2026-12-22T01:30:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000);
const user = { id: "u1", email: "c@example.com", name: "Amara Perera", disabledAt: null, disabledUntil: null };
const gem = (over: Record<string, unknown> = {}) => ({
  name: "Blue Sapphire", slug: "blue-sapphire", isPublished: true, stockStatus: "AVAILABLE",
  retailPrice: 1200, lkrRetailPrice: 360000, media: [{ type: "IMAGE", url: "/media/a.jpg" }], ...over,
});
const line = (over: Record<string, unknown> = {}) => ({ gemstoneId: "g1", jewelryId: null, gemstone: gem(), jewelry: null, jewelryVariant: null, unitPrice: 1200, quantity: 1, createdAt: hoursAgo(30), ...over });

describe("sendCartReminders", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.AUTH_URL = "https://ratnavue.com";
    sendEmailMock.mockResolvedValue({ ok: true });
  });

  it("emails a cart left for a day, with a link back, and marks it sent", async () => {
    prismaMock.retailCart.findMany.mockResolvedValue([{ id: "c1", market: "lk", reminderSentAt: null, user, items: [line()] }]);

    expect(await sendCartReminders(now)).toEqual({ sent: 1, failed: 0 });
    const email = sendEmailMock.mock.calls[0][0];
    expect(email.to).toEqual(["c@example.com"]);
    expect(email.subject).toBe("Still thinking about Blue Sapphire?");
    expect(email.text).toContain("https://ratnavue.com/lk/account/retail-cart");
    expect(email.text).toContain("Rs 360,000");
    expect(email.html).toContain("https://ratnavue.com/media/a.jpg");
    expect(email.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(prismaMock.retailCart.update).toHaveBeenCalledWith({ where: { id: "c1" }, data: { reminderSentAt: now } });
  });

  it("skips carts that are too fresh, already reminded, or only hold sold pieces", async () => {
    prismaMock.retailCart.findMany.mockResolvedValue([
      { id: "c1", market: "intl", reminderSentAt: null, user, items: [line({ createdAt: hoursAgo(2) })] },
      { id: "c2", market: "intl", reminderSentAt: hoursAgo(5), user, items: [line()] },
      { id: "c3", market: "intl", reminderSentAt: null, user, items: [line({ gemstone: gem({ stockStatus: "SOLD" }) })] },
    ]);

    expect(await sendCartReminders(now)).toEqual({ sent: 0, failed: 0 });
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it("leaves a failed send to try again", async () => {
    prismaMock.retailCart.findMany.mockResolvedValue([{ id: "c1", market: "intl", reminderSentAt: null, user, items: [line()] }]);
    sendEmailMock.mockResolvedValue({ ok: false, error: "SMTP down" });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(await sendCartReminders(now)).toEqual({ sent: 0, failed: 1 });
    expect(prismaMock.retailCart.update).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("sendNewArrivals", () => {
  const subscriber = { ...user, newArrivalsGems: true, newArrivalsJewelry: false, newArrivalsFrequency: "weekly", newArrivalsMarket: "intl", newArrivalsSentAt: hoursAgo(8 * 24) };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.AUTH_URL = "https://ratnavue.com";
    sendEmailMock.mockResolvedValue({ ok: true });
    prismaMock.newsletterSubscriber.findMany.mockResolvedValue([]);
  });

  it("sends to an account's second address too, and not again as a footer sign-up", async () => {
    prismaMock.user.findMany.mockResolvedValue([{ ...subscriber, secondaryEmail: "c.work@example.com" }]);
    prismaMock.newsletterSubscriber.findMany.mockResolvedValue([
      { id: "s1", email: "C.Work@example.com", gems: true, jewelry: false, frequency: "daily", market: "intl", sentAt: hoursAgo(30) },
    ]);
    prismaMock.gemstone.findMany.mockResolvedValue([{ id: "g1", slug: "ruby", name: "Ruby", createdAt: hoursAgo(10), showPrice: false, price: null, retailPrice: 900, lkrPrice: null, lkrRetailPrice: null, media: [] }]);
    prismaMock.gemstone.count.mockResolvedValue(1);

    expect(await sendNewArrivals(now)).toEqual({ sent: 1, failed: 0 });
    expect(sendEmailMock.mock.calls[0][0].to).toEqual(["c@example.com", "c.work@example.com"]);
  });

  it("sends to confirmed footer sign-ups, once per address", async () => {
    prismaMock.user.findMany.mockResolvedValue([subscriber]);
    prismaMock.newsletterSubscriber.findMany.mockResolvedValue([
      { id: "s1", email: "guest@example.com", gems: true, jewelry: false, frequency: "daily", market: "lk", sentAt: hoursAgo(30) },
      { id: "s2", email: "C@example.com", gems: true, jewelry: true, frequency: "daily", market: "intl", sentAt: hoursAgo(30) },
    ]);
    prismaMock.gemstone.findMany.mockResolvedValue([{ id: "g1", slug: "ruby", name: "Ruby", createdAt: hoursAgo(10), showPrice: false, price: null, retailPrice: 900, lkrPrice: null, lkrRetailPrice: null, media: [] }]);
    prismaMock.gemstone.count.mockResolvedValue(1);

    expect(await sendNewArrivals(now)).toEqual({ sent: 2, failed: 0 });
    expect(sendEmailMock.mock.calls.map((c) => c[0].to)).toEqual([["c@example.com"], ["guest@example.com"]]);
    const guestEmail = sendEmailMock.mock.calls[1][0];
    expect(guestEmail.text).toContain("https://ratnavue.com/lk/gems/ruby");
    expect(guestEmail.text).toContain("u=sub%3As1");
    expect(prismaMock.newsletterSubscriber.update).toHaveBeenCalledWith({ where: { id: "s1" }, data: { sentAt: now } });
  });

  it("emails what was listed since the last email, for the kinds chosen", async () => {
    prismaMock.user.findMany.mockResolvedValue([subscriber]);
    prismaMock.gemstone.findMany.mockResolvedValue([{ id: "g1", slug: "ruby", name: "Ruby", createdAt: hoursAgo(10), showPrice: false, price: null, retailPrice: 900, lkrPrice: null, lkrRetailPrice: null, media: [] }]);
    prismaMock.gemstone.count.mockResolvedValue(1);

    expect(await sendNewArrivals(now)).toEqual({ sent: 1, failed: 0 });
    expect(prismaMock.gemstone.findMany.mock.calls[0][0].where).toMatchObject({ market: "intl", isPublished: true, createdAt: { gt: subscriber.newArrivalsSentAt } });
    expect(prismaMock.jewelryPiece.findMany).not.toHaveBeenCalled();
    const email = sendEmailMock.mock.calls[0][0];
    expect(email.subject).toBe("New at Ratnavue: Ruby");
    expect(email.text).toContain("https://ratnavue.com/gems/ruby");
    expect(prismaMock.user.update).toHaveBeenCalledWith({ where: { id: "u1" }, data: { newArrivalsSentAt: now } });
  });

  it("sends nothing when nothing is new, or it isn't due yet", async () => {
    prismaMock.user.findMany.mockResolvedValue([subscriber, { ...subscriber, id: "u2", newArrivalsSentAt: hoursAgo(24) }]);
    prismaMock.gemstone.findMany.mockResolvedValue([]);
    prismaMock.gemstone.count.mockResolvedValue(0);

    expect(await sendNewArrivals(now)).toEqual({ sent: 0, failed: 0 });
    expect(prismaMock.gemstone.count).toHaveBeenCalledTimes(1);
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });
});
