import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { accountRecipients, sendEmail, SUPPORT_EMAIL } from "@/lib/email";
import { memoEmail, type MemoEmailItem } from "@/lib/email-templates";
import { emailTranslator } from "@/lib/email-i18n";
import { createManualSaleOrder } from "@/lib/orders";
import { holdVariantUnit, releaseHeldVariantUnit } from "@/lib/variant-stock";
import type { Market } from "@/lib/market-shared";
import { visitDay } from "@/lib/visits-shared";

// Items a sales promoter takes outside to show a buyer — a "memo", in the
// trade's own word. An admin records what went out (listed catalog items
// and/or unlisted pieces described by hand), who it's shown to and when
// it's due back. A listed item is held while it's out (AVAILABLE ->
// RESERVED), so it can't also sell online; each item then comes back
// (RETURNED: released again) or is sold outside (SOLD: a listed item
// through the normal manual sale, attributed to the promoter so their
// commission is paid; an unlisted one just records its price). The buyer
// and the promoter are emailed the list when it goes out.
//
// A list can be planned for a later day (goesOutOn): its listed items are
// held from when it's saved, so nothing promised for the meeting sells
// online meanwhile, but it isn't out yet: no emails, no overdue reminders,
// and its items can't be sold or returned. The daily job sends it out on its
// day (startScheduledMemos), the admin can send it out early (startMemo), or
// call it off (cancelScheduledMemo), which puts the items back on sale.

export type MemoItemInput =
  | { gemstoneId: string; value?: number | null }
  | { jewelryId: string; jewelryVariantId?: string | null; value?: number | null }
  | { label: string; description?: string | null; value?: number | null };

export interface CreateMemoInput {
  promoterId: string;
  market: Market;
  customerName: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  customerLocale?: string | null;
  note?: string | null;
  dueBack?: Date | null;
  /** The Sri Lanka day it goes out, as UTC midnight; a later day than today schedules it. */
  goesOutOn?: Date | null;
  items: MemoItemInput[];
  createdById?: string;
}

export type MemoResult = { ok: true; memoId: string } | { ok: false; error: MemoError };
export type MemoError = "noItems" | "noCustomer" | "promoterNotFound" | "itemNotFound" | "itemUnavailable" | "badPrice" | "notOut" | "notFound" | "notScheduled";

/** Planned for a later day and not yet out or called off. */
export const isScheduled = (memo: { wentOutAt: Date | null; cancelledAt: Date | null }) => memo.wentOutAt == null && memo.cancelledAt == null;

const currencyOf = (market: string): "USD" | "LKR" => (market === "lk" ? "LKR" : "USD");

/** "OUT-2027-0001": the year's count, plus one. */
async function nextMemoNumber(now: Date): Promise<string> {
  const year = now.getUTCFullYear();
  const prefix = `OUT-${year}-`;
  const count = await prisma.promoterMemo.count({ where: { number: { startsWith: prefix } } });
  return `${prefix}${String(count + 1).padStart(4, "0")}`;
}

