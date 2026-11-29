import bcrypt from "bcryptjs";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { recordPointsTransaction } from "@/lib/rewards";
import { recomputeJewelryAvailability } from "@/lib/orders";
import { roundMoney } from "@/lib/payment-ledger";
import { settleIfFullyPaid } from "@/lib/payments";

// The admin Sales page (/admin/sales): every sale in one place, with editing
// and deleting — both guarded by the admin re-entering their password.
//
// A "sale" is an order money was taken for (paid, shipped, delivered) plus
// any sale recorded in the back office that hasn't been cancelled, even if
// only part-paid.

export const SALE_WHERE: Prisma.OrderWhereInput = {
  OR: [{ status: { in: ["PAID", "SHIPPED", "DELIVERED"] } }, { manualSale: true, status: { not: "CANCELLED" } }],
};

export const SALE_STATUS_STYLES: Record<string, string> = {
  PENDING_PAYMENT: "bg-amber-50 text-amber-800 border-amber-200",
  PAID: "bg-emerald-50 text-emerald-800 border-emerald-200",
  SHIPPED: "bg-sapphire-soft/15 text-sapphire border-sapphire-soft/30",
  DELIVERED: "bg-gold-soft/25 text-charcoal border-gold/40",
  PAYMENT_FAILED: "bg-red-50 text-red-700 border-red-200",
  PAYMENT_REVERSED: "bg-red-50 text-red-700 border-red-200",
};

export type SaleResult = { ok: true; message?: string } | { ok: false; error: string };

/**
 * Re-checks the signed-in admin's own password before a sensitive change.
 * Five tries per 15 minutes, so a left-open session can't be used to guess it.
 */
export async function verifyOwnPassword(userId: string, password: string): Promise<SaleResult> {
  if (!password) return { ok: false, error: "Enter your password." };
  const limit = await checkRateLimit(`sensitive-action:${userId}`, { limit: 5, windowSeconds: 15 * 60 });
  if (!limit.allowed) return { ok: false, error: "Too many password attempts. Try again in 15 minutes." };
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  if (!user?.passwordHash) {
    return { ok: false, error: "Your account has no password (you sign in with Google). Set one under Account → Change password first." };
  }
  if (!(await bcrypt.compare(password, user.passwordHash))) return { ok: false, error: "That password isn't right." };
  return { ok: true };
}

export type SaleCustomerInput =
  | { mode: "registered"; userId: string }
  | { mode: "walk-in"; name?: string; phone?: string; email?: string };

export interface SaleEditInput {
  customer: SaleCustomerInput;
  /** New unit prices by order-item id. Only for sales recorded in the back office. */
  prices?: Record<string, number>;
}

/**
 * Edits a sale: who bought it, and (for a sale recorded in the back office)
 * what each item sold for. Points earned on it follow the customer: taken
 * back from the old account and given to the new one.
 */
