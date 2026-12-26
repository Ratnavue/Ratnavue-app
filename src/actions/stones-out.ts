"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { quantityProblem } from "@/lib/stock-shared";
import { OUT_PURPOSE_KEYS } from "@/lib/stones-out-shared";
import { day, invalid, optionalDay, optionalPhone, optionalText } from "@/lib/validation/trade";
import type { ActionResult } from "./auth";

// Stones that are with a cutter, a lab, a broker... ADMIN only.

function refresh() {
  for (const path of ["/admin", "/admin/stones-out", "/admin/quick"]) revalidatePath(path);
  for (const path of ["/admin/lots", "/admin/gems", "/admin/jewelry"]) revalidatePath(path, "layout");
}

const details = {
  purpose: z.enum(OUT_PURPOSE_KEYS, { error: "Choose why they're out." }),
  holder: z.string().trim().min(1, "Enter who has them.").max(200),
  phone: optionalPhone(),
  sentOn: day,
  dueOn: optionalDay,
  note: optionalText(2000),
};
const inOrder = (v: { sentOn: Date; dueOn: Date | null }) => !v.dueOn || v.dueOn >= v.sentOn;
const OUT_OF_ORDER = "The date they're due back is before they were sent.";

const sendSchema = z
  .object({
    ...details,
    what: z.discriminatedUnion("type", [
      z.object({ type: z.literal("stones"), id: z.string().min(1, "Choose the stones."), quantity: z.coerce.number({ error: "Enter how many." }).positive("Enter how many.") }),
      z.object({ type: z.literal("gemstone"), id: z.string().min(1) }),
      z.object({ type: z.literal("jewelry"), id: z.string().min(1) }),
    ], { error: "Choose what is going out." }),
  })
  .refine(inOrder, OUT_OF_ORDER);

export async function sendOutAction(input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = sendSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { what, ...data } = parsed.data;
  const problem = await prisma.$transaction(async (tx): Promise<string | null> => {
    if (what.type === "stones") {
      // Locked, so the same stones can't go to two people at once.
      await tx.$queryRaw`SELECT "id" FROM "StockItem" WHERE "id" = ${what.id} FOR UPDATE`;
      const item = await tx.stockItem.findUnique({ where: { id: what.id }, select: { name: true, unit: true, quantity: true, uses: { select: { quantity: true } }, outs: { where: { backOn: null }, select: { quantity: true } } } });
      if (!item) return "Those stones are no longer in their lot.";
      const gone = [...item.uses, ...item.outs].reduce((n, u) => n + (u.quantity ?? 0), 0);
      const tooMany = quantityProblem(item, what.quantity, item.quantity - gone);
      if (tooMany) return tooMany;
      await tx.stoneOut.create({ data: { ...data, itemId: what.id, quantity: what.quantity } });
      return null;
    }
    const listing = what.type === "gemstone" ? { gemstoneId: what.id } : { jewelryId: what.id };
    const exists = what.type === "gemstone" ? await tx.gemstone.findUnique({ where: { id: what.id }, select: { id: true } }) : await tx.jewelryPiece.findUnique({ where: { id: what.id }, select: { id: true } });
    if (!exists) return "That listing no longer exists.";
    const already = await tx.stoneOut.findFirst({ where: { ...listing, backOn: null }, select: { holder: true } });
    if (already) return `That is already out with ${already.holder}.`;
    await tx.stoneOut.create({ data: { ...data, ...listing } });
    return null;
  });
  if (problem) return { ok: false, error: problem };
  await logActivity(user, `Sent stones out to ${data.holder}`, "/admin/stones-out");
  refresh();
  return { ok: true };
}

export async function updateOutAction(id: string, input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = z.object(details).refine(inOrder, OUT_OF_ORDER).safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { count } = await prisma.stoneOut.updateMany({ where: { id }, data: parsed.data });
  if (count === 0) return { ok: false, error: "That record was deleted." };
  await logActivity(user, `Edited stones out with ${parsed.data.holder}`, "/admin/stones-out");
  refresh();
  return { ok: true };
}

export async function markBackAction(id: string, input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = z.object({ backOn: day, backNote: optionalText(2000) }).safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const out = await prisma.stoneOut.findUnique({ where: { id }, select: { holder: true, sentOn: true, backOn: true } });
  if (!out || out.backOn) return { ok: false, error: "That is already marked as back." };
  if (parsed.data.backOn < out.sentOn) return { ok: false, error: "That's before they were sent." };
  await prisma.stoneOut.update({ where: { id }, data: parsed.data });
  await logActivity(user, `Stones came back from ${out.holder}`, "/admin/stones-out");
  refresh();
  return { ok: true };
}

export async function deleteOutAction(id: string): Promise<ActionResult> {
  const user = await requireAdmin();
  const out = await prisma.stoneOut.findUnique({ where: { id }, select: { holder: true } });
  if (!out) return { ok: false, error: "That was already deleted." };
  await prisma.stoneOut.delete({ where: { id } });
  await logActivity(user, `Deleted the record of stones out with ${out.holder}`);
  refresh();
  return { ok: true };
}