function formatDate(date: Date, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "Asia/Colombo" }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export async function createPromoterMemo(input: CreateMemoInput): Promise<MemoResult> {
  if (input.items.length === 0) return { ok: false, error: "noItems" };
  const customerName = input.customerName.trim();
  if (!customerName) return { ok: false, error: "noCustomer" };
  if (input.items.some((i) => i.value != null && !(i.value >= 0))) return { ok: false, error: "badPrice" };

  const promoter = await prisma.salesReferralPromoter.findUnique({ where: { id: input.promoterId }, select: { id: true } });
  if (!promoter) return { ok: false, error: "promoterNotFound" };

  // Listed items are resolved against the catalog here, never trusted from
  // the form: they must exist in this storefront and be for sale now.
  const rows: Prisma.PromoterMemoItemCreateWithoutMemoInput[] = [];
  const gemIds: string[] = [];
  const pieceIds: string[] = [];
  const variantIds: string[] = [];
  for (const item of input.items) {
    if ("gemstoneId" in item) {
      const gem = await prisma.gemstone.findUnique({ where: { id: item.gemstoneId }, select: { id: true, name: true, market: true, stockStatus: true } });
      if (!gem || gem.market !== input.market) return { ok: false, error: "itemNotFound" };
      if (gem.stockStatus !== "AVAILABLE") return { ok: false, error: "itemUnavailable" };
      gemIds.push(gem.id);
      rows.push({ gemstone: { connect: { id: gem.id } }, label: gem.name, value: item.value ?? null });
    } else if ("jewelryId" in item && item.jewelryVariantId) {
      // One option of a piece (a ring size): one unit of it is held.
      const variant = await prisma.jewelryVariant.findUnique({ where: { id: item.jewelryVariantId }, select: { id: true, label: true, quantity: true, jewelry: { select: { id: true, name: true, market: true } } } });
      if (!variant || variant.jewelry.id !== item.jewelryId || variant.jewelry.market !== input.market) return { ok: false, error: "itemNotFound" };
      if (variant.quantity < 1) return { ok: false, error: "itemUnavailable" };
      variantIds.push(variant.id);
      rows.push({ jewelry: { connect: { id: variant.jewelry.id } }, jewelryVariant: { connect: { id: variant.id } }, label: `${variant.jewelry.name} — ${variant.label}`, value: item.value ?? null });
    } else if ("jewelryId" in item) {
      const piece = await prisma.jewelryPiece.findUnique({ where: { id: item.jewelryId }, select: { id: true, name: true, market: true, stockStatus: true } });
      if (!piece || piece.market !== input.market) return { ok: false, error: "itemNotFound" };
      if (piece.stockStatus !== "AVAILABLE") return { ok: false, error: "itemUnavailable" };
      pieceIds.push(piece.id);
      rows.push({ jewelry: { connect: { id: piece.id } }, label: piece.name, value: item.value ?? null });
    } else {
      const label = item.label.trim();
      if (!label) return { ok: false, error: "noItems" };
      rows.push({ label, description: item.description?.trim() || null, value: item.value ?? null });
    }
  }

  const now = new Date();
  const scheduled = input.goesOutOn != null && input.goesOutOn > visitDay(now);
  let memoId: string;
  try {
    memoId = await prisma.$transaction(async (tx) => {
      // The hold: a conditional AVAILABLE -> RESERVED, like every order
      // path, so an item that just sold elsewhere rolls this back.
      if (gemIds.length > 0) {
        const res = await tx.gemstone.updateMany({ where: { id: { in: gemIds }, stockStatus: "AVAILABLE" }, data: { stockStatus: "RESERVED" } });
        if (res.count !== gemIds.length) throw new Error("ITEM_UNAVAILABLE");
      }
      if (pieceIds.length > 0) {
        const res = await tx.jewelryPiece.updateMany({ where: { id: { in: pieceIds }, stockStatus: "AVAILABLE" }, data: { stockStatus: "RESERVED" } });
        if (res.count !== pieceIds.length) throw new Error("ITEM_UNAVAILABLE");
      }
      for (const id of variantIds) await holdVariantUnit(tx, id);
      const memo = await tx.promoterMemo.create({
        data: {
          number: await nextMemoNumber(now),
          promoterId: input.promoterId,
          market: input.market,
          customerName,
          customerEmail: input.customerEmail?.trim().toLowerCase() || null,
          customerPhone: input.customerPhone?.trim() || null,
          customerLocale: input.customerEmail?.trim() ? (input.customerLocale ?? null) : null,
          note: input.note?.trim() || null,
          dueBack: input.dueBack ?? null,
          goesOutOn: scheduled ? input.goesOutOn : null,
          wentOutAt: scheduled ? null : now,
          createdById: input.createdById ?? null,
          items: { create: rows },
        },
      });
      return memo.id;
    });
  } catch (error) {
    if (error instanceof Error && error.message === "ITEM_UNAVAILABLE") return { ok: false, error: "itemUnavailable" };
    throw error;
  }

  // A scheduled list is emailed on the day it goes out.
  if (!scheduled) await emailMemoOut(memoId);
  return { ok: true, memoId };
}

/** Sends a scheduled list out now: the admin's "Mark out now", or the daily
 * job on its day. Conditional, so it goes out (and is emailed) once. */
