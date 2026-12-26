"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z as zod, type z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireStaffArea } from "@/lib/rbac";
import { getCommerceSettings } from "@/lib/commerce-settings";
import { salesInbox } from "@/lib/staff-alerts";
import { logActivity } from "@/lib/activity";
import { createDirectPdfUpload, createDirectUpload, deleteUploadedFile, inspectDirectPdf, inspectDirectUpload, isDirectPdfKey } from "@/lib/media";
import { externalBuyerSchema, externalRequestSchema, externalShareSchema, externalSubmissionSchema, quickSupplierSchema } from "@/lib/validation/external-buyers";
import { newShareCode, newShareToken } from "@/lib/external-share";
import { REQUEST_STATUSES, SUBMISSION_STATUSES } from "@/lib/external-buyers-shared";
import { emailBuyersOfReply, sendBuyerAlertTest } from "@/lib/external-feedback";
import { COMMENT_MAX } from "@/lib/external-share";
import type { ActionResult } from "./auth";

// The external buyers pages (/admin/external-buyers): foreign customers an
// admin records by hand, their requests and the stones offered to them.
// An admin, or staff with the requests area (lib/staff-permissions.ts).

const BASE = "/admin/external-buyers";
const requestPath = (id: string) => `${BASE}/requests/${id}`;

function refresh() {
  revalidatePath(BASE, "layout");
}

// The shared ledger fields (lib/validation/trade.ts) word their own errors in
// English; these are the same errors as keys, so they translate too.
const SHARED_FIELD_ERRORS: Record<string, string> = {
  "That text is too long.": "errors.tooLong",
  "Check the email address.": "errors.email",
  "Pick a date.": "errors.date",
  "Check the phone number.": "errors.phone",
  "Check the WhatsApp number.": "errors.whatsapp",
};

/** A failed result, in the language the page is shown in (messages/*.json, externalBuyers). */
async function failed(reason: string | z.ZodError): Promise<{ ok: false; error: string }> {
  const t = await getTranslations("externalBuyers");
  const message = typeof reason === "string" ? reason : (reason.issues[0]?.message ?? "");
  const key = message.startsWith("errors.") ? message : (SHARED_FIELD_ERRORS[message] ?? "errors.checkForm");
  return { ok: false, error: t(key as "errors.checkForm") };
}

/** Removes stored photos and videos; a file already gone is not an error. */
async function deleteFiles(urls: string[]) {
  await Promise.all(urls.map((url) => deleteUploadedFile(url).catch((error) => console.error(`Could not delete ${url}:`, error))));
}

// ---- Buyers ---------------------------------------------------------------

export async function saveExternalBuyerAction(id: string | null, input: unknown): Promise<ActionResult> {
  const user = await requireStaffArea("requests");
  const parsed = externalBuyerSchema.safeParse(input);
  if (!parsed.success) return failed(parsed.error);
  if (id) {
    const { count } = await prisma.externalBuyer.updateMany({ where: { id }, data: parsed.data });
    if (count === 0) return failed("errors.buyerDeleted");
  }
  const buyerId = id ?? (await prisma.externalBuyer.create({ data: parsed.data })).id;
  await logActivity(user, `${id ? "Edited" : "Added"} external buyer ${parsed.data.name}`, `${BASE}/${buyerId}`);
  refresh();
  return { ok: true, redirectTo: id ? undefined : `${BASE}/${buyerId}` };
}

export async function deleteExternalBuyerAction(id: string): Promise<ActionResult> {
  const user = await requireStaffArea("requests");
  const buyer = await prisma.externalBuyer.findUnique({ where: { id }, select: { name: true } });
  if (!buyer) return failed("errors.buyerGone");
  const media = await prisma.externalMedia.findMany({
    where: { OR: [{ request: { buyerId: id } }, { submission: { request: { buyerId: id } } }] },
    select: { url: true },
  });
  await prisma.externalBuyer.delete({ where: { id } });
  await deleteFiles(media.map((m) => m.url));
  await logActivity(user, `Deleted external buyer ${buyer.name}`);
  refresh();
  return { ok: true, redirectTo: BASE };
}

// ---- Requests -------------------------------------------------------------

