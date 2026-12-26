"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { COMMENT_MAX, openShareWithCode, openedShare, shownSubmission, type OpenShareResult } from "@/lib/external-share";
import { alertBuyerFeedback } from "@/lib/external-feedback";

/** The code form on a shared request page (/shared/<token>). Public: the
 * code is what guards the page, and tries are rate-limited. */
export async function enterShareCodeAction(token: string, code: string): Promise<OpenShareResult> {
  if (typeof token !== "string" || typeof code !== "string" || token.length > 64 || code.length > 64) {
    return { ok: false, error: "wrongCode" };
  }
  if (!code.trim()) return { ok: false, error: "enterCode" };
  return openShareWithCode(token, code);
}

// ---- The buyer's feedback -------------------------------------------------
// Only for a browser that typed the code (lib/external-feedback.ts). Errors
// are keys under sharedRequest.feedback.errors, shown in the buyer's language.

export type FeedbackResult = { ok: true } | { ok: false; error: "closed" | "gone" | "tooMany" | "empty" | "tooLong" | "email" };

const RESPONSES = ["INTERESTED", "NOT_FOR_ME"] as const;
const emailSchema = z.email().max(254);

async function slowDown(token: string): Promise<boolean> {
  const ip = await getClientIp();
  return !(await checkRateLimit(`share-feedback:${ip}:${String(token).slice(0, 40)}`, { limit: 40, windowSeconds: 15 * 60 })).allowed;
}

const refresh = (token: string, requestId: string) => {
  revalidatePath(`/shared/${token}`);
  revalidatePath(`/admin/external-buyers/requests/${requestId}`);
};

/** Thumbs up or down on an offer; the same again, or null, takes it back. */
export async function respondToOfferAction(token: string, submissionId: string, response: string | null): Promise<FeedbackResult> {
  if (response !== null && !(RESPONSES as readonly string[]).includes(response)) return { ok: false, error: "gone" };
  if (await slowDown(token)) return { ok: false, error: "tooMany" };
  const share = await openedShare(token);
  if (!share) return { ok: false, error: "closed" };
  const submission = await shownSubmission(share, submissionId);
  if (!submission) return { ok: false, error: "gone" };

  const before = await prisma.externalSubmission.findUnique({ where: { id: submission.id }, select: { buyerResponse: true } });
  const next = response as (typeof RESPONSES)[number] | null;
  await prisma.externalSubmission.update({ where: { id: submission.id }, data: { buyerResponse: next, buyerRespondedAt: next ? new Date() : null } });
  if (next && before?.buyerResponse !== next) {
    const email = (await prisma.externalRequestShare.findUnique({ where: { id: share.id }, select: { buyerEmail: true } }))?.buyerEmail;
    await alertBuyerFeedback({ requestId: share.requestId, offer: submission.description, what: next === "INTERESTED" ? "interested" : "notForMe", buyerEmail: email });
  }
  refresh(share.token, share.requestId);
  return { ok: true };
}

/** A comment from the buyer, on one offer or (no submissionId) on the request. */
export async function addBuyerCommentAction(token: string, submissionId: string | null, body: string): Promise<FeedbackResult> {
  const text = typeof body === "string" ? body.trim() : "";
  if (!text) return { ok: false, error: "empty" };
  if (text.length > COMMENT_MAX) return { ok: false, error: "tooLong" };
  if (await slowDown(token)) return { ok: false, error: "tooMany" };
  const share = await openedShare(token);
  if (!share) return { ok: false, error: "closed" };
  const submission = submissionId ? await shownSubmission(share, submissionId) : null;
  if (submissionId && !submission) return { ok: false, error: "gone" };

  await prisma.externalComment.create({ data: { requestId: share.requestId, submissionId: submission?.id ?? null, shareId: share.id, fromBuyer: true, body: text } });
  const email = (await prisma.externalRequestShare.findUnique({ where: { id: share.id }, select: { buyerEmail: true } }))?.buyerEmail;
  await alertBuyerFeedback({ requestId: share.requestId, offer: submission?.description ?? null, what: "comment", comment: text, buyerEmail: email });
  refresh(share.token, share.requestId);
  return { ok: true };
}

/** The buyer's email, to hear when the shop replies; empty removes it. */
export async function saveBuyerEmailAction(token: string, email: string): Promise<FeedbackResult> {
  const value = typeof email === "string" ? email.trim() : "";
  if (value && !emailSchema.safeParse(value).success) return { ok: false, error: "email" };
  if (await slowDown(token)) return { ok: false, error: "tooMany" };
  const share = await openedShare(token);
  if (!share) return { ok: false, error: "closed" };
  await prisma.externalRequestShare.update({ where: { id: share.id }, data: { buyerEmail: value || null, buyerLocale: value ? await getLocale() : null } });
  refresh(share.token, share.requestId);
  return { ok: true };
}
