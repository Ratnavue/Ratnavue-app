"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { moveToBin } from "@/lib/recycle-bin";
import { invalid, supplierSchema } from "@/lib/validation/trade";
import type { ActionResult } from "./auth";

/** Adds a supplier, or (with `id`) changes one. */
export async function saveSupplierAction(id: string | null, input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = supplierSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (id) {
    const { count } = await prisma.supplier.updateMany({ where: { id }, data: parsed.data });
    if (count === 0) return { ok: false, error: "That supplier was deleted." };
  }
  const supplierId = id ?? (await prisma.supplier.create({ data: parsed.data })).id;
  await logActivity(user, `${id ? "Edited" : "Added"} supplier ${parsed.data.name}`, `/admin/suppliers/${supplierId}`);
  revalidatePath("/admin/suppliers", "layout");
  revalidatePath("/admin/lots", "layout");
  return { ok: true, redirectTo: id ? undefined : `/admin/suppliers/${supplierId}` };
}

export async function deleteSupplierAction(id: string): Promise<ActionResult> {
  const user = await requireAdmin();
  const supplier = await prisma.supplier.findUnique({ where: { id }, select: { name: true, _count: { select: { lots: true } } } });
  if (!supplier) return { ok: false, error: "That supplier was already deleted." };
  if (supplier._count.lots > 0) return { ok: false, error: "This supplier has lots recorded, so they can't be deleted." };
  await moveToBin(user, "supplier", id, supplier.name);
  await logActivity(user, `Deleted supplier ${supplier.name}`, "/admin/recycle-bin");
  revalidatePath("/admin/suppliers", "layout");
  return { ok: true, redirectTo: "/admin/suppliers" };
}
