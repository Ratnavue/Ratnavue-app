"use server";

import { prisma } from "@/lib/prisma";
import { hasMarketAccess, requireStaffArea } from "@/lib/rbac";

export interface OrderPeekLine {
  label: string;
  itemNumber: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  image: string | null;
  href: string | null;
}

export interface OrderPeek {
  id: string;
  orderNumber: string;
  status: string;
  market: "intl" | "lk";
  currency: string;
  paymentMethod: string;
  createdAt: string;
  paidAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  customer: { name: string; email: string | null; phone: string; registered: boolean };
  /** Null until the customer has given shipping details. */
  address: string[] | null;
  lines: OrderPeekLine[];
  /** The money, in order, with keys under admin.orderPanel.money. Zero amounts left out. */
  money: { key: string; amount: number }[];
  total: number;
  shipping: { carrier: string | null; trackingNumber: string | null; trackingUrl: string | null };
  flags: { needsShippingDetails: boolean; shippingToBeArranged: boolean; needsPointsApproval: boolean; manualSale: boolean; fromQuote: boolean; fromSourcing: boolean };
  /** Whether the panel may offer the Ship form (same rule as the list's Ship button). */
  canShip: boolean;
  /** Whether it may offer Mark delivered (admins only, as on the list). */
  canDeliver: boolean;
}

const FIRST_PHOTO = { where: { type: "IMAGE" as const }, orderBy: [{ isPrimary: "desc" as const }, { sortOrder: "asc" as const }], take: 1, select: { url: true } };

/**
 * One order, for the side panel on the admin orders list. Null when it
 * doesn't exist or is in a store this person can't see.
 */
export async function orderPeekAction(id: string): Promise<OrderPeek | null> {
  const user = await requireStaffArea("orders");
  if (typeof id !== "string" || !id) return null;
  const o = await prisma.order.findUnique({
    where: { id },
    include: {
      user: { select: { email: true, name: true } },
      items: {
        include: {
          gemstone: { select: { id: true, itemNumber: true, media: FIRST_PHOTO } },
          jewelry: { select: { id: true, itemNumber: true, media: FIRST_PHOTO } },
        },
      },
    },
  });
  if (!o || !hasMarketAccess(user, o.market)) return null;

  const money = [
    { key: "subtotal", amount: o.subtotal },
    { key: "discount", amount: -(o.discountAmount + o.birthdayDiscountAmount + o.bundleDiscountAmount) },
    { key: "points", amount: -o.pointsDiscountAmount },
    { key: "shipping", amount: o.shippingAmount },
    { key: "handling", amount: o.handlingFeeAmount },
    { key: "tax", amount: o.taxAmount },
  ].filter((m) => m.key === "subtotal" || Math.abs(m.amount) > 0.0001);

  return {
    id: o.id,
    orderNumber: o.orderNumber,
    status: o.status,
    market: o.market === "lk" ? "lk" : "intl",
    currency: o.currency,
    paymentMethod: o.paymentMethod,
    createdAt: o.createdAt.toISOString(),
    paidAt: o.paidAt?.toISOString() ?? null,
    shippedAt: o.shippedAt?.toISOString() ?? null,
    deliveredAt: o.deliveredAt?.toISOString() ?? null,
    customer: {
      name: o.shipName.trim() || o.user?.name || "",
      email: o.user?.email ?? o.buyerEmail ?? null,
      phone: o.shipPhone,
      registered: Boolean(o.user),
    },
    address: o.needsShippingDetails
      ? null
      : [o.shipAddressLine1, o.shipAddressLine2, [o.shipCity, o.shipPostalCode].filter(Boolean).join(" "), o.shipCountry].filter((l): l is string => Boolean(l && l.trim())),
    lines: o.items.map((i) => {
      const item = i.gemstone ?? i.jewelry;
      return {
        label: i.label,
        itemNumber: item?.itemNumber ?? null,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        lineTotal: i.lineTotal,
        image: item?.media[0]?.url ?? null,
        href: i.gemstone ? `/admin/gems/${i.gemstone.id}` : i.jewelry ? `/admin/jewelry/${i.jewelry.id}` : null,
      };
    }),
    money,
    total: o.total,
    shipping: { carrier: o.carrier, trackingNumber: o.trackingNumber, trackingUrl: o.trackingUrl },
    flags: {
      needsShippingDetails: o.needsShippingDetails,
      shippingToBeArranged: o.shippingToBeArranged,
      needsPointsApproval: o.needsPointsApproval,
      manualSale: o.manualSale,
      fromQuote: Boolean(o.quoteRequestId),
      fromSourcing: Boolean(o.sourcingRequestId),
    },
    canShip: o.status === "PAID" && !o.needsShippingDetails,
    canDeliver: user.role === "ADMIN" && o.status === "SHIPPED",
  };
}