export async function updateSale(orderId: string, input: SaleEditInput, actorId: string): Promise<SaleResult> {
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) return { ok: false, error: "Sale not found." };

  let newUserId: string | null = null;
  let customerName = order.shipName;
  let customerPhone = order.shipPhone;
  let buyerEmail: string | null = null;
  if (input.customer.mode === "registered") {
    const user = await prisma.user.findUnique({ where: { id: input.customer.userId }, select: { id: true, name: true, phone: true } });
    if (!user) return { ok: false, error: "That customer couldn't be found." };
    newUserId = user.id;
    // Keep the contact details already on the sale unless it had none.
    if (order.userId !== user.id && order.manualSale) {
      customerName = user.name ?? "";
      customerPhone = user.phone ?? "";
    }
  } else {
    customerName = input.customer.name?.trim() ?? "";
    customerPhone = input.customer.phone?.trim() ?? "";
    buyerEmail = input.customer.email?.trim() || null;
  }

  const priceChanges = Object.entries(input.prices ?? {}).filter(([id, price]) => {
    const item = order.items.find((i) => i.id === id);
    return item && roundMoney(price) !== roundMoney(item.unitPrice);
  });
  if (priceChanges.length > 0 && !order.manualSale) {
    return { ok: false, error: "Prices can only be changed on sales recorded here — an online order's price is what the customer was charged." };
  }
  if (priceChanges.some(([, p]) => !(p >= 0) || p > 1_000_000_000)) return { ok: false, error: "Check the price on every item." };

  const customerChanged = newUserId !== order.userId;

  await prisma.$transaction(async (tx) => {
    // Points earned on this sale move with it.
    if (customerChanged && order.userId) {
      const earned = await tx.pointsTransaction.aggregate({
        where: { userId: order.userId, orderId, reason: { in: ["EARNED_PURCHASE", "GEM_DIG_BONUS"] } },
        _sum: { amount: true },
      });
      const moved = earned._sum.amount ?? 0;
      if (moved !== 0) {
        await recordPointsTransaction(tx, { userId: order.userId, amount: -moved, reason: "ADMIN_ADJUSTMENT", orderId });
        if (newUserId) await recordPointsTransaction(tx, { userId: newUserId, amount: moved, reason: "EARNED_PURCHASE", orderId });
      }
    }

    let subtotal = order.subtotal;
    let total = order.total;
    if (priceChanges.length > 0) {
      for (const [id, price] of priceChanges) {
        const item = order.items.find((i) => i.id === id)!;
        await tx.orderItem.update({ where: { id }, data: { unitPrice: roundMoney(price), lineTotal: roundMoney(price * item.quantity) } });
      }
      const priceOf = (id: string, fallback: number) => {
        const change = priceChanges.find(([cid]) => cid === id);
        return change ? roundMoney(change[1]) : fallback;
      };
      subtotal = roundMoney(order.items.reduce((sum, i) => sum + priceOf(i.id, i.unitPrice) * i.quantity, 0));
      // Keep whatever sat between subtotal and total (discounts, fees) as it was.
      total = roundMoney(order.total + (subtotal - order.subtotal));
    }

    await tx.order.update({
      where: { id: orderId },
      data: { userId: newUserId, buyerEmail, shipName: customerName, shipPhone: customerPhone, subtotal, total },
    });
  });

  // A lower price may now be covered by what was already paid.
  const note = priceChanges.length > 0 ? await settleIfFullyPaid(orderId, { id: actorId, role: "ADMIN" }) : undefined;
  return { ok: true, message: note ? `Saved. ${note}` : "Saved." };
}

/**
 * Deletes a sale outright: its items go back on sale, points earned or spent
 * on it are undone, its payments, chat and referral commission go with it.
 * Refused once a commission on it has been paid out.
 */
export async function deleteSale(orderId: string): Promise<SaleResult> {
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true, salesReferralCommission: true } });
  if (!order) return { ok: false, error: "Sale not found." };
  if (order.salesReferralCommission?.payoutRequestId) {
    return { ok: false, error: "A referral commission on this sale has already been paid out, so it can't be deleted." };
  }

  await prisma.$transaction(async (tx) => {
    // Items back on sale.
    const gemstoneIds = order.items.map((i) => i.gemstoneId).filter((id): id is string => id != null);
    const variantItems = order.items.filter((i) => i.jewelryVariantId != null);
    const plainJewelryIds = order.items.filter((i) => i.jewelryId != null && i.jewelryVariantId == null).map((i) => i.jewelryId!);
    const held = { in: ["SOLD", "RESERVED"] as ("SOLD" | "RESERVED")[] };
    if (gemstoneIds.length) await tx.gemstone.updateMany({ where: { id: { in: gemstoneIds }, stockStatus: held }, data: { stockStatus: "AVAILABLE" } });
    if (plainJewelryIds.length) await tx.jewelryPiece.updateMany({ where: { id: { in: plainJewelryIds }, stockStatus: held }, data: { stockStatus: "AVAILABLE" } });
    if (variantItems.length) {
      await tx.jewelryVariant.updateMany({ where: { id: { in: variantItems.map((i) => i.jewelryVariantId!) }, stockStatus: held }, data: { stockStatus: "AVAILABLE" } });
      await recomputeJewelryAvailability(tx, variantItems.map((i) => i.jewelryId!));
    }

    // Undo every points movement tied to this sale, per account.
    const byUser = await tx.pointsTransaction.groupBy({ by: ["userId"], where: { orderId }, _sum: { amount: true } });
    for (const row of byUser) {
      const net = row._sum.amount ?? 0;
      if (net !== 0) await recordPointsTransaction(tx, { userId: row.userId, amount: -net, reason: "ADMIN_ADJUSTMENT", orderId });
    }

    if (order.salesReferralCommission) await tx.salesReferralCommission.delete({ where: { id: order.salesReferralCommission.id } });
    // Items, payments, chat thread and any refund request cascade.
    await tx.order.delete({ where: { id: orderId } });
  });
  return { ok: true, message: `Sale ${order.orderNumber} deleted.` };
}
