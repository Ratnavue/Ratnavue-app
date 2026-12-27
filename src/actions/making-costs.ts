"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { moveToBin } from "@/lib/recycle-bin";
import { keepTypedCosts, piecesSharing, syncJewelryCosts } from "@/lib/making-costs";
import { blankToNull, day, invalid, money, optionalEmail, optionalId, optionalPhone, optionalText, uploadedFile, WHATSAPP_INVALID, firstPayment } from "@/lib/validation/trade";
import { expensePaymentData } from "@/lib/trade";
import { ledgerMoney } from "@/lib/trade-shared";
import { splitProblem } from "@/lib/making-costs-shared";
import type { ActionResult } from "./auth";

// Makers and designers, and the making expenses shared between jewelry
// pieces (see ExpenseJewelryLink in prisma/schema.prisma). ADMIN only.

const MAX_PIECES = 200;
const pieceIds = z.array(z.string().min(1)).max(MAX_PIECES, `Link at most ${MAX_PIECES} pieces at once.`).default([]).transform((ids) => [...new Set(ids)]);

// A piece's set part of the total, by piece id. Left out or blank: it shares
// what the set parts leave equally.
const setAmounts = z
  .record(z.string(), z.preprocess(blankToNull, money("piece's amount").nullable()))
  .default({})
  .refine((r) => Object.keys(r).length <= MAX_PIECES, "Too many pieces.");

const artisanSchema = z.object({
  name: z.string().trim().min(1, "Enter their name.").max(200),
  role: optionalText(80),
  phone: optionalPhone(),
  whatsapp: optionalPhone(WHATSAPP_INVALID),
  email: optionalEmail,
  address: optionalText(500),
  note: optionalText(2000),
});

const makingExpenseSchema = z.object({
  category: z.string().trim().min(1, "Pick what the expense was for.").max(80),
  amount: money("amount").refine((v) => v > 0, "Enter the amount."),
  currency: z.enum(["LKR", "USD"]),
  spentAt: day,
  note: optionalText(500),
  artisanId: optionalId,
  jewelryIds: pieceIds,
  amounts: setAmounts,
  file: uploadedFile,
  payment: firstPayment,
});

function refresh() {
  revalidatePath("/admin/makers", "layout");
  revalidatePath("/admin/making-costs");
  revalidatePath("/admin/expenses");
  revalidatePath("/admin/ledger", "layout");
  revalidatePath("/admin/owed");
  revalidatePath("/admin/jewelry", "layout");
  revalidatePath("/admin");
}

async function missingPieces(ids: readonly string[]): Promise<boolean> {
  if (ids.length === 0) return false;
  return (await prisma.jewelryPiece.count({ where: { id: { in: [...ids] } } })) !== ids.length;
}

// ---------- Makers ----------

/** Adds a maker, or (with `id`) changes one. */
export async function saveArtisanAction(id: string | null, input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = artisanSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (id) {
    const { count } = await prisma.artisan.updateMany({ where: { id }, data: parsed.data });
    if (count === 0) return { ok: false, error: "That maker was deleted." };
  }
  const artisanId = id ?? (await prisma.artisan.create({ data: parsed.data })).id;
  await logActivity(user, `${id ? "Edited" : "Added"} maker ${parsed.data.name}`, `/admin/makers/${artisanId}`);
  refresh();
  return { ok: true, redirectTo: id ? undefined : `/admin/makers/${artisanId}` };
}

export async function deleteArtisanAction(id: string): Promise<ActionResult> {
  const user = await requireAdmin();
  const artisan = await prisma.artisan.findUnique({ where: { id }, select: { name: true, _count: { select: { expenses: true } } } });
  if (!artisan) return { ok: false, error: "That maker was already deleted." };
  if (artisan._count.expenses > 0) return { ok: false, error: "This maker has expenses recorded, so they can't be deleted." };
  await moveToBin(user, "artisan", id, artisan.name);
  await logActivity(user, `Deleted maker ${artisan.name}`, "/admin/recycle-bin");
  refresh();
  return { ok: true, redirectTo: "/admin/makers" };
}

// ---------- Making expenses ----------

/** A making expense: paid to a maker (optional), shared between the pieces
 * it's linked to (none yet is fine: link them later) — equally, unless a
 * piece's amount is set. */
export async function createMakingExpenseAction(input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = makingExpenseSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { file, jewelryIds, amounts, payment, ...data } = parsed.data;
  const paid = expensePaymentData(payment, data.amount, data.spentAt);
  if (!paid) return { ok: false, error: "The amount paid now is more than the price." };
  const split = jewelryIds.map((id) => amounts[id] ?? null);
  const problem = splitProblem(data.amount, split, data.currency);
  if (problem) return { ok: false, error: problem };
  if (data.artisanId && !(await prisma.artisan.findUnique({ where: { id: data.artisanId }, select: { id: true } }))) return { ok: false, error: "That maker no longer exists." };
  if (await missingPieces(jewelryIds)) return { ok: false, error: "One of the pieces chosen has been deleted." };

  await keepTypedCosts(jewelryIds);
  await prisma.tradeExpense.create({
    data: { ...data, ...paid, isMaking: true, fileKey: file?.key ?? null, fileName: file?.name || null, jewelryLinks: { create: jewelryIds.map((jewelryId, i) => ({ jewelryId, amount: split[i] })) } },
  });
  await syncJewelryCosts(jewelryIds);
  const shared = jewelryIds.length === 0 ? "not linked to a piece yet" : jewelryIds.length === 1 ? "for 1 piece" : `shared by ${jewelryIds.length} pieces`;
  await logActivity(user, `Added a making expense: ${data.category}, ${ledgerMoney(data.amount, data.currency)}, ${shared}`, data.artisanId ? `/admin/makers/${data.artisanId}` : "/admin/making-costs");
  refresh();
  return { ok: true };
}

