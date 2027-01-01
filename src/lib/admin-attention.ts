import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hasStaffArea, orderScopeFor } from "@/lib/rbac";
import { getAuctionDisplayState } from "@/lib/auctions";
import type { getOwedRows } from "@/lib/trade-payments";
import { todayInColombo } from "@/lib/trade-shared";

// What's waiting on the shop: the dashboard's "Needs your attention" and the
// counts beside the sidebar's pages. Each thing is counted only for someone
// who has that part of the back office, and a single-store staff member
// counts only their own store's orders.

export type AttentionKey =
  | "unread" | "buyerReplies" | "toShip" | "refunds" | "quotes" | "sourcing" | "buyerReactions"
  | "awaitingPayment" | "auctions" | "wholesale" | "reviews" | "owedLate" | "stonesLate";

export interface Attention {
  key: AttentionKey;
  count: number;
  /** Where to deal with it: a filtered list where there is one. */
  href: string;
  /** The sidebar page it belongs to. */
  page: string;
  /** Waiting on you for money or a customer: shown first, in amber. */
  urgent: boolean;
}

export interface AttentionUser {
  /** Needed for a staff member who sees only their own promoter orders. */
  id?: string;
  role: string;
  staffPermissions?: string[];
  staffMarketScope: string | null;
}

const DAY = 24 * 60 * 60 * 1000;
function daysAgo(n: number): Date {
  const d = new Date();
  d.setTime(d.getTime() - n * DAY);
  return d;
}

/**
 * Everything waiting, most pressing first, with the empty ones left out.
 * Late payments owed to you take reading the whole ledger, so they count
 * only when the caller already has the owed rows (the dashboard does; the
 * sidebar doesn't).
 */
export async function getAttention(user: AttentionUser, { owed = null }: { owed?: Awaited<ReturnType<typeof getOwedRows>> | null } = {}): Promise<Attention[]> {
  const isAdmin = user.role === "ADMIN";
  const requests = hasStaffArea(user, "requests");
  // Customer chats: the full requests area, or messages on their own.
  const messages = requests || hasStaffArea(user, "messages");
  // Which orders count: their store, or only their own promoter sales.
  const orderWhere = await orderScopeFor(user);
  const orders = orderWhere !== null;
  const none = <T,>(value: T) => Promise.resolve(value);
  const startOfToday = new Date(`${todayInColombo()}T00:00:00Z`);

  const [unread, buyerComments, reactions, toShip, refunds, awaitingPayment, quotes, sourcing, auctions, wholesale, reviews, stonesLate] = await Promise.all([
    // Conversations with a customer message the shop hasn't opened since.
    messages
      ? prisma.$queryRaw<{ n: bigint | number }[]>(Prisma.sql`
          SELECT COUNT(DISTINCT m."threadId") AS n
          FROM "ChatMessage" m JOIN "ChatThread" t ON t.id = m."threadId"
          WHERE m."senderRole"::text = 'CUSTOMER' AND (t."lastReadByAdminAt" IS NULL OR m."createdAt" > t."lastReadByAdminAt")`)
      : none([{ n: 0 }]),
    // External buyers' comments of the last month, to find those still waiting on a reply.
    requests ? prisma.externalComment.findMany({ where: { createdAt: { gte: daysAgo(30) } }, orderBy: { createdAt: "asc" }, select: { requestId: true, fromBuyer: true } }) : none([]),
    requests ? prisma.externalSubmission.findMany({ where: { buyerRespondedAt: { gte: daysAgo(7) }, buyerResponse: { not: null } }, select: { requestId: true } }) : none([]),
    orders ? prisma.order.count({ where: { status: "PAID", ...orderWhere } }) : none(0),
    orders ? prisma.refundRequest.count({ where: { status: "REQUESTED", order: orderWhere ?? {} } }) : none(0),
    orders ? prisma.order.count({ where: { status: "PENDING_PAYMENT", ...orderWhere } }) : none(0),
    requests ? prisma.quoteRequest.count({ where: { status: "SUBMITTED" } }) : none(0),
    requests ? prisma.sourcingRequest.count({ where: { status: "SUBMITTED" } }) : none(0),
    // Effective state is computed, not stored (lib/auctions.ts), so "awaiting confirmation" is counted here.
    isAdmin ? prisma.auction.findMany({ where: { status: "ACTIVE", endsAt: { lt: new Date() } }, include: { bids: true } }) : none([]),
    isAdmin ? prisma.user.count({ where: { wholesaleStatus: "PENDING" } }) : none(0),
    hasStaffArea(user, "reviews") ? prisma.review.count({ where: { status: "PENDING" } }) : none(0),
    isAdmin ? prisma.stoneOut.count({ where: { backOn: null, dueOn: { lt: startOfToday } } }) : none(0),
  ]);

  // A buyer's request is waiting on you when its latest comment is theirs.
  const lastWord = new Map<string, boolean>();
  for (const c of buyerComments) lastWord.set(c.requestId, c.fromBuyer);

  const all: Attention[] = [
    { key: "unread", count: Number(unread[0]?.n ?? 0), href: "/admin/messages", page: "/admin/messages", urgent: true },
    { key: "buyerReplies", count: [...lastWord.values()].filter(Boolean).length, href: "/admin/external-buyers", page: "/admin/external-buyers", urgent: true },
    { key: "toShip", count: toShip, href: "/admin/orders?status=PAID", page: "/admin/orders", urgent: true },
    { key: "refunds", count: refunds, href: "/admin/orders", page: "/admin/orders", urgent: true },
    { key: "quotes", count: quotes, href: "/admin/quotes?status=SUBMITTED", page: "/admin/quotes", urgent: false },
    { key: "sourcing", count: sourcing, href: "/admin/sourcing?status=SUBMITTED", page: "/admin/sourcing", urgent: false },
    { key: "buyerReactions", count: new Set(reactions.map((r) => r.requestId)).size, href: "/admin/external-buyers", page: "/admin/external-buyers", urgent: false },
    { key: "awaitingPayment", count: awaitingPayment, href: "/admin/orders?status=PENDING_PAYMENT", page: "/admin/orders", urgent: false },
    { key: "auctions", count: auctions.filter((a) => getAuctionDisplayState(a) === "AWAITING_CONFIRMATION").length, href: "/admin/auctions", page: "/admin/auctions", urgent: false },
    { key: "wholesale", count: wholesale, href: "/admin/wholesale-applications?status=PENDING", page: "/admin/wholesale-applications", urgent: false },
    { key: "reviews", count: reviews, href: "/admin/reviews?status=PENDING", page: "/admin/reviews", urgent: false },
    {
      key: "owedLate",
      count: owed ? owed.toMe.filter((r) => r.dueOn && r.dueOn < startOfToday).length : 0,
      href: "/admin/owed",
      page: "/admin/owed",
      urgent: true,
    },
    { key: "stonesLate", count: stonesLate, href: "/admin/stones-out", page: "/admin/stones-out", urgent: true },
  ];
  return all.filter((a) => a.count > 0).sort((a, b) => Number(b.urgent) - Number(a.urgent));
}

/** The sidebar's badges: per page, how many things wait there, and whether any is pressing. */
export function navCounts(items: Attention[]): Record<string, { count: number; urgent: boolean }> {
  const out: Record<string, { count: number; urgent: boolean }> = {};
  for (const a of items) {
    const now = out[a.page] ?? { count: 0, urgent: false };
    out[a.page] = { count: now.count + a.count, urgent: now.urgent || a.urgent };
  }
  return out;
}
