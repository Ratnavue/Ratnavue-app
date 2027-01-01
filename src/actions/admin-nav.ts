"use server";

import { prisma } from "@/lib/prisma";
import { hasStaffArea, marketFilterFor, orderScopeFor, requireUser } from "@/lib/rbac";
import { getAttention, navCounts } from "@/lib/admin-attention";
import { parseItemNumber } from "@/lib/item-number";
import { saleCode } from "@/lib/trade-shared";

function backOffice(user: Awaited<ReturnType<typeof requireUser>>) {
  if (user.role !== "ADMIN" && user.role !== "STAFF") throw new Error("FORBIDDEN");
  return user;
}

/** The sidebar's badges, fetched again as the admin moves around. */
export async function navCountsAction(): Promise<Record<string, { count: number; urgent: boolean }>> {
  const user = backOffice(await requireUser());
  return navCounts(await getAttention(user));
}

export type RecordKind = "gem" | "jewelry" | "order" | "customer" | "manualCustomer" | "supplier" | "buyer" | "sale";

export interface RecordHit {
  kind: RecordKind;
  href: string;
  title: string;
  sub: string | null;
}

const PER_KIND = 4;

/**
 * Records for the Ctrl K search: listings by name or item number (G-000123),
 * orders by number or email, people by name, email or phone, private sales
 * by number (PS-0012) or description. Each kind only for someone who has
 * that part of the back office, and a single-store staff member sees only
 * their own store's listings and orders.
 */
export async function searchAdminRecordsAction(query: string): Promise<RecordHit[]> {
  const user = backOffice(await requireUser());
  const q = String(query ?? "").trim().slice(0, 100);
  if (q.length < 2) return [];
  const isAdmin = user.role === "ADMIN";
  const scoped = marketFilterFor(user);
  const inMarket = scoped ? { market: scoped } : {};
  const contains = { contains: q, mode: "insensitive" as const };
  const item = parseItemNumber(q);
  const digits = q.replace(/\D/g, "").replace(/^0+/, "");
  const phone = digits.length >= 6 && /^[\d\s+()-]+$/.test(q) ? { contains: digits } : null;
  const saleNumber = /^(ps[\s-]*)?\d{1,6}$/i.test(q) ? Number(q.replace(/\D/g, "")) : null;
  const none = Promise.resolve([] as never[]);
  const orderWhere = await orderScopeFor(user);
  const catalog = hasStaffArea(user, "catalog");

  const [gems, jewelry, orders, customers, manual, suppliers, buyers, sales] = await Promise.all([
    catalog
      ? prisma.gemstone.findMany({ where: { ...inMarket, OR: [{ name: contains }, ...(item?.kind === "gemstone" ? [{ itemNumber: item.itemNumber }] : [])] }, select: { id: true, name: true, itemNumber: true, stockStatus: true }, take: PER_KIND, orderBy: { updatedAt: "desc" } })
      : none,
    catalog
      ? prisma.jewelryPiece.findMany({ where: { ...inMarket, OR: [{ name: contains }, ...(item?.kind === "jewelry" ? [{ itemNumber: item.itemNumber }] : [])] }, select: { id: true, name: true, itemNumber: true, stockStatus: true }, take: PER_KIND, orderBy: { updatedAt: "desc" } })
      : none,
    orderWhere
      ? prisma.order.findMany({ where: { ...orderWhere, OR: [{ orderNumber: contains }, { user: { email: contains } }] }, select: { id: true, orderNumber: true, status: true, user: { select: { email: true } } }, take: PER_KIND, orderBy: { createdAt: "desc" } })
      : none,
    isAdmin
      ? prisma.user.findMany({ where: { role: "CUSTOMER", OR: [{ name: contains }, { email: contains }, ...(phone ? [{ phone }] : [])] }, select: { id: true, name: true, email: true }, take: PER_KIND })
      : none,
    isAdmin
      ? prisma.manualCustomer.findMany({ where: { OR: [{ name: contains }, { email: contains }, ...(phone ? [{ phone }, { whatsapp: phone }] : [])] }, select: { id: true, name: true, email: true, phone: true }, take: PER_KIND })
      : none,
    isAdmin
      ? prisma.supplier.findMany({ where: { OR: [{ name: contains }, { role: contains }, ...(phone ? [{ phone }, { whatsapp: phone }] : [])] }, select: { id: true, name: true, role: true }, take: PER_KIND })
      : none,
    hasStaffArea(user, "requests")
      ? prisma.externalBuyer.findMany({ where: { OR: [{ name: contains }, { company: contains }, { email: contains }, ...(phone ? [{ phone }, { whatsapp: phone }] : [])] }, select: { id: true, name: true, company: true, country: true }, take: PER_KIND })
      : none,
    isAdmin
      ? prisma.tradeSale.findMany({ where: { OR: [{ description: contains }, ...(saleNumber ? [{ number: saleNumber }] : [])] }, select: { id: true, number: true, description: true }, take: PER_KIND, orderBy: { soldAt: "desc" } })
      : none,
  ]);

  return [
    ...gems.map((g): RecordHit => ({ kind: "gem", href: `/admin/gems/${g.id}`, title: g.name, sub: `${g.itemNumber} · ${g.stockStatus}` })),
    ...jewelry.map((j): RecordHit => ({ kind: "jewelry", href: `/admin/jewelry/${j.id}`, title: j.name, sub: `${j.itemNumber} · ${j.stockStatus}` })),
    ...orders.map((o): RecordHit => ({ kind: "order", href: `/admin/orders/${o.id}`, title: o.orderNumber, sub: [o.user?.email, o.status].filter(Boolean).join(" · ") })),
    ...customers.map((c): RecordHit => ({ kind: "customer", href: `/admin/customers/${c.id}`, title: c.name || c.email, sub: c.name ? c.email : null })),
    ...manual.map((c): RecordHit => ({ kind: "manualCustomer", href: `/admin/customers/manual/${c.id}`, title: c.name, sub: c.email || c.phone })),
    ...suppliers.map((s): RecordHit => ({ kind: "supplier", href: `/admin/suppliers/${s.id}`, title: s.name, sub: s.role })),
    ...buyers.map((b): RecordHit => ({ kind: "buyer", href: `/admin/external-buyers/${b.id}`, title: b.name, sub: [b.company, b.country].filter(Boolean).join(" · ") || null })),
    ...sales.map((s): RecordHit => ({ kind: "sale", href: `/admin/ledger/${s.id}`, title: s.description, sub: saleCode(s.number) })),
  ];
}
