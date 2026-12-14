"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/rbac";
import { actorName, logActivity } from "@/lib/activity";
import { checkDocumentUpload, deleteDocumentFile } from "@/lib/business-documents";
import { BIN_KINDS, emptyFromBin, restoreFromBin } from "@/lib/recycle-bin";
import { StockError, syncListingCosts } from "@/lib/stock";
import { syncJewelryCosts } from "@/lib/making-costs";
import { invalid, optionalEmail, optionalText } from "@/lib/validation/trade";
import type { ActionResult } from "./auth";

// Private notes, the recycle bin and the business profile. ADMIN only.

// ---------- Notes ----------

export interface NoteOwner {
  gemstoneId?: string;
  jewelryId?: string;
  lotId?: string;
}

const noteSchema = z.object({
  text: z.string().trim().min(1, "Write something first.").max(5000, "That note is too long."),
  owner: z.union([z.strictObject({ gemstoneId: z.string() }), z.strictObject({ jewelryId: z.string() }), z.strictObject({ lotId: z.string() })]),
});

const refreshNotes = () => ["/admin/gems", "/admin/jewelry", "/admin/lots"].forEach((path) => revalidatePath(path, "layout"));

export async function addNoteAction(owner: NoteOwner, text: string): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = noteSchema.safeParse({ owner, text });
  if (!parsed.success) return invalid(parsed.error);
  await prisma.itemNote.create({ data: { ...parsed.data.owner, text: parsed.data.text, byName: actorName(user) } });
  refreshNotes();
  return { ok: true };
}

export async function deleteNoteAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  await prisma.itemNote.deleteMany({ where: { id } });
  refreshNotes();
  return { ok: true };
}

// ---------- Recycle bin ----------

export async function restoreAction(id: string): Promise<ActionResult> {
  const user = await requireAdmin();
  try {
    const restored = await restoreFromBin(id);
    for (const lotId of restored.lotIds) await syncListingCosts({ lotId });
    // The pieces a restored making expense is shared with again.
    await syncJewelryCosts(restored.jewelryIds);
    await logActivity(user, `Restored from the recycle bin: ${BIN_KINDS[restored.kind] ?? "Item"} ${restored.label}`);
  } catch (error) {
    if (error instanceof StockError) return { ok: false, error: error.message };
    throw error;
  }
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function deleteForeverAction(id: string): Promise<ActionResult> {
  const user = await requireAdmin();
  const record = await prisma.deletedRecord.findUnique({ where: { id }, select: { label: true } });
  if (!record) return { ok: false, error: "That's no longer in the recycle bin." };
  await emptyFromBin({ id });
  await logActivity(user, `Deleted for good: ${record.label}`);
  revalidatePath("/admin/recycle-bin");
  return { ok: true };
}

// ---------- Business profile ----------

const profileSchema = z.object({
  name: optionalText(120),
  tagline: optionalText(160),
  address: optionalText(500),
  phone: optionalText(100),
  email: optionalEmail,
  website: optionalText(200),
  registrationNo: optionalText(100),
  taxNo: optionalText(100),
  footer: optionalText(2000),
  // Left out = keep the saved logo, null = remove it.
  logo: z.object({ key: z.string() }).nullish(),
});

export async function saveBusinessProfileAction(input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { logo, ...fields } = parsed.data;
  if (logo) {
    if (logo.key.endsWith(".pdf")) return { ok: false, error: "Use an image for the logo." };
    const problem = await checkDocumentUpload(logo.key).then(() => null, (e: Error) => e.message);
    if (problem) return { ok: false, error: problem };
  }
  const before = await prisma.businessProfile.findUnique({ where: { id: "default" }, select: { logoKey: true } });
  const data = { ...fields, ...(logo === undefined ? {} : { logoKey: logo?.key ?? null }) };
  await prisma.businessProfile.upsert({ where: { id: "default" }, create: { id: "default", ...data }, update: data });
  if (logo !== undefined && before?.logoKey && before.logoKey !== logo?.key) await deleteDocumentFile(before.logoKey).catch((error) => console.error("Could not delete the old logo:", error));
  await logActivity(user, "Changed the business profile", "/admin/business-profile");
  revalidatePath("/admin", "layout");
  return { ok: true };
}
