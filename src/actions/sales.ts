"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { deleteSale, updateSale, verifyOwnPassword, type SaleResult } from "@/lib/sales";

// The Sales page's edit and delete. Admin only, and each asks for the
// admin's own password again (lib/sales.ts's verifyOwnPassword).

function revalidateSales(orderId: string) {
  revalidatePath("/admin/sales");
  revalidatePath(`/admin/sales/${orderId}`);
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/account/orders");
  revalidatePath("/lk/account/orders");
}

const editSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("registered"), userId: z.string().min(1, "Look up and select the customer first.") }),
  z.object({
    mode: z.literal("walk-in"),
    name: z.string().max(200).optional(),
    phone: z.string().max(50).optional(),
    email: z.string().trim().email("Check the email address.").max(200).optional().or(z.literal("")),
  }),
]);

export async function updateSaleAction(orderId: string, password: string, input: unknown): Promise<SaleResult> {
  const admin = await requireAdmin();
  const check = await verifyOwnPassword(admin.id, password);
  if (!check.ok) return check;

  const raw = (input ?? {}) as { customer?: unknown; prices?: unknown };
  const customer = editSchema.safeParse(raw.customer);
  if (!customer.success) return { ok: false, error: customer.error.issues[0]?.message ?? "Check the customer details." };
  const prices = z.record(z.string(), z.coerce.number()).safeParse(raw.prices ?? {});
  if (!prices.success) return { ok: false, error: "Check the price on every item." };

  const result = await updateSale(orderId, { customer: customer.data, prices: prices.data }, admin.id);
  if (result.ok) await logActivity(admin, "Edited a store sale", `/admin/sales/${orderId}`);
  revalidateSales(orderId);
  return result;
}

export async function deleteSaleAction(orderId: string, password: string): Promise<SaleResult> {
  const admin = await requireAdmin();
  const check = await verifyOwnPassword(admin.id, password);
  if (!check.ok) return check;
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { orderNumber: true } });
  const result = await deleteSale(orderId);
  if (result.ok) await logActivity(admin, `Deleted store sale ${order?.orderNumber ?? orderId}`);
  revalidateSales(orderId);
  return result;
}

export async function findSaleCustomer(email: string): Promise<{ id: string; name: string | null; email: string; phone: string | null } | null> {
  await requireAdmin();
  const trimmed = email.trim();
  if (!trimmed) return null;
  return prisma.user.findFirst({ where: { email: { equals: trimmed, mode: "insensitive" } }, select: { id: true, name: true, email: true, phone: true } });
}
