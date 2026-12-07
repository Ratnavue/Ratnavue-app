"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/rbac";
import { createTradeSale, goodsFields, lotInUse, manualCustomerData, setListingLot } from "@/lib/trade";
import { findMatchingAccount } from "@/lib/manual-customers";
import type { ActionResult } from "./auth";

// The private ledger (/admin/ledger, /admin/lots, manual customers). ADMIN
// only throughout — it's the business's own books.

const MAX_MONEY = 1_000_000_000;
const money = (what: string) => z.coerce.number({ error: `Check the ${what}.` }).min(0, `Check the ${what}.`).max(MAX_MONEY, `Check the ${what}.`);
// A blank optional number means "not given", where z.coerce would read it as 0.
const blankToNull = (v: unknown) => (v === "" || v === undefined ? null : v);
const pieces = z.preprocess(blankToNull, z.coerce.number().int("Pieces must be a whole number.").min(1, "Pieces must be at least 1.").max(1_000_000).nullable());
const estimate = z.preprocess(blankToNull, money("estimated value").nullable());
const optionalText = (max: number) => z.string().trim().max(max, "That text is too long.").nullish().transform((v) => v || null);
const optionalId = z.string().nullish().transform((v) => v || null);
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.")
  .transform((v) => new Date(`${v}T00:00:00Z`))
  .refine((d) => !Number.isNaN(d.getTime()), "Pick a date.");
const currency = z.enum(["LKR", "USD"]);
const category = z.string().trim().min(1, "Pick what the expense was for.").max(80);

const customerSchema = z.object({
  name: z.string().trim().min(1, "Enter the customer's name.").max(200),
  email: z.union([z.literal(""), z.string().trim().email("Check the email address.").max(200)]).nullish().transform((v) => v || null),
  phone: optionalText(50),
  note: optionalText(2000),
});

const saleFields = {
  kind: z.enum(["DIRECT", "COMMISSION"]),
  soldAt: day,
  description: z.string().trim().min(1, "Describe what was sold.").max(300),
  note: optionalText(5000),
  customerId: optionalId,
  amount: money("amount"),
  costAmount: money("cost").default(0),
  lotId: optionalId,
  quantity: pieces,
};

const newSaleSchema = z.object({
  ...saleFields,
  currency,
  newCustomer: customerSchema.nullish().transform((v) => v ?? null),
  stones: z.array(z.object({ name: z.string().trim().min(1, "Describe the stones received.").max(200), quantity: pieces, amount: money("stones' value"), estimatedValue: estimate, note: optionalText(5000) })).max(20),
  expenses: z.array(z.object({ category, amount: money("expense amounts"), note: optionalText(500) })).max(50),
});

const lotSchema = z.object({
  name: z.string().trim().min(1, "Give the lot a name.").max(200),
  note: optionalText(5000),
  amount: money("amount"),
  estimatedValue: estimate,
  quantity: pieces,
  acquiredAt: day,
});

const expenseSchema = z.object({ category, amount: money("amount").refine((v) => v > 0, "Enter the amount."), currency, spentAt: day, note: optionalText(500), saleId: optionalId, lotId: optionalId });

type Failure = { ok: false; error: string };
const invalid = (error: z.ZodError): Failure => ({ ok: false, error: error.issues[0]?.message ?? "Check the form." });

function refresh() {
  revalidatePath("/admin/ledger", "layout");
  revalidatePath("/admin/lots", "layout");
  revalidatePath("/admin/customers", "layout");
  revalidatePath("/admin/expense-types");
}

async function checkReferences(input: { customerId: string | null; lotId: string | null }): Promise<Failure | null> {
  if (input.customerId && !(await prisma.manualCustomer.findUnique({ where: { id: input.customerId }, select: { id: true } }))) return { ok: false, error: "That customer no longer exists." };
  if (input.lotId && !(await prisma.stockLot.findUnique({ where: { id: input.lotId }, select: { id: true } }))) return { ok: false, error: "That lot no longer exists." };
  return null;
}

// ---------- Sales ----------

export async function createTradeSaleAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = newSaleSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const missing = await checkReferences(parsed.data);
  if (missing) return missing;
  if (parsed.data.amount === 0 && parsed.data.stones.length === 0) return { ok: false, error: "Enter the money or the stones you received." };
  const id = await createTradeSale(parsed.data);
  refresh();
  return { ok: true, redirectTo: `/admin/ledger/${id}` };
}

