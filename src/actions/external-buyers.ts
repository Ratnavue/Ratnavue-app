"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireStaffArea } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { createDirectUpload, deleteUploadedFile, inspectDirectUpload } from "@/lib/media";
import { invalid } from "@/lib/validation/trade";
import { externalBuyerSchema, externalRequestSchema, externalShareSchema, externalSubmissionSchema } from "@/lib/validation/external-buyers";
import { newShareCode, newShareToken } from "@/lib/external-share";
import { REQUEST_STATUSES, SUBMISSION_STATUSES } from "@/lib/external-buyers-shared";
import type { ActionResult } from "./auth";

// The external buyers pages (/admin/external-buyers): foreign customers an
// admin records by hand, their requests and the stones offered to them.
// An admin, or staff with the requests area (lib/staff-permissions.ts).

const BASE = "/admin/external-buyers";
const requestPath = (id: string) => `${BASE}/requests/${id}`;

function refresh() {
  revalidatePath(BASE, "layout");
}

/** Removes stored photos and videos; a file already gone is not an error. */
async function deleteFiles(urls: string[]) {
  await Promise.all(urls.map((url) => deleteUploadedFile(url).catch((error) => console.error(`Could not delete ${url}:`, error))));
}

// ---- Buyers ---------------------------------------------------------------

export async function saveExternalBuyerAction(id: string | null, input: unknown): Promise<ActionResult> {
  const user = await requireStaffArea("requests");
  const parsed = externalBuyerSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (id) {
    const { count } = await prisma.externalBuyer.updateMany({ where: { id }, data: parsed.data });
    if (count === 0) return { ok: false, error: "That buyer was deleted." };
  }
  const buyerId = id ?? (await prisma.externalBuyer.create({ data: parsed.data })).id;
  await logActivity(user, `${id ? "Edited" : "Added"} external buyer ${parsed.data.name}`, `${BASE}/${buyerId}`);
  refresh();
  return { ok: true, redirectTo: id ? undefined : `${BASE}/${buyerId}` };
}

export async function deleteExternalBuyerAction(id: string): Promise<ActionResult> {
  const user = await requireStaffArea("requests");
  const buyer = await prisma.externalBuyer.findUnique({ where: { id }, select: { name: true } });
  if (!buyer) return { ok: false, error: "That buyer was already deleted." };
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
  if (!parsed.success) return invalid(parsed.error);
  const { items, ...fields } = parsed.data;
  const lines = items.map((item, sortOrder) => ({ ...item, sortOrder }));

  let requestId = id;
  if (id) {
    const existing = await prisma.externalRequest.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return { ok: false, error: "That request was deleted." };
    await prisma.$transaction([
      prisma.externalRequestItem.deleteMany({ where: { requestId: id } }),
      prisma.externalRequest.update({ where: { id }, data: { ...fields, items: { create: lines } } }),
    ]);
  } else {
    const buyer = await prisma.externalBuyer.findUnique({ where: { id: buyerId }, select: { id: true } });
    if (!buyer) return { ok: false, error: "That buyer was deleted." };
    requestId = (await prisma.externalRequest.create({ data: { ...fields, buyerId, items: { create: lines } } })).id;
  }
  await logActivity(user, `${id ? "Edited" : "Added"} an external buyer request (${items.map((i) => i.variety).join(", ").slice(0, 200)})`, requestPath(requestId!));
  refresh();
  return { ok: true, redirectTo: requestPath(requestId!) };
}

export async function setExternalRequestStatusAction(id: string, status: string): Promise<ActionResult> {
  const user = await requireStaffArea("requests");
  if (!(REQUEST_STATUSES as readonly string[]).includes(status)) return { ok: false, error: "Choose a status." };
  const { count } = await prisma.externalRequest.updateMany({ where: { id }, data: { status: status as (typeof REQUEST_STATUSES)[number] } });
  if (count === 0) return { ok: false, error: "That request was deleted." };
  await logActivity(user, `Marked an external buyer request ${status.toLowerCase()}`, requestPath(id));
  refresh();
  return { ok: true };
}

export async function deleteExternalRequestAction(id: string): Promise<ActionResult> {
  const user = await requireStaffArea("requests");
  const request = await prisma.externalRequest.findUnique({ where: { id }, select: { buyerId: true } });
  if (!request) return { ok: false, error: "That request was already deleted." };
  const media = await prisma.externalMedia.findMany({ where: { OR: [{ requestId: id }, { submission: { requestId: id } }] }, select: { url: true } });
  await prisma.externalRequest.delete({ where: { id } });
  await deleteFiles(media.map((m) => m.url));
  await logActivity(user, "Deleted an external buyer request", `${BASE}/${request.buyerId}`);
  refresh();
  return { ok: true, redirectTo: `${BASE}/${request.buyerId}` };
}

// ---- Submissions ----------------------------------------------------------