/** Adds a request for `buyerId`, or (with `id`) changes one, its variety lines included. */
export async function saveExternalRequestAction(id: string | null, buyerId: string, input: unknown): Promise<ActionResult> {
  const user = await requireStaffArea("requests");
  const parsed = externalRequestSchema.safeParse(input);
  if (!parsed.success) return failed(parsed.error);
  const { items, ...fields } = parsed.data;
  const lines = items.map((item, sortOrder) => ({ ...item, sortOrder }));

  let requestId = id;
  if (id) {
    const existing = await prisma.externalRequest.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return failed("errors.requestDeleted");
    await prisma.$transaction([
      prisma.externalRequestItem.deleteMany({ where: { requestId: id } }),
      prisma.externalRequest.update({ where: { id }, data: { ...fields, items: { create: lines } } }),
    ]);
  } else {
    const buyer = await prisma.externalBuyer.findUnique({ where: { id: buyerId }, select: { id: true } });
    if (!buyer) return failed("errors.buyerDeleted");
    requestId = (await prisma.externalRequest.create({ data: { ...fields, buyerId, items: { create: lines } } })).id;
  }
  await logActivity(user, `${id ? "Edited" : "Added"} an external buyer request (${items.map((i) => i.variety).join(", ").slice(0, 200)})`, requestPath(requestId!));
  refresh();
  return { ok: true, redirectTo: requestPath(requestId!) };
}

export async function setExternalRequestStatusAction(id: string, status: string): Promise<ActionResult> {
  const user = await requireStaffArea("requests");
  if (!(REQUEST_STATUSES as readonly string[]).includes(status)) return failed("errors.status");
  const { count } = await prisma.externalRequest.updateMany({ where: { id }, data: { status: status as (typeof REQUEST_STATUSES)[number] } });
  if (count === 0) return failed("errors.requestDeleted");
  await logActivity(user, `Marked an external buyer request ${status.toLowerCase()}`, requestPath(id));
  refresh();
  return { ok: true };
}

export async function deleteExternalRequestAction(id: string): Promise<ActionResult> {
  const user = await requireStaffArea("requests");
  const request = await prisma.externalRequest.findUnique({ where: { id }, select: { buyerId: true } });
  if (!request) return failed("errors.requestGone");
  const media = await prisma.externalMedia.findMany({ where: { OR: [{ requestId: id }, { submission: { requestId: id } }] }, select: { url: true } });
  await prisma.externalRequest.delete({ where: { id } });
  await deleteFiles(media.map((m) => m.url));
  await logActivity(user, "Deleted an external buyer request", `${BASE}/${request.buyerId}`);
  refresh();
  return { ok: true, redirectTo: `${BASE}/${request.buyerId}` };
}

// ---- Submissions ----------------------------------------------------------

/** Adds a submission to `requestId`, or (with `id`) changes one. */
export async function saveExternalSubmissionAction(id: string | null, requestId: string, input: unknown): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const user = await requireStaffArea("requests");
  const parsed = externalSubmissionSchema.safeParse(input);
  if (!parsed.success) return failed(parsed.error);
  const data = parsed.data;
  const editing = id !== null;
  if (data.supplierId && !(await prisma.supplier.findUnique({ where: { id: data.supplierId }, select: { id: true } }))) return failed("errors.supplierGone");
  if (id) {
    const { count } = await prisma.externalSubmission.updateMany({ where: { id }, data });
    if (count === 0) return failed("errors.submissionDeleted");
  } else {
    const request = await prisma.externalRequest.findUnique({ where: { id: requestId }, select: { id: true } });
    if (!request) return failed("errors.requestDeleted");
    id = (await prisma.externalSubmission.create({ data: { ...data, requestId }, select: { id: true } })).id;
  }
  await logActivity(user, `${editing ? "Edited" : "Added"} a submission to an external buyer request`, requestPath(requestId));
  refresh();
  return { ok: true, id };
}

/** Registers a supplier from the submission popup, when the one it came from isn't on file yet.
 * Open to staff with the requests area, who pick suppliers here; the
 * suppliers pages themselves (and editing or deleting one) stay admin-only. */
export async function addSupplierFromSubmissionAction(input: unknown): Promise<{ ok: true; supplier: { id: string; name: string } } | { ok: false; error: string }> {
  const user = await requireStaffArea("requests");
  const parsed = quickSupplierSchema.safeParse(input);
  if (!parsed.success) return failed(parsed.error);
  const supplier = await prisma.supplier.create({ data: parsed.data, select: { id: true, name: true } });
  await logActivity(user, `Added supplier ${supplier.name}`, `/admin/suppliers/${supplier.id}`);
  revalidatePath("/admin/suppliers", "layout");
  return { ok: true, supplier };
}

export async function setExternalSubmissionStatusAction(id: string, status: string): Promise<ActionResult> {
  const user = await requireStaffArea("requests");
  if (!(SUBMISSION_STATUSES as readonly string[]).includes(status)) return failed("errors.status");
  const submission = await prisma.externalSubmission.findUnique({ where: { id }, select: { requestId: true } });
  if (!submission) return failed("errors.submissionDeleted");
  await prisma.externalSubmission.update({ where: { id }, data: { status: status as (typeof SUBMISSION_STATUSES)[number] } });
  await logActivity(user, `Marked a submission ${status.toLowerCase().replace("_", " ")}`, requestPath(submission.requestId));
  refresh();
  return { ok: true };
}

