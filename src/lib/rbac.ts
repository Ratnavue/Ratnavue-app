import { auth } from "@/lib/auth";
import { getAccountStanding } from "@/lib/account-standing";
import { isUserDisabled } from "@/lib/user-status";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { StaffArea } from "@/lib/staff-permissions";

export async function requireUser() {
  const session = await auth();
  if (!session?.user) {
    throw new Error("UNAUTHENTICATED");
  }
  // The session token can outlive an admin disabling the account, so every
  // server action that goes through here re-checks the account itself.
  const status = await getAccountStanding(session.user.id);
  if (isUserDisabled(status)) {
    throw new Error("ACCOUNT_DISABLED");
  }
  return session.user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "ADMIN") {
    throw new Error("FORBIDDEN");
  }
  return user;
}

/** For the back-office areas an admin can switch on per STAFF account (see
 * lib/staff-permissions.ts). An ADMIN always passes; a STAFF passes only if
 * that specific area is enabled for them. Every other admin action keeps
 * using requireAdmin() unchanged, so a new admin capability never becomes
 * available to STAFF just by existing. For anything with a market, also
 * call requireMarketAccess: having an area says nothing about which store
 * they may touch. */
export async function requireStaffArea(area: StaffArea) {
  const user = await requireUser();
  if (user.role === "ADMIN") return user;
  if (user.role === "STAFF" && user.staffPermissions.includes(area)) return user;
  throw new Error("FORBIDDEN");
}

/** True when this user is an ADMIN, or a STAFF member with the area
 * enabled. The non-throwing twin of requireStaffArea, for page rendering. */
export function hasStaffArea(user: { role: string; staffPermissions?: string[] } | null | undefined, area: StaffArea): boolean {
  if (!user) return false;
  return user.role === "ADMIN" || (user.role === "STAFF" && (user.staffPermissions ?? []).includes(area));
}

/** Throws unless this user may act on something in `market`. An ADMIN
 * always passes. STAFF passes only if their staffMarketScope is "both" or
 * matches exactly — re-checked against the item's own market every time,
 * never trusted from whichever list page a request came from. */
export async function requireMarketAccess(user: { role: string; staffMarketScope: string | null }, market: string): Promise<void> {
  if (user.role === "ADMIN") return;
  if (user.role === "STAFF" && (user.staffMarketScope === "both" || user.staffMarketScope === market)) return;
  throw new Error("FORBIDDEN");
}

/** Non-throwing twin of requireMarketAccess, for deciding whether a page
 * should render at all (a page answers "not found", never "forbidden"). */
export function hasMarketAccess(user: { role: string; staffMarketScope: string | null }, market: string): boolean {
  if (user.role === "ADMIN") return true;
  return user.role === "STAFF" && (user.staffMarketScope === "both" || user.staffMarketScope === market);
}

/** The market filter to apply to a catalog/review query for this user:
 * `undefined` = no restriction (ADMIN, or STAFF scoped to both). */
export function marketFilterFor(user: { role: string; staffMarketScope: string | null }): "intl" | "lk" | undefined {
  if (user.role === "ADMIN") return undefined;
  if (user.staffMarketScope === "intl" || user.staffMarketScope === "lk") return user.staffMarketScope;
  return undefined;
}

export async function getCurrentUser() {
  const session = await auth();
  return session?.user ?? null;
}

type OrderUser = { id?: string; role: string; staffMarketScope: string | null; staffPermissions?: string[] };

/** True when this user may open the Orders page at all: an ADMIN, or STAFF
 * with "orders" (every order in their store) or "promoterOrders" (only
 * the orders credited to them as a sales promoter). */
export function hasOrdersAccess(user: { role: string; staffPermissions?: string[] } | null | undefined): boolean {
  return hasStaffArea(user, "orders") || hasStaffArea(user, "promoterOrders");
}

/** requireStaffArea for the Orders page: either orders area will do. Pair it
 * with requireOrderAccess for the order being acted on. */
export async function requireOrdersArea() {
  const user = await requireUser();
  if (!hasOrdersAccess(user)) throw new Error("FORBIDDEN");
  return user;
}

/** The orders this person may see, as a filter for any order query: {} for
 * an ADMIN, their store for STAFF with "orders", and their store AND their
 * own promoter sales for STAFF with only "promoterOrders". Null: none. */
export async function orderScopeFor(user: OrderUser): Promise<Prisma.OrderWhereInput | null> {
  if (user.role === "ADMIN") return {};
  if (user.role !== "STAFF") return null;
  const market = marketFilterFor(user);
  const inMarket = market ? { market } : {};
  if (hasStaffArea(user, "orders")) return inMarket;
  if (!hasStaffArea(user, "promoterOrders")) return null;
  const promoter = user.id ? await prisma.salesReferralPromoter.findUnique({ where: { userId: user.id }, select: { id: true } }) : null;
  // Not (or no longer) a promoter: nothing is theirs.
  return { ...inMarket, referredByPromoterId: promoter?.id ?? "__none__" };
}

type OrderRef = { market: string; referredByPromoterId?: string | null };

/** Non-throwing: may this person see and act on this order? Pass the order
 * already loaded (its market and referredByPromoterId), or its id. The
 * same rule as orderScopeFor, checked against one order. */
export async function canAccessOrder(user: OrderUser, order: OrderRef | string): Promise<boolean> {
  if (user.role === "ADMIN") return true;
  if (user.role !== "STAFF") return false;
  const ref = typeof order === "string" ? await prisma.order.findUnique({ where: { id: order }, select: { market: true, referredByPromoterId: true } }) : order;
  if (!ref || !hasMarketAccess(user, ref.market)) return false;
  if (hasStaffArea(user, "orders")) return true;
  if (!hasStaffArea(user, "promoterOrders") || !ref.referredByPromoterId || !user.id) return false;
  const promoter = await prisma.salesReferralPromoter.findUnique({ where: { userId: user.id }, select: { id: true } });
  return promoter?.id === ref.referredByPromoterId;
}

/** Throws unless this person may act on this order (store, and for a
 * promoter-only staff member, that it's one of their own sales). */
export async function requireOrderAccess(user: OrderUser, order: OrderRef | string): Promise<void> {
  if (!(await canAccessOrder(user, order))) throw new Error("FORBIDDEN");
}