/** Adds a submission to `requestId`, or (with `id`) changes one. */
export async function saveExternalSubmissionAction(id: string | null, requestId: string, input: unknown): Promise<ActionResult> {
  const user = await requireStaffArea("requests");
  const parsed = externalSubmissionSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (id) {
    const { count } = await prisma.externalSubmission.updateMany({ where: { id }, data: parsed.data });
    if (count === 0) return { ok: false, error: "That submission was deleted." };
  } else {
    const request = await prisma.externalRequest.findUnique({ where: { id: requestId }, select: { id: true } });
    if (!request) return { ok: false, error: "That request was deleted." };
    await prisma.externalSubmission.create({ data: { ...parsed.data, requestId } });
  }
  await logActivity(user, `${id ? "Edited" : "Added"} a submission to an external buyer request`, requestPath(requestId));
  refresh();
  return { ok: true };
}

export async function setExternalSubmissionStatusAction(id: string, status: string): Promise<ActionResult> {
  const user = await requireStaffArea("requests");
  if (!(SUBMISSION_STATUSES as readonly string[]).includes(status)) return { ok: false, error: "Choose a status." };
  const submission = await prisma.externalSubmission.findUnique({ where: { id }, select: { requestId: true } });
  if (!submission) return { ok: false, error: "That submission was deleted." };
  await prisma.externalSubmission.update({ where: { id }, data: { status: status as (typeof SUBMISSION_STATUSES)[number] } });
  await logActivity(user, `Marked a submission ${status.toLowerCase().replace("_", " ")}`, requestPath(submission.requestId));
  refresh();
  return { ok: true };
}

export async function deleteExternalSubmissionAction(id: string): Promise<ActionResult> {
  const user = await requireStaffArea("requests");
  const submission = await prisma.externalSubmission.findUnique({ where: { id }, select: { requestId: true, media: { select: { url: true } } } });
  if (!submission) return { ok: false, error: "That submission was already deleted." };
  await prisma.externalSubmission.delete({ where: { id } });
  await deleteFiles(submission.media.map((m) => m.url));
  await logActivity(user, "Deleted a submission from an external buyer request", requestPath(submission.requestId));
  refresh();
  return { ok: true };
}

// ---- Photos and videos ----------------------------------------------------

/** Step 1 of an upload: a short-lived link the browser sends the file to. */
export async function requestExternalMediaUpload(input: { contentType: string; size: number }): Promise<{ ok: true; key: string; uploadUrl: string } | { ok: false; error: string }> {
  await requireStaffArea("requests");
  try {
    const { key, uploadUrl } = await createDirectUpload(input.contentType, input.size);
    return { ok: true, key, uploadUrl };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not start the upload." };
  }
}

/** Step 2: once the file is up, attach it to a request or a submission. */
export async function addExternalMediaAction(input: { key: string; requestId?: string; submissionId?: string }): Promise<ActionResult> {
  await requireStaffArea("requests");
  if (!input.requestId === !input.submissionId) return { ok: false, error: "Missing what the file belongs to." };
  const owner = input.requestId
    ? await prisma.externalRequest.findUnique({ where: { id: input.requestId }, select: { id: true } })
    : await prisma.externalSubmission.findUnique({ where: { id: input.submissionId! }, select: { id: true } });
  if (!owner) return { ok: false, error: "That was deleted while the file was uploading." };
  let file: { url: string; type: "IMAGE" | "VIDEO" };
  try {
    file = await inspectDirectUpload(input.key);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "The upload didn't complete." };
  }
  const where = input.requestId ? { requestId: input.requestId } : { submissionId: input.submissionId };
  const count = await prisma.externalMedia.count({ where });
  await prisma.externalMedia.create({ data: { ...where, url: file.url, type: file.type, sortOrder: count } });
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

// ---- Share links ----------------------------------------------------------

/** Adds a code-protected public link to a request, or (with `id`) changes one.
 * A new code shuts out everyone who opened it with the old one. */
export async function saveExternalShareAction(id: string | null, requestId: string, input: unknown): Promise<ActionResult> {
  const user = await requireStaffArea("requests");
  const parsed = externalShareSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { code, resetOpens, ...settings } = parsed.data;
  if (id) {
    const data = { ...settings, ...(code ? { code } : {}), ...(resetOpens ? { opens: 0 } : {}) };
    const { count } = await prisma.externalRequestShare.updateMany({ where: { id, requestId }, data });
    if (count === 0) return { ok: false, error: "That link was deleted." };
  } else {
    const request = await prisma.externalRequest.findUnique({ where: { id: requestId }, select: { id: true } });
    if (!request) return { ok: false, error: "That request was deleted." };
    await prisma.externalRequestShare.create({ data: { ...settings, requestId, token: newShareToken(), code: code ?? newShareCode() } });
  }
  await logActivity(user, `${id ? "Changed" : "Made"} a share link for an external buyer request`, requestPath(requestId));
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