export async function deleteExternalSubmissionAction(id: string): Promise<ActionResult> {
  const user = await requireStaffArea("requests");
  const submission = await prisma.externalSubmission.findUnique({ where: { id }, select: { requestId: true, media: { select: { url: true } } } });
  if (!submission) return failed("errors.submissionGone");
  await prisma.externalSubmission.delete({ where: { id } });
  await deleteFiles(submission.media.map((m) => m.url));
  await logActivity(user, "Deleted a submission from an external buyer request", requestPath(submission.requestId));
  refresh();
  return { ok: true };
}

// ---- Photos, videos and PDFs ----------------------------------------------

/** Step 1 of an upload: a short-lived link the browser sends the file to. */
export async function requestExternalMediaUpload(input: { contentType: string; size: number }): Promise<{ ok: true; key: string; uploadUrl: string } | { ok: false; error: string }> {
  await requireStaffArea("requests");
  try {
    const { key, uploadUrl } = input.contentType === "application/pdf" ? await createDirectPdfUpload(input.size) : await createDirectUpload(input.contentType, input.size);
    return { ok: true, key, uploadUrl };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not start the upload." };
  }
}

/** Step 2: once the file is up, attach it to a request or a submission. */
export async function addExternalMediaAction(input: { key: string; requestId?: string; submissionId?: string; fileName?: string; certificate?: boolean }): Promise<ActionResult> {
  await requireStaffArea("requests");
  if (!input.requestId === !input.submissionId) return failed("errors.missingOwner");
  const owner = input.requestId
    ? await prisma.externalRequest.findUnique({ where: { id: input.requestId }, select: { id: true } })
    : await prisma.externalSubmission.findUnique({ where: { id: input.submissionId! }, select: { id: true } });
  if (!owner) return failed("errors.deletedWhileUploading");
  // A PDF keeps type IMAGE; its .pdf url says what it is (externalFileKind).
  let file: { url: string; type: "IMAGE" | "VIDEO" };
  try {
    file = isDirectPdfKey(input.key) ? { ...(await inspectDirectPdf(input.key)), type: "IMAGE" } : await inspectDirectUpload(input.key);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "The upload didn't complete." };
  }
  const where = input.requestId ? { requestId: input.requestId } : { submissionId: input.submissionId };
  const count = await prisma.externalMedia.count({ where });
  const fileName = input.fileName?.trim().slice(0, 200) || null;
  await prisma.externalMedia.create({ data: { ...where, url: file.url, type: file.type, fileName, certificate: input.certificate === true, sortOrder: count } });
  refresh();
  return { ok: true };
}

export async function deleteExternalMediaAction(id: string): Promise<ActionResult> {
  await requireStaffArea("requests");
  const media = await prisma.externalMedia.findUnique({ where: { id }, select: { url: true } });
  if (!media) return { ok: true };
  await prisma.externalMedia.delete({ where: { id } });
  await deleteFiles([media.url]);
  refresh();
  return { ok: true };
}

// ---- Comments with the buyer ------------------------------------------------

/** The shop's reply on a request or one of its offers, shown on the shared
 * page. Buyers who left an email hear about it. Says how many were emailed. */
export async function addStaffCommentAction(requestId: string, submissionId: string | null, body: string): Promise<{ ok: true; emailed: number } | { ok: false; error: string }> {
  const user = await requireStaffArea("requests");
  const text = typeof body === "string" ? body.trim() : "";
  if (!text) return failed("errors.commentEmpty");
  if (text.length > COMMENT_MAX) return failed("errors.tooLong");
  const request = await prisma.externalRequest.findUnique({ where: { id: requestId }, select: { id: true } });
  if (!request) return failed("errors.requestDeleted");
  if (submissionId) {
    const submission = await prisma.externalSubmission.findUnique({ where: { id: submissionId }, select: { requestId: true } });
    if (submission?.requestId !== requestId) return failed("errors.submissionDeleted");
  }
  await prisma.externalComment.create({ data: { requestId, submissionId, fromBuyer: false, authorName: user.name ?? null, body: text } });
  const emailed = await emailBuyersOfReply(requestId, text);
  await logActivity(user, "Replied to an external buyer on a shared request", requestPath(requestId));
  refresh();
  revalidatePath("/shared", "layout");
  return { ok: true, emailed };
}

export async function deleteExternalCommentAction(id: string): Promise<ActionResult> {
  const user = await requireStaffArea("requests");
  const comment = await prisma.externalComment.findUnique({ where: { id }, select: { requestId: true } });
  if (!comment) return { ok: true };
  await prisma.externalComment.delete({ where: { id } });
  await logActivity(user, "Deleted a comment on an external buyer request", requestPath(comment.requestId));
  refresh();
  revalidatePath("/shared", "layout");
  return { ok: true };
}

