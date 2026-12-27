"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { checkDocumentUpload, deleteDocumentFile } from "@/lib/business-documents";
import { creditNoteCode, dealCurrency, dealMoney } from "@/lib/payments-shared";
import { moveToBin } from "@/lib/recycle-bin";
import { TradeError, addPayment, addReturn, oweExpense, setPayInParts, undoReturn, type DealRef } from "@/lib/trade-payments";
import { lotCode, saleCode } from "@/lib/trade-shared";
import { day, invalid, money, optionalDay, optionalText, paymentMethod, uploadedFile } from "@/lib/validation/trade";
import type { ActionResult } from "./auth";

// Payments, balances and returns on private sales and lots. ADMIN only.

export type DealKind = "sale" | "lot" | "expense";
const refOf = (kind: DealKind, id: string): DealRef => (kind === "lot" ? { lotId: id } : kind === "expense" ? { expenseId: id } : { saleId: id });
const pageOf = (kind: DealKind, id: string) => (kind === "lot" ? `/admin/lots/${id}` : kind === "expense" ? "/admin/owed" : `/admin/ledger/${id}`);

function refresh() {
  for (const path of ["/admin/ledger", "/admin/lots", "/admin/customers", "/admin/suppliers", "/admin/makers", "/admin/jewelry"]) revalidatePath(path, "layout");
  for (const path of ["/admin", "/admin/owed", "/admin/quick", "/admin/taxes", "/admin/making-costs", "/admin/expenses"]) revalidatePath(path);
}

async function attempt<T>(work: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (error instanceof TradeError) return { ok: false, error: error.message };
    throw error;
  }
}

const uploadProblem = (key: string) => checkDocumentUpload(key).then(() => null, (e: Error) => e.message);

const paymentSchema = z.object({
  amount: money("amount").refine((v) => v > 0, "Enter the amount."),
  paidOn: day,
  method: paymentMethod,
  reference: optionalText(200),
  note: optionalText(500),
  file: uploadedFile,
});

export async function addPaymentAction(kind: DealKind, id: string, input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (parsed.data.file) {
    const problem = await uploadProblem(parsed.data.file.key);
    if (problem) return { ok: false, error: problem };
  }
  const saved = await attempt(() => addPayment(refOf(kind, id), parsed.data));
  if (!saved.ok) return saved;
  const { text, givenBack } = saved.value;
  await logActivity(user, givenBack ? `Gave back ${text}` : kind === "lot" ? `Paid ${text} for a lot` : kind === "expense" ? `Paid ${text} towards an expense` : `Received ${text} for a sale`, pageOf(kind, id));
  refresh();
  return { ok: true };
}

export async function deletePaymentAction(id: string): Promise<ActionResult> {
  const user = await requireAdmin();
  const deal = { select: { number: true, currency: true, foreignCurrency: true } } as const;
  const payment = await prisma.tradePayment.findUnique({ where: { id }, select: { amount: true, sale: deal, lot: deal, expense: { select: { category: true, currency: true } } } });
  const owner = payment?.sale ?? payment?.lot;
  if (!payment || (!owner && !payment.expense)) return { ok: false, error: "That payment was already deleted." };
  const label = owner
    ? `${dealMoney(payment.amount, dealCurrency(owner))} on ${payment.sale ? saleCode(owner.number) : lotCode(owner.number)}`
    : `${dealMoney(payment.amount, payment.expense!.currency)} towards the ${payment.expense!.category} expense`;
  await moveToBin(user, "payment", id, label);
  await logActivity(user, `Deleted a payment: ${label}`, "/admin/recycle-bin");
  refresh();
  return { ok: true };
}

export async function setPayInPartsAction(kind: DealKind, id: string, input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = z.object({ payInParts: z.boolean(), dueOn: optionalDay }).safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const saved = await attempt(() => setPayInParts(refOf(kind, id), parsed.data));
  if (!saved.ok) return saved;
  await logActivity(user, parsed.data.payInParts ? `Set a ${kind} as not fully paid` : `Set a ${kind} as paid in full`, pageOf(kind, id));
  refresh();
  return { ok: true };
}

/** Says an expense saved as paid in full wasn't: what was paid so far, and when the rest is due. */
export async function oweExpenseAction(id: string, input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = z.object({ paidSoFar: money("amount paid so far").default(0), paidOn: day, method: paymentMethod, dueOn: optionalDay }).safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const saved = await attempt(() => oweExpense(id, parsed.data));
  if (!saved.ok) return saved;
  await logActivity(user, `Set an expense as not fully paid: ${dealMoney(saved.value.owed, saved.value.currency)} still owed`, "/admin/owed");
  refresh();
  return { ok: true };
}

// ---------- Returns ----------

const returnSchema = z.object({
  returnedOn: day,
  amount: money("amount"),
  cost: money("cost").default(0),
  reason: optionalText(500),
  stones: z.array(z.object({ itemId: z.string(), quantity: z.coerce.number({ error: "Check the quantities." }).positive("Check the quantities.") })).max(50),
  refund: money("money given back").default(0),
  method: paymentMethod,
});

export async function addReturnAction(saleId: string, input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = returnSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const saved = await attempt(() => addReturn(saleId, parsed.data));
  if (!saved.ok) return saved;
  await logActivity(user, `Recorded a return, ${creditNoteCode(saved.value)}`, `/admin/ledger/${saleId}`);
  refresh();
  return { ok: true };
}

export async function undoReturnAction(returnId: string): Promise<ActionResult> {
  const user = await requireAdmin();
  const saved = await attempt(() => undoReturn(returnId));
  if (!saved.ok) return saved;
  await logActivity(user, `Removed return ${creditNoteCode(saved.value.number)}`, `/admin/ledger/${saved.value.saleId}`);
  refresh();
  return { ok: true };
}

// ---------- Receipts and slips ----------

/** Puts a photo or scan on an expense or payment, replacing any it had. */
export async function attachFileAction(kind: "expense" | "payment", id: string, input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = uploadedFile.safeParse(input);
  if (!parsed.success || !parsed.data) return { ok: false, error: "Choose a file." };
  const problem = await uploadProblem(parsed.data.key);
  if (problem) return { ok: false, error: problem };
  const select = { fileKey: true } as const;
  const before = kind === "expense" ? await prisma.tradeExpense.findUnique({ where: { id }, select }) : await prisma.tradePayment.findUnique({ where: { id }, select });
  if (!before) return { ok: false, error: "That was deleted." };
  const data = { fileKey: parsed.data.key, fileName: parsed.data.name || null };
  if (kind === "expense") await prisma.tradeExpense.update({ where: { id }, data });
  else await prisma.tradePayment.update({ where: { id }, data });
  if (before.fileKey && before.fileKey !== data.fileKey) await deleteDocumentFile(before.fileKey).catch((error) => console.error(`Could not delete file ${before.fileKey}:`, error));
  await logActivity(user, `Attached a file to ${kind === "expense" ? "an expense" : "a payment"}`);
  refresh();
  return { ok: true };
}