export async function startMemo(memoId: string, now = new Date()): Promise<{ ok: true } | { ok: false; error: MemoError }> {
  const started = await prisma.promoterMemo.updateMany({ where: { id: memoId, wentOutAt: null, cancelledAt: null }, data: { wentOutAt: now } });
  if (started.count !== 1) return { ok: false, error: "notScheduled" };
  await emailMemoOut(memoId);
  return { ok: true };
}

/** The daily job (api/cron): every scheduled list whose day has come goes out. */
export async function startScheduledMemos(now = new Date()): Promise<{ started: number }> {
  const due = await prisma.promoterMemo.findMany({
    where: { wentOutAt: null, cancelledAt: null, goesOutOn: { lte: visitDay(now) } },
    select: { id: true },
    orderBy: { goesOutOn: "asc" },
    take: 200,
  });
  let started = 0;
  for (const memo of due) if ((await startMemo(memo.id, now)).ok) started++;
  return { started };
}

type HeldItem = { id: string; gemstoneId: string | null; jewelryId: string | null; jewelryVariantId: string | null };

/** Puts listed items back on sale; their rows must already be claimed (no longer OUT). */
async function releaseHeld(tx: Prisma.TransactionClient, items: HeldItem[]): Promise<void> {
  const gemIds = items.map((i) => i.gemstoneId).filter((id): id is string => id != null);
  // A piece held whole goes back on sale; an option gives its unit back.
  const pieceIds = items.filter((i) => i.jewelryVariantId == null).map((i) => i.jewelryId).filter((id): id is string => id != null);
  for (const item of items) if (item.jewelryVariantId) await releaseHeldVariantUnit(tx, item.jewelryVariantId);
  if (gemIds.length > 0) await tx.gemstone.updateMany({ where: { id: { in: gemIds }, stockStatus: "RESERVED" }, data: { stockStatus: "AVAILABLE" } });
  if (pieceIds.length > 0) await tx.jewelryPiece.updateMany({ where: { id: { in: pieceIds }, stockStatus: "RESERVED" }, data: { stockStatus: "AVAILABLE" } });
}

/** Calls off a scheduled list before it goes out: its items back on sale,
 * nobody emailed (nobody was told it was coming). Kept, marked cancelled. */
export async function cancelScheduledMemo(memoId: string, now = new Date()): Promise<{ ok: true } | { ok: false; error: MemoError }> {
  const memo = await prisma.promoterMemo.findUnique({ where: { id: memoId }, include: { items: { where: { status: "OUT" } } } });
  if (!memo) return { ok: false, error: "notFound" };
  let done = true;
  await prisma.$transaction(async (tx) => {
    const claimed = await tx.promoterMemo.updateMany({ where: { id: memoId, wentOutAt: null, cancelledAt: null }, data: { cancelledAt: now } });
    if (claimed.count !== 1) throw new Error("NOT_SCHEDULED");
    await tx.promoterMemoItem.updateMany({ where: { memoId, status: "OUT" }, data: { status: "RETURNED", resolvedAt: now } });
    await releaseHeld(tx, memo.items);
  }).catch((error) => {
    if (error instanceof Error && error.message === "NOT_SCHEDULED") {
      done = false;
      return;
    }
    throw error;
  });
  return done ? { ok: true } : { ok: false, error: "notScheduled" };
}

/** The list to the buyer (if they gave an email) and a copy to the
 * promoter. Best-effort: a mail problem never undoes the record. */
async function emailMemoOut(memoId: string): Promise<void> {
  try {
    const memo = await prisma.promoterMemo.findUniqueOrThrow({
      where: { id: memoId },
      include: { items: true, promoter: { select: { user: { select: { name: true, email: true, secondaryEmail: true, locale: true } } } } },
    });
    const promoterUser = memo.promoter.user;
    const promoterName = promoterUser.name ?? promoterUser.email;
    const items: MemoEmailItem[] = memo.items.map((i) => ({ label: i.label, description: i.description, value: i.value }));
    const base = { ref: memo.number, promoterName, customerName: memo.customerName, items, currency: currencyOf(memo.market) };

    if (memo.customerEmail) {
      const locale = memo.customerLocale ?? "en";
      const content = memoEmail({ ...base, kind: "buyer", dueBack: memo.dueBack ? formatDate(memo.dueBack, locale) : null }, await emailTranslator(locale));
      const result = await sendEmail({ to: memo.customerEmail, ...content, replyTo: SUPPORT_EMAIL });
      if (!result.ok) console.warn(`Items-out email to the buyer not sent for ${memo.number}: ${result.error}`);
    }
    const locale = promoterUser.locale ?? "en";
    const content = memoEmail({ ...base, kind: "promoter", dueBack: memo.dueBack ? formatDate(memo.dueBack, locale) : null }, await emailTranslator(locale));
    const result = await sendEmail({ to: accountRecipients(promoterUser), ...content, replyTo: SUPPORT_EMAIL });
    if (!result.ok) console.warn(`Items-out email to the promoter not sent for ${memo.number}: ${result.error}`);
  } catch (error) {
    console.warn(`Items-out emails failed for memo ${memoId}:`, error);
  }
}