export async function updateTradeSaleAction(id: string, input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = z.object(saleFields).safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const sale = await prisma.tradeSale.findUnique({ where: { id }, select: { receivedLots: { select: { id: true } } } });
  if (!sale) return { ok: false, error: "Sale not found." };
  const missing = await checkReferences(parsed.data);
  if (missing) return missing;
  if (sale.receivedLots.some((l) => l.id === parsed.data.lotId)) return { ok: false, error: "Those stones were received on this sale, so they can't also be what was sold." };
  await prisma.tradeSale.update({ where: { id }, data: { ...parsed.data, ...goodsFields(parsed.data) } });
  refresh();
  return { ok: true };
}

/** Deletes a sale with its expenses and the stones received on it — unless
 * those stones have since been listed, sold or spent on. */
export async function deleteTradeSaleAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  const sale = await prisma.tradeSale.findUnique({ where: { id }, select: { receivedLots: { select: { id: true, name: true } } } });
  if (!sale) return { ok: false, error: "Sale not found." };
  for (const lot of sale.receivedLots) {
    if (await lotInUse(lot.id)) return { ok: false, error: `"${lot.name}", received on this sale, already has listings, sales or expenses. Remove those first.` };
  }
  await prisma.$transaction([
    prisma.stockLot.deleteMany({ where: { receivedFromSaleId: id } }),
    prisma.tradeSale.delete({ where: { id } }),
  ]);
  refresh();
  return { ok: true, redirectTo: "/admin/ledger" };
}

// ---------- Lots ----------

/** A lot that was bought, or (with saleId) stones received on a sale. */
export async function createLotAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = lotSchema.extend({ currency, saleId: optionalId }).safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { saleId, ...data } = parsed.data;
  if (saleId) {
    const sale = await prisma.tradeSale.findUnique({ where: { id: saleId }, select: { currency: true } });
    if (!sale) return { ok: false, error: "Sale not found." };
    data.currency = sale.currency === "USD" ? "USD" : "LKR";
  }
  const lot = await prisma.stockLot.create({ data: { ...data, receivedFromSaleId: saleId } });
  refresh();
  return { ok: true, redirectTo: saleId ? undefined : `/admin/lots/${lot.id}` };
}

export async function updateLotAction(id: string, input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = lotSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  await prisma.stockLot.update({ where: { id }, data: parsed.data });
  refresh();
  return { ok: true };
}

export async function deleteLotAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  if (await lotInUse(id)) return { ok: false, error: "This lot has listings, sales or expenses. Remove those first." };
  await prisma.stockLot.delete({ where: { id } });
  refresh();
  return { ok: true, redirectTo: "/admin/lots" };
}

export async function searchListingsForLot(query: string): Promise<{ id: string; type: "gemstone" | "jewelry"; label: string }[]> {
  await requireAdmin();
  const q = query.trim();
  if (q.length < 2) return [];
  const where = { lotItem: null, OR: [{ name: { contains: q, mode: "insensitive" as const } }, { itemNumber: { contains: q, mode: "insensitive" as const } }] };
  const args = { where, take: 8, orderBy: { createdAt: "desc" as const }, select: { id: true, name: true, itemNumber: true } };
  const [gems, jewelry] = await Promise.all([prisma.gemstone.findMany(args), prisma.jewelryPiece.findMany(args)]);
  return [
    ...gems.map((g) => ({ id: g.id, type: "gemstone" as const, label: `${g.itemNumber} · ${g.name}` })),
    ...jewelry.map((j) => ({ id: j.id, type: "jewelry" as const, label: `${j.itemNumber} · ${j.name}` })),
  ];
}

/** Maps a listing to a lot ("" takes it out of its lot). */
export async function setListingLotAction(type: "gemstone" | "jewelry", listingId: string, lotId: string): Promise<ActionResult> {
  await requireAdmin();
  await setListingLot(type === "gemstone" ? { gemstoneId: listingId } : { jewelryId: listingId }, lotId);
  refresh();
  return { ok: true };
}

// ---------- Expenses ----------