// ---- Share links ----------------------------------------------------------

/** Adds a code-protected public link to a request, or (with `id`) changes one.
 * A new code shuts out everyone who opened it with the old one. */
export async function saveExternalShareAction(id: string | null, requestId: string, input: unknown): Promise<ActionResult> {
  const user = await requireStaffArea("requests");
  const parsed = externalShareSchema.safeParse(input);
  if (!parsed.success) return failed(parsed.error);
  const { code, resetOpens, ...settings } = parsed.data;
  if (id) {
    // A new code also lifts a lock: whoever was guessing is guessing the old one.
    const data = { ...settings, ...(code ? { code, failedTries: 0, lockedAt: null } : {}), ...(resetOpens ? { opens: 0 } : {}) };
    const { count } = await prisma.externalRequestShare.updateMany({ where: { id, requestId }, data });
    if (count === 0) return failed("errors.linkDeleted");
  } else {
    const request = await prisma.externalRequest.findUnique({ where: { id: requestId }, select: { id: true } });
    if (!request) return failed("errors.requestDeleted");
    await prisma.externalRequestShare.create({ data: { ...settings, requestId, token: newShareToken(), code: code ?? newShareCode() } });
  }
  await logActivity(user, `${id ? "Changed" : "Made"} a share link for an external buyer request`, requestPath(requestId));
  refresh();
  return { ok: true };
}

/** Pauses a link (no one gets in, not even with a pass) or opens it again. */
export async function setExternalSharePausedAction(id: string, paused: boolean): Promise<ActionResult> {
  const user = await requireStaffArea("requests");
  const share = await prisma.externalRequestShare.findUnique({ where: { id }, select: { requestId: true } });
  if (!share) return failed("errors.linkDeleted");
  await prisma.externalRequestShare.update({ where: { id }, data: { pausedAt: paused ? new Date() : null } });
  await logActivity(user, `${paused ? "Paused" : "Resumed"} a share link for an external buyer request`, requestPath(share.requestId));
  refresh();
  return { ok: true };
}

/** Lifts the lock after too many wrong codes, keeping the same code. */
export async function unlockExternalShareAction(id: string): Promise<ActionResult> {
  const user = await requireStaffArea("requests");
  const share = await prisma.externalRequestShare.findUnique({ where: { id }, select: { requestId: true } });
  if (!share) return failed("errors.linkDeleted");
  await prisma.externalRequestShare.update({ where: { id }, data: { lockedAt: null, failedTries: 0 } });
  await logActivity(user, "Unlocked a share link for an external buyer request", requestPath(share.requestId));
  refresh();
  return { ok: true };
}

export async function deleteExternalShareAction(id: string): Promise<ActionResult> {
  const user = await requireStaffArea("requests");
  const share = await prisma.externalRequestShare.findUnique({ where: { id }, select: { requestId: true } });
  if (!share) return { ok: true };
  await prisma.externalRequestShare.delete({ where: { id } });
  await logActivity(user, "Turned off a share link for an external buyer request", requestPath(share.requestId));
  refresh();
  return { ok: true };
}

// ---------- Who hears about buyers' comments and thumbs ----------

const MAX_ALERT_EMAILS = 10;

/** Saves the addresses buyer alerts go to (any separators); none means the sales inbox. Admins only. */
export async function saveBuyerAlertEmailsAction(text: string): Promise<{ ok: true; emails: string[] } | { ok: false; error: string }> {
  const user = await requireAdmin();
  const emails = [...new Set(String(text ?? "").split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];
  if (emails.length > MAX_ALERT_EMAILS) return failed("errors.tooManyEmails");
  if (emails.some((e) => !zod.email().safeParse(e).success)) return failed("errors.email");
  await getCommerceSettings();
  await prisma.commerceSettings.update({ where: { id: "singleton" }, data: { buyerAlertEmails: emails } });
  await logActivity(user, "Changed who gets buyer alerts", BASE);
  refresh();
  return { ok: true, emails };
}

/** Sends a sample alert to the saved addresses (or the sales inbox), to see they arrive. */
export async function sendBuyerAlertTestAction(): Promise<{ ok: true; sentTo: string[] } | { ok: false; error: string }> {
  await requireAdmin();
  const settings = await getCommerceSettings();
  const recipients = settings.buyerAlertEmails.length ? settings.buyerAlertEmails : [salesInbox()];
  const results = await sendBuyerAlertTest(recipients);
  const failedOne = results.find((r) => !r.ok);
  if (failedOne) return { ok: false, error: failedOne.error ?? "" };
  return { ok: true, sentTo: recipients };
}