/** Items back from the promoter: a listed one goes back on sale. The
 * promoter gets a note of what was received. */
export async function returnMemoItems(memoId: string, itemIds: string[]): Promise<{ ok: true } | { ok: false; error: MemoError }> {
  const memo = await prisma.promoterMemo.findUnique({ where: { id: memoId }, include: { items: true } });
  if (!memo) return { ok: false, error: "notFound" };
  const items = memo.items.filter((i) => itemIds.includes(i.id));
  // A scheduled list hasn't gone out, so nothing comes back from it: it's called off instead.
  if (items.length === 0 || items.some((i) => i.status !== "OUT") || isScheduled(memo)) return { ok: false, error: "notOut" };

  const now = new Date();
  let released = true;
  await prisma.$transaction(async (tx) => {
    // Conditional on OUT, so a double click can't release an item twice.
    const res = await tx.promoterMemoItem.updateMany({ where: { id: { in: items.map((i) => i.id) }, status: "OUT" }, data: { status: "RETURNED", resolvedAt: now } });
    if (res.count !== items.length) throw new Error("NOT_OUT");
    await releaseHeld(tx, items);
  }).catch((error) => {
    if (error instanceof Error && error.message === "NOT_OUT") {
      released = false; // already handled by another click
      return;
    }
    throw error;
  });
  if (!released) return { ok: true };

  await emailReturned(memoId, items.map((i) => ({ label: i.label, description: i.description, value: i.value })));
  return { ok: true };
}

async function emailReturned(memoId: string, items: MemoEmailItem[]): Promise<void> {
  try {
    const memo = await prisma.promoterMemo.findUniqueOrThrow({ where: { id: memoId }, include: { promoter: { select: { user: { select: { name: true, email: true, secondaryEmail: true, locale: true } } } } } });
    const user = memo.promoter.user;
    const content = memoEmail(
      { kind: "returned", ref: memo.number, promoterName: user.name ?? user.email, customerName: memo.customerName, items, currency: currencyOf(memo.market) },
      await emailTranslator(user.locale ?? "en"),
    );
    const result = await sendEmail({ to: accountRecipients(user), ...content, replyTo: SUPPORT_EMAIL });
    if (!result.ok) console.warn(`Items-returned email not sent for ${memo.number}: ${result.error}`);
  } catch (error) {
    console.warn(`Items-returned email failed for memo ${memoId}:`, error);
  }
}

export interface SellMemoItemInput {
  price: number;
  paymentMethod: "CASH" | "WIRE_TRANSFER";
  paymentReference?: string;
  receiptUrl?: string;
  recordedById?: string;
}

/** Sold outside. A listed item is recorded as a manual sale to the memo's
 * buyer, attributed to the promoter (their commission is paid on it, at
 * their rate); the buyer gets the usual receipt if they gave an email. An
 * unlisted item just records the price. */