/** Shares an expense with more pieces. Each piece's part gets smaller. */
export async function linkPiecesAction(expenseId: string, input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = pieceIds.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const expense = await prisma.tradeExpense.findUnique({ where: { id: expenseId }, select: { category: true, saleId: true, lotId: true, taxPeriod: true, jewelryLinks: { select: { jewelryId: true } } } });
  if (!expense) return { ok: false, error: "That expense was deleted." };
  if (expense.saleId || expense.lotId || expense.taxPeriod) return { ok: false, error: "Only general or making expenses can be shared with pieces, not one on a sale, a lot or a tax payment." };
  const have = new Set(expense.jewelryLinks.map((l) => l.jewelryId));
  const adding = parsed.data.filter((id) => !have.has(id));
  if (adding.length === 0) return { ok: false, error: "Choose a piece it isn't linked to yet." };
  if (have.size + adding.length > MAX_PIECES) return { ok: false, error: `An expense can be shared by at most ${MAX_PIECES} pieces.` };
  if (await missingPieces(adding)) return { ok: false, error: "One of the pieces chosen has been deleted." };

  await keepTypedCosts(adding);
  await prisma.expenseJewelryLink.createMany({ data: adding.map((jewelryId) => ({ expenseId, jewelryId })), skipDuplicates: true });
  await syncJewelryCosts([...have, ...adding]);
  await logActivity(user, `Linked ${adding.length} ${adding.length === 1 ? "piece" : "pieces"} to the ${expense.category} expense`, "/admin/making-costs");
  refresh();
  return { ok: true };
}

/** Sets how an expense is split: each piece's amount, or blank to share the
 * rest equally. Pieces not in `input` keep sharing the rest. */
export async function setSplitAction(expenseId: string, input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = setAmounts.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const expense = await prisma.tradeExpense.findUnique({ where: { id: expenseId }, select: { category: true, amount: true, currency: true, jewelryLinks: { select: { id: true, jewelryId: true } } } });
  if (!expense) return { ok: false, error: "That expense was deleted." };
  const split = expense.jewelryLinks.map((l) => parsed.data[l.jewelryId] ?? null);
  const problem = splitProblem(expense.amount, split, expense.currency);
  if (problem) return { ok: false, error: problem };

  await prisma.$transaction(expense.jewelryLinks.map((l, i) => prisma.expenseJewelryLink.update({ where: { id: l.id }, data: { amount: split[i] } })));
  await syncJewelryCosts(expense.jewelryLinks.map((l) => l.jewelryId));
  await logActivity(user, `Changed how the ${expense.category} expense of ${ledgerMoney(expense.amount, expense.currency)} is split`, "/admin/making-costs");
  refresh();
  return { ok: true };
}

/** The piece no longer shares the expense; the others' parts grow. */
export async function unlinkPieceAction(expenseId: string, jewelryId: string): Promise<ActionResult> {
  const user = await requireAdmin();
  const { count } = await prisma.expenseJewelryLink.deleteMany({ where: { expenseId, jewelryId } });
  if (count === 0) return { ok: false, error: "That piece was already taken off this expense." };
  await syncJewelryCosts([jewelryId, ...(await piecesSharing([expenseId]))]);
  await logActivity(user, "Took a piece off a making expense", `/admin/jewelry/${jewelryId}`);
  refresh();
  return { ok: true };
}

/** Changes who an expense was paid to. */
export async function setExpenseArtisanAction(expenseId: string, artisanId: string | null): Promise<ActionResult> {
  await requireAdmin();
  if (artisanId && !(await prisma.artisan.findUnique({ where: { id: artisanId }, select: { id: true } }))) return { ok: false, error: "That maker no longer exists." };
  const { count } = await prisma.tradeExpense.updateMany({ where: { id: expenseId }, data: { artisanId } });
  if (count === 0) return { ok: false, error: "That expense was deleted." };
  refresh();
  return { ok: true };
}

/** Jewelry pieces matching a name or item number, for linking. */
export async function searchJewelryForExpense(query: string): Promise<{ id: string; label: string }[]> {
  await requireAdmin();
  const q = String(query ?? "").trim().slice(0, 100);
  if (q.length < 1) return [];
  const pieces = await prisma.jewelryPiece.findMany({
    where: { OR: [{ name: { contains: q, mode: "insensitive" } }, { itemNumber: { contains: q, mode: "insensitive" } }] },
    orderBy: { createdAt: "desc" },
    take: 15,
    select: { id: true, name: true, itemNumber: true },
  });
  return pieces.map((p) => ({ id: p.id, label: `${p.itemNumber} · ${p.name}` }));
}