/** On a sale, on a lot, or (neither) a general one such as marketing. */
export async function createExpenseAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = expenseSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const data = parsed.data;
  if (data.saleId && data.lotId) return { ok: false, error: "An expense belongs to a sale or a lot, not both." };
  if (data.saleId || data.lotId) {
    const owner = data.saleId
      ? await prisma.tradeSale.findUnique({ where: { id: data.saleId }, select: { currency: true } })
      : await prisma.stockLot.findUnique({ where: { id: data.lotId! }, select: { currency: true } });
    if (!owner) return { ok: false, error: "That sale or lot no longer exists." };
    data.currency = owner.currency === "USD" ? "USD" : "LKR";
  }
  await prisma.tradeExpense.create({ data });
  refresh();
  return { ok: true };
}

export async function deleteExpenseAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  await prisma.tradeExpense.deleteMany({ where: { id } });
  refresh();
  return { ok: true };
}

const typeName = z.string().trim().min(1, "Enter a name.").max(80);

async function nameTaken(name: string, exceptId?: string): Promise<boolean> {
  return !!(await prisma.expenseType.findFirst({ where: { name: { equals: name, mode: "insensitive" }, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { id: true } }));
}

export async function createExpenseTypeAction(name: string): Promise<ActionResult> {
  await requireAdmin();
  const parsed = typeName.safeParse(name);
  if (!parsed.success) return invalid(parsed.error);
  if (await nameTaken(parsed.data)) return { ok: false, error: "That expense type already exists." };
  const last = await prisma.expenseType.aggregate({ _max: { sortOrder: true } });
  await prisma.expenseType.create({ data: { name: parsed.data, sortOrder: (last._max.sortOrder ?? -1) + 1 } });
  refresh();
  return { ok: true };
}

export async function renameExpenseTypeAction(id: string, name: string): Promise<ActionResult> {
  await requireAdmin();
  const parsed = typeName.safeParse(name);
  if (!parsed.success) return invalid(parsed.error);
  if (await nameTaken(parsed.data, id)) return { ok: false, error: "That expense type already exists." };
  await prisma.expenseType.update({ where: { id }, data: { name: parsed.data } });
  refresh();
  return { ok: true };
}

/** Only takes it off the list: expenses already recorded keep their name. */
export async function deleteExpenseTypeAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  await prisma.expenseType.deleteMany({ where: { id } });
  refresh();
  return { ok: true };
}

// ---------- Manual customers ----------

export async function createManualCustomerAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const customer = await prisma.manualCustomer.create({ data: await manualCustomerData(parsed.data) });
  refresh();
  return { ok: true, redirectTo: `/admin/customers/manual/${customer.id}` };
}

export async function updateManualCustomerAction(id: string, input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const existing = await prisma.manualCustomer.findUnique({ where: { id }, select: { userId: true, name: true, email: true } });
  if (!existing) return { ok: false, error: "Customer not found." };
  // Only new details can produce a new match: re-saving a note must not
  // redo a link an admin deliberately removed.
  const changed = existing.name !== parsed.data.name || existing.email !== parsed.data.email;
  const userId = !existing.userId && changed ? await findMatchingAccount(parsed.data) : null;
  await prisma.manualCustomer.update({ where: { id }, data: { ...parsed.data, ...(userId ? { userId, linkedAt: new Date() } : {}) } });
  refresh();
  return { ok: true };
}

export async function deleteManualCustomerAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  const customer = await prisma.manualCustomer.findUnique({ where: { id }, select: { _count: { select: { sales: true } } } });
  if (!customer) return { ok: false, error: "Customer not found." };
  if (customer._count.sales > 0) return { ok: false, error: "This customer has sales recorded, so they can't be deleted." };
  await prisma.manualCustomer.delete({ where: { id } });
  refresh();
  return { ok: true, redirectTo: "/admin/customers/manual" };
}

export async function searchAccountsToMerge(query: string): Promise<{ id: string; name: string | null; email: string }[]> {
  await requireAdmin();
  const q = query.trim();
  if (q.length < 2) return [];
  const contains = { contains: q, mode: "insensitive" as const };
  return prisma.user.findMany({ where: { role: "CUSTOMER", OR: [{ name: contains }, { email: contains }] }, take: 10, orderBy: { createdAt: "desc" }, select: { id: true, name: true, email: true } });
}

/** Merges a manual customer with a registered account, or (null) undoes it. */
export async function linkManualCustomerAction(id: string, userId: string | null): Promise<ActionResult> {
  await requireAdmin();
  if (userId) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (user?.role !== "CUSTOMER") return { ok: false, error: "That account couldn't be found." };
  }
  await prisma.manualCustomer.update({ where: { id }, data: { userId, linkedAt: userId ? new Date() : null } });
  refresh();
  return { ok: true };
}
