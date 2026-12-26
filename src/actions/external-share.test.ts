import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock, resetPrismaMock } from "@/test/prisma-mock";
import { sharePassValue } from "@/lib/external-share";
import { addBuyerCommentAction, respondToOfferAction, saveBuyerEmailAction } from "./external-share";

const { pass, rateLimit, alert } = vi.hoisted(() => ({ pass: { value: undefined as string | undefined }, rateLimit: vi.fn(), alert: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (pass.value ? { value: pass.value } : undefined), set: vi.fn() }), headers: async () => new Headers() }));
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("@/test/prisma-mock")).prismaMock }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), unstable_cache: (fn: unknown) => fn }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "de", getRequestConfig: (f: unknown) => f }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: rateLimit, getClientIp: async () => "1.2.3.4" }));
vi.mock("@/lib/external-feedback", () => ({ alertBuyerFeedback: alert }));

const share = { id: "sh1", token: "tok", code: "PEARL42", requestId: "r1", maxOpens: null, opens: 1, expiresAt: null, pausedAt: null, lockedAt: null, showSubmissions: true, showRejected: false };
const offer = { id: "s1", requestId: "r1", status: "PENDING", description: "Pink 2.1 ct" };

beforeEach(() => {
  resetPrismaMock();
  alert.mockReset();
  pass.value = sharePassValue(share, Date.now() + 60_000);
  rateLimit.mockResolvedValue({ allowed: true, remaining: 10 });
  prismaMock.externalRequestShare.findUnique.mockResolvedValue(share as never);
  prismaMock.externalSubmission.findUnique.mockResolvedValue(offer as never);
});

describe("the buyer's thumbs", () => {
  it("records interest on an offer the link shows, and tells the shop once", async () => {
    expect(await respondToOfferAction("tok", "s1", "INTERESTED")).toEqual({ ok: true });
    expect(prismaMock.externalSubmission.update).toHaveBeenCalledWith({ where: { id: "s1" }, data: { buyerResponse: "INTERESTED", buyerRespondedAt: expect.any(Date) } });
    expect(alert).toHaveBeenCalledWith(expect.objectContaining({ requestId: "r1", what: "interested", offer: "Pink 2.1 ct" }));
  });

  it("takes an answer back without telling anyone", async () => {
    expect(await respondToOfferAction("tok", "s1", null)).toEqual({ ok: true });
    expect(prismaMock.externalSubmission.update).toHaveBeenCalledWith({ where: { id: "s1" }, data: { buyerResponse: null, buyerRespondedAt: null } });
    expect(alert).not.toHaveBeenCalled();
  });

  it("needs the code, a working link, and an offer of this request", async () => {
    pass.value = undefined;
    expect(await respondToOfferAction("tok", "s1", "INTERESTED")).toEqual({ ok: false, error: "closed" });

    pass.value = sharePassValue(share, Date.now() + 60_000);
    prismaMock.externalRequestShare.findUnique.mockResolvedValue({ ...share, pausedAt: new Date() } as never);
    expect(await respondToOfferAction("tok", "s1", "INTERESTED")).toEqual({ ok: false, error: "closed" });

    prismaMock.externalRequestShare.findUnique.mockResolvedValue(share as never);
    prismaMock.externalSubmission.findUnique.mockResolvedValue({ ...offer, requestId: "r2" } as never);
    expect(await respondToOfferAction("tok", "s1", "INTERESTED")).toEqual({ ok: false, error: "gone" });

    prismaMock.externalSubmission.findUnique.mockResolvedValue({ ...offer, status: "REJECTED" } as never);
    expect(await respondToOfferAction("tok", "s1", "INTERESTED")).toEqual({ ok: false, error: "gone" });
    expect(await respondToOfferAction("tok", "s1", "LOVE_IT")).toEqual({ ok: false, error: "gone" });
    expect(prismaMock.externalSubmission.update).not.toHaveBeenCalled();
  });
});

describe("the buyer's comments", () => {
  it("adds one on an offer or on the request, through this link", async () => {
    expect(await addBuyerCommentAction("tok", "s1", "  Can you send a video in daylight?  ")).toEqual({ ok: true });
    expect(prismaMock.externalComment.create).toHaveBeenCalledWith({ data: { requestId: "r1", submissionId: "s1", shareId: "sh1", fromBuyer: true, body: "Can you send a video in daylight?" } });
    expect(await addBuyerCommentAction("tok", null, "Budget can go up a little.")).toEqual({ ok: true });
    expect(prismaMock.externalComment.create.mock.calls[1][0].data).toMatchObject({ submissionId: null });
    expect(alert).toHaveBeenCalledTimes(2);
  });

  it("refuses an empty or too long one, and slows down a flood", async () => {
    expect(await addBuyerCommentAction("tok", null, "   ")).toEqual({ ok: false, error: "empty" });
    expect(await addBuyerCommentAction("tok", null, "x".repeat(2001))).toEqual({ ok: false, error: "tooLong" });
    rateLimit.mockResolvedValue({ allowed: false, remaining: 0 });
    expect(await addBuyerCommentAction("tok", null, "hello")).toEqual({ ok: false, error: "tooMany" });
    expect(prismaMock.externalComment.create).not.toHaveBeenCalled();
  });
});

describe("the buyer's email", () => {
  it("keeps it with the page's language, or removes it", async () => {
    expect(await saveBuyerEmailAction("tok", "not an email")).toEqual({ ok: false, error: "email" });
    expect(await saveBuyerEmailAction("tok", " buyer@example.com ")).toEqual({ ok: true });
    expect(prismaMock.externalRequestShare.update).toHaveBeenCalledWith({ where: { id: "sh1" }, data: { buyerEmail: "buyer@example.com", buyerLocale: "de" } });
    expect(await saveBuyerEmailAction("tok", "")).toEqual({ ok: true });
    expect(prismaMock.externalRequestShare.update.mock.calls[1][0].data).toEqual({ buyerEmail: null, buyerLocale: null });
  });
});
