"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireOrdersArea, requireOrderAccess } from "@/lib/rbac";
import { RECORDABLE_METHODS, changeOrderStatus, deletePayment, movePayment, recordPayment, type PaymentResult } from "@/lib/payments";

// The admin payments panel on an order (components/admin/OrderPaymentsPanel).
// Recording money is everyday work, so staff with the orders area may do it
// (in their own store); moving or deleting a payment and changing an order's
// payment status are corrections, admin only.

function revalidateOrder(orderId: string) {
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/orders");
  revalidatePath("/account/orders");
  revalidatePath("/lk/account/orders");
}

const recordSchema = z.object({
  amount: z.coerce.number().positive("Enter an amount above zero.").max(1_000_000_000),
  method: z.enum(RECORDABLE_METHODS),
  reference: z.string().max(200).optional().or(z.literal("")),
  note: z.string().max(500).optional().or(z.literal("")),
  // A date input ("2026-11-29"); blank = now.
  receivedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
});

export async function recordOrderPaymentAction(orderId: string, formData: FormData): Promise<PaymentResult> {
  const user = await requireOrdersArea();
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { market: true, referredByPromoterId: true } });
  if (!order) return { ok: false, error: "Order not found." };
  await requireOrderAccess(user, order);

  const parsed = recordSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the payment details." };
  const d = parsed.data;
  // A past date keeps the time of day out of it (midday, so no timezone moves it a day).
  const receivedAt = d.receivedAt ? new Date(`${d.receivedAt}T12:00:00`) : null;
  if (receivedAt && receivedAt.getTime() > Date.now() + 24 * 60 * 60 * 1000) return { ok: false, error: "The date received can't be in the future." };

  const result = await recordPayment(orderId, { amount: d.amount, method: d.method, reference: d.reference, note: d.note, receivedAt }, {
    id: user.id,
    role: user.role as "ADMIN" | "STAFF",
  });
  revalidateOrder(orderId);
  return result;
}

export async function moveOrderPaymentAction(paymentId: string, formData: FormData): Promise<PaymentResult> {
  const admin = await requireAdmin();
  const target = String(formData.get("targetOrderNumber") ?? "").trim();
  if (!target) return { ok: false, error: "Enter the order number to move it to." };
  const reason = String(formData.get("reason") ?? "").slice(0, 300);
  const payment = await prisma.orderPayment.findUnique({ where: { id: paymentId }, select: { orderId: true } });
  const result = await movePayment(paymentId, target, { id: admin.id, role: "ADMIN" }, reason);
  if (payment) revalidateOrder(payment.orderId);
  revalidatePath("/admin/orders/[id]", "page");
  return result;
}

export async function deleteOrderPaymentAction(paymentId: string): Promise<PaymentResult> {
  await requireAdmin();
  const payment = await prisma.orderPayment.findUnique({ where: { id: paymentId }, select: { orderId: true } });
  const result = await deletePayment(paymentId);
  if (payment) revalidateOrder(payment.orderId);
  return result;
}

const statusSchema = z.object({
  target: z.enum(["PAID", "PAYMENT_REVERSED", "CANCELLED"]),
  reason: z.string().max(1000).optional().or(z.literal("")),
});

export async function changeOrderStatusAction(orderId: string, formData: FormData): Promise<PaymentResult> {
  const admin = await requireAdmin();
  const parsed = statusSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { ok: false, error: "Choose a status." };
  const result = await changeOrderStatus(orderId, parsed.data.target, { id: admin.id, role: "ADMIN" }, parsed.data.reason);
  revalidateOrder(orderId);
  if (result.ok && parsed.data.target === "CANCELLED") {
    revalidatePath("/admin/auctions");
    revalidatePath("/auction");
  }
  return result;
}