export async function sellMemoItem(itemId: string, input: SellMemoItemInput): Promise<{ ok: true; orderId?: string } | { ok: false; error: MemoError | string }> {
  if (!(input.price >= 0)) return { ok: false, error: "badPrice" };
  const item = await prisma.promoterMemoItem.findUnique({ where: { id: itemId }, include: { memo: true } });
  if (!item) return { ok: false, error: "notFound" };
  if (item.status !== "OUT" || isScheduled(item.memo)) return { ok: false, error: "notOut" };

  let orderId: string | undefined;
  if (item.gemstoneId || item.jewelryId) {
    const memo = item.memo;
    const result = await createManualSaleOrder({
      walkIn: { name: memo.customerName, phone: memo.customerPhone ?? undefined, email: memo.customerEmail ?? undefined, locale: memo.customerLocale ?? undefined },
      market: memo.market as Market,
      items: [{ gemstoneId: item.gemstoneId ?? undefined, jewelryId: item.jewelryId ?? undefined, jewelryVariantId: item.jewelryVariantId ?? undefined, unitPrice: input.price }],
      paymentMethod: input.paymentMethod,
      paymentReference: input.paymentReference,
      receiptUrl: input.receiptUrl,
      recordedById: input.recordedById,
      referredByPromoterId: memo.promoterId,
      heldItems: {
        gemstoneIds: item.gemstoneId ? [item.gemstoneId] : [],
        jewelryIds: item.jewelryId && !item.jewelryVariantId ? [item.jewelryId] : [],
        variantIds: item.jewelryVariantId ? [item.jewelryVariantId] : [],
      },
    });
    if (!result.ok) return result;
    orderId = result.orderId;
  }

  await prisma.promoterMemoItem.update({ where: { id: item.id }, data: { status: "SOLD", resolvedAt: new Date(), salePrice: input.price, orderId: orderId ?? null } });
  return { ok: true, orderId };
}

const HOUR = 60 * 60 * 1000;
/** How often a promoter is reminded while a list stays overdue. */
export const MEMO_REMINDER_EVERY_DAYS = 3;

/** The daily job (api/cron): emails each promoter holding items past their
 * due date, listing what's still out, then again every few days until it's
 * all back or sold. One email per list; a list is claimed before sending
 * (lastReminderAt), so overlapping runs can't send it twice, and released
 * again if the email fails, so the next run retries it. */
export async function sendOverdueMemoReminders(now = new Date()): Promise<{ sent: number; failed: number }> {
  // dueBack is noon UTC of the due day (actions/promoter-memos.ts): 12
  // hours on, that day is over everywhere we sell.
  const dueBefore = new Date(now.getTime() - 12 * HOUR);
  const remindedBefore = new Date(now.getTime() - MEMO_REMINDER_EVERY_DAYS * 24 * HOUR + HOUR); // an hour's slack for the cron's own drift
  // Only lists that have gone out: a scheduled one isn't with the promoter yet.
  const due = { dueBack: { lt: dueBefore }, wentOutAt: { not: null }, items: { some: { status: "OUT" as const } }, OR: [{ lastReminderAt: null }, { lastReminderAt: { lt: remindedBefore } }] };

  const memos = await prisma.promoterMemo.findMany({
    where: due,
    include: { items: { where: { status: "OUT" } }, promoter: { select: { user: { select: { name: true, email: true, secondaryEmail: true, locale: true } } } } },
    orderBy: { dueBack: "asc" },
    take: 200,
  });

  let sent = 0;
  let failed = 0;
  for (const memo of memos) {
    const claimed = await prisma.promoterMemo.updateMany({ where: { id: memo.id, ...due }, data: { lastReminderAt: now } });
    if (claimed.count !== 1) continue;
    const user = memo.promoter.user;
    const locale = user.locale ?? "en";
    const content = memoEmail(
      {
        kind: "overdue",
        ref: memo.number,
        promoterName: user.name ?? user.email,
        customerName: memo.customerName,
        items: memo.items.map((i) => ({ label: i.label, description: i.description, value: i.value })),
        currency: currencyOf(memo.market),
        dueBack: formatDate(memo.dueBack!, locale),
      },
      await emailTranslator(locale),
    );
    const result = await sendEmail({ to: accountRecipients(user), ...content, replyTo: SUPPORT_EMAIL }).catch((error: unknown) => ({ ok: false as const, error: String(error) }));
    if (result.ok) {
      sent++;
    } else {
      failed++;
      console.warn(`Overdue reminder not sent for ${memo.number}: ${result.error}`);
      await prisma.promoterMemo.update({ where: { id: memo.id }, data: { lastReminderAt: memo.lastReminderAt } });
    }
  }
  return { sent, failed };
}
