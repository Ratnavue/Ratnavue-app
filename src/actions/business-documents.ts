"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { moveToBin } from "@/lib/recycle-bin";
import { checkDocumentUpload, createDocumentUpload, deleteDocumentFile } from "@/lib/business-documents";
import { DOCUMENT_KIND_KEYS, documentName } from "@/lib/business-documents-shared";
import type { ActionResult } from "./auth";

// The business's registration, licences and other papers. ADMIN only
// throughout, and everything but the kind is optional.

const text = (max: number) => z.string().trim().max(max, "That text is too long.").nullish().transform((v) => v || null);
const day = z
  .union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Check the dates.")])
  .nullish()
  .transform((v) => (v ? new Date(`${v}T00:00:00Z`) : null))
  .refine((d) => !d || !Number.isNaN(d.getTime()), "Check the dates.");

const schema = z
  .object({
    kind: z.enum(DOCUMENT_KIND_KEYS, { error: "Choose the type of document." }),
    title: text(200),
    holder: text(200),
    number: text(100),
    issuedBy: text(200),
    issuedOn: day,
    expiresOn: day,
    note: text(5000),
    // Left out = keep the saved file, null = remove it.
    file: z.object({ key: z.string(), name: z.string().trim().max(255).transform((v) => v || null) }).nullish(),
  })
  .refine((v) => !v.issuedOn || !v.expiresOn || v.expiresOn >= v.issuedOn, "The expiry date is before the issue date.");

const message = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong. Please try again.");

export async function requestDocumentUpload(input: { contentType: string; size: number }): Promise<{ ok: true; key: string; uploadUrl: string } | { ok: false; error: string }> {
  await requireAdmin();
  try {
    return { ok: true, ...(await createDocumentUpload(input.contentType, input.size)) };
  } catch (error) {
    return { ok: false, error: message(error) };
  }
}

/** Adds a document, or (with `id`) changes one. */
export async function saveBusinessDocument(id: string | null, input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { file, ...fields } = parsed.data;

  const existing = id ? await prisma.businessDocument.findUnique({ where: { id }, select: { fileKey: true } }) : null;
  if (id && !existing) return { ok: false, error: "That document was deleted." };
  if (file) {
    try {
      await checkDocumentUpload(file.key);
    } catch (error) {
      return { ok: false, error: message(error) };
    }
  }

  const data = { ...fields, ...(file === undefined ? {} : { fileKey: file?.key ?? null, fileName: file?.name ?? null }) };
  if (id) await prisma.businessDocument.update({ where: { id }, data });
  else await prisma.businessDocument.create({ data });

  if (file !== undefined && existing?.fileKey && existing.fileKey !== file?.key) await removeFile(existing.fileKey);
  await logActivity(user, `${id ? "Edited" : "Added"} a business document: ${documentName(fields)}`, "/admin/documents");
  revalidatePath("/admin/documents");
  return { ok: true };
}

export async function deleteBusinessDocument(id: string): Promise<ActionResult> {
  const user = await requireAdmin();
  const doc = await prisma.businessDocument.findUnique({ where: { id }, select: { kind: true, title: true } });
  if (!doc) return { ok: false, error: "That document was already deleted." };
  await moveToBin(user, "document", id, documentName(doc));
  await logActivity(user, `Deleted a business document: ${documentName(doc)}`, "/admin/recycle-bin");
  revalidatePath("/admin/documents");
  return { ok: true };
}

// The record is already gone or changed, so a storage hiccup isn't the
// admin's problem — but it leaves a private file behind, so it's logged.
async function removeFile(key: string) {
  await deleteDocumentFile(key).catch((error) => console.error(`Could not delete business document file ${key}:`, error));
}
