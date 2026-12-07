"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/rbac";
import { createTradeSale, goodsFields, lotInUse, manualCustomerData } from "@/lib/trade";
import { StockError, replaceStockUses, sourcesProblem, syncListingCosts, type ListingRef } from "@/lib/stock";
import { formatQuantity, parseSources, type StockSource } from "@/lib/stock-shared";
import { FOREIGN_CURRENCIES, costLinesTotal, resolveMoney } from "@/lib/trade-shared";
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
const paidCurrency = z.enum(["LKR", ...FOREIGN_CURRENCIES]);
const exchangeRate = z.preprocess(blankToNull, z.coerce.number({ error: "Check the exchange rate." }).positive("Check the exchange rate.").max(100_000, "Check the exchange rate.").nullable());
const RATE_NEEDED = { message: "Enter that day's exchange rate.", path: ["exchangeRate"] };
const hasRate = (v: { currency: string; exchangeRate: number | null }) => v.currency === "LKR" || v.exchangeRate !== null;
const category = z.string().trim().min(1, "Pick what the expense was for.").max(80);

const unit = z.enum(["PCS", "CT"]).default("PCS");
const wholePieces = (v: { unit: "PCS" | "CT"; quantity: number | null }) => v.unit === "CT" || v.quantity === null || Number.isInteger(v.quantity);
const WHOLE_PIECES = { message: "Pieces must be a whole number.", path: ["quantity"] };
const stockQuantity = z.coerce.number({ error: "Enter a quantity." }).positive("Enter a quantity.").max(1_000_000);
const sources = z.unknown().transform((raw, ctx): StockSource[] => {
  const parsed = parseSources(raw);
  if (parsed.ok) return parsed.sources ?? [];
  ctx.addIssue({ code: "custom", message: parsed.error });
  return z.NEVER;
});

const stockItemSchema = z
  .object({ name: z.string().trim().min(1, "Name the stones.").max(200), unit, quantity: stockQuantity, cost: z.preprocess(blankToNull, money("item's cost").nullable()), estimatedValue: estimate })
  .refine(wholePieces, WHOLE_PIECES);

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
  currency: paidCurrency,
  exchangeRate,
  costAmount: money("cost").default(0),
  sources,
  quantity: pieces,
};

const newSaleSchema = z.object({
  ...saleFields,
  newCustomer: customerSchema.nullish().transform((v) => v ?? null),
  stones: z.array(z.object({ name: z.string().trim().min(1, "Describe the stones received.").max(200), unit, quantity: z.preprocess(blankToNull, stockQuantity.nullable()), amount: money("stones' value"), estimatedValue: estimate, note: optionalText(5000) }).refine(wholePieces, WHOLE_PIECES)).max(20),
  expenses: z.array(z.object({ category, amount: money("expense amounts"), note: optionalText(500) })).max(50),
}).refine(hasRate, RATE_NEEDED);

const lotSchema = z.object({
  name: z.string().trim().min(1, "Give the lot a name.").max(200),
  note: optionalText(5000),
  amount: money("amount"),
  currency: paidCurrency,
  exchangeRate,
  estimatedValue: estimate,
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
  revalidatePath("/admin/gems", "layout");
  revalidatePath("/admin/jewelry", "layout");
}

async function checkReferences(input: { kind: string; customerId: string | null; sources: StockSource[] }, saleId?: string): Promise<Failure | null> {
  if (input.customerId && !(await prisma.manualCustomer.findUnique({ where: { id: input.customerId }, select: { id: true } }))) return { ok: false, error: "That customer no longer exists." };
  const problem = input.kind === "DIRECT" ? await sourcesProblem(prisma, input.sources, saleId ? { saleId } : undefined) : null;
  return problem ? { ok: false, error: problem } : null;
}

/** Runs a save that takes stones from stock. Someone else may have taken them
 * since they were checked: that's an answer for the admin, not a crash. */
async function takingStock<T>(save: () => Promise<T>): Promise<{ ok: true; value: T } | Failure> {
  try {
    return { ok: true, value: await save() };
  } catch (err) {
    if (err instanceof StockError) return { ok: false, error: err.message };
    throw err;
  }
}

// ---------- Sales ----------

export async function createTradeSaleAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = newSaleSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const missing = await checkReferences(parsed.data);
  if (missing) return missing;
  if (parsed.data.amount === 0 && parsed.data.stones.length === 0) return { ok: false, error: "Enter the money or the stones you received." };
  const saved = await takingStock(() => createTradeSale(parsed.data));
  if (!saved.ok) return saved;
  refresh();
  return { ok: true, redirectTo: `/admin/ledger/${saved.value}` };
}

export async function updateTradeSaleAction(id: string, input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = z.object(saleFields).refine(hasRate, RATE_NEEDED).safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const sale = await prisma.tradeSale.findUnique({ where: { id }, select: { receivedLots: { select: { stockItems: { select: { id: true } } } } } });
  if (!sale) return { ok: false, error: "Sale not found." };
  const missing = await checkReferences(parsed.data, id);
  if (missing) return missing;
  const received = sale.receivedLots.flatMap((l) => l.stockItems.map((i) => i.id));
  if (parsed.data.sources.some((s) => received.includes(s.itemId))) return { ok: false, error: "Those stones were received on this sale, so they can't also be what was sold." };
  const { sources, ...data } = parsed.data;
  const saved = await takingStock(() =>
    prisma.$transaction(async (tx) => {
      await tx.tradeSale.update({ where: { id }, data: { ...data, ...resolveMoney(data), ...goodsFields(parsed.data) } });
      await replaceStockUses(tx, { saleId: id }, data.kind === "DIRECT" ? sources : []);
    }),
  );
  if (!saved.ok) return saved;
  refresh();
  return { ok: true };
}

/** Attaches the day's exchange rate to a store order paid in dollars (blank
 * takes it off), so the ledger counts it in rupees. */
export async function setOrderExchangeRateAction(orderId: string, rate: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = exchangeRate.safeParse(rate);
  if (!parsed.success) return invalid(parsed.error);
  const { count } = await prisma.order.updateMany({ where: { id: orderId, currency: "USD" }, data: { exchangeRate: parsed.data } });
  if (count === 0) return { ok: false, error: "That isn't a dollar order." };
  refresh();
  revalidatePath(`/admin/orders/${orderId}`);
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

const COSTS_TOO_HIGH: Failure = { ok: false, error: "The costs given to the items add up to more than the lot's amount." };
const costsFit = (items: readonly { cost: number | null }[], amount: number) => items.reduce((n, i) => n + (i.cost ?? 0), 0) <= amount + 0.005;

/** A lot that was bought, or (with saleId) stones received on a sale. */
export async function createLotAction(input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = lotSchema.extend({ saleId: optionalId, items: z.array(stockItemSchema).max(100).default([]) }).refine(hasRate, RATE_NEEDED).safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { saleId, items, ...fields } = parsed.data;
  const data = { ...fields, ...resolveMoney(fields) };
  if (!costsFit(items, data.amount)) return COSTS_TOO_HIGH;
  if (saleId && !(await prisma.tradeSale.findUnique({ where: { id: saleId }, select: { id: true } }))) return { ok: false, error: "Sale not found." };
  const lot = await prisma.stockLot.create({ data: { ...data, receivedFromSaleId: saleId, stockItems: { create: items } } });
  refresh();
  return { ok: true, redirectTo: saleId ? undefined : `/admin/lots/${lot.id}` };
}

export async function updateLotAction(id: string, input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = lotSchema.refine(hasRate, RATE_NEEDED).safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const data = { ...parsed.data, ...resolveMoney(parsed.data) };
  const items = await prisma.stockItem.findMany({ where: { lotId: id }, select: { cost: true } });
  if (!costsFit(items, data.amount)) return COSTS_TOO_HIGH;
  await prisma.stockLot.update({ where: { id }, data });
  await syncListingCosts({ lotId: id });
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

/** Adds one kind of stone to a lot, or (itemId) changes one. */
export async function saveStockItemAction(lotId: string, itemId: string | null, input: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = stockItemSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const lot = await prisma.stockLot.findUnique({ where: { id: lotId }, select: { amount: true, stockItems: { select: { id: true, unit: true, cost: true, uses: { select: { quantity: true } } } } } });
  const item = lot?.stockItems.find((i) => i.id === itemId);
  if (!lot || (itemId && !item)) return { ok: false, error: "That lot or item no longer exists." };
  if (!costsFit([...lot.stockItems.filter((i) => i.id !== itemId), parsed.data], lot.amount)) return COSTS_TOO_HIGH;
  const used = item?.uses.reduce((n, u) => n + u.quantity, 0) ?? 0;
  if (item && used > 0 && item.unit !== parsed.data.unit) return { ok: false, error: "Some of these are already in use, so they can't switch between pieces and carats." };
  if (item && parsed.data.quantity < used - 1e-6) return { ok: false, error: `${formatQuantity(used, item.unit)} of these are already in use, so there can't be fewer.` };
  if (item) await prisma.stockItem.update({ where: { id: item.id }, data: parsed.data });
  else await prisma.stockItem.create({ data: { ...parsed.data, lotId } });
  await syncListingCosts({ lotId });
  refresh();
  return { ok: true };
}

export async function deleteStockItemAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  const item = await prisma.stockItem.findUnique({ where: { id }, select: { lotId: true, _count: { select: { uses: true } } } });
  if (!item) return { ok: false, error: "That item no longer exists." };
  if (item._count.uses > 0) return { ok: false, error: "Some of these are already in use. Take them out of the listings or sales first." };
  await prisma.stockItem.delete({ where: { id } });
  await syncListingCosts({ lotId: item.lotId });
  refresh();
  return { ok: true };
}

export async function searchListingsForLot(query: string): Promise<{ id: string; type: "gemstone" | "jewelry"; label: string }[]> {
  await requireAdmin();
  const q = query.trim();
  if (q.length < 2) return [];
  const contains = { contains: q, mode: "insensitive" as const };
  const args = { where: { OR: [{ name: contains }, { itemNumber: contains }] }, take: 8, orderBy: { createdAt: "desc" as const }, select: { id: true, name: true, itemNumber: true } };
  const [gems, jewelry] = await Promise.all([prisma.gemstone.findMany(args), prisma.jewelryPiece.findMany(args)]);
  return [
    ...gems.map((g) => ({ id: g.id, type: "gemstone" as const, label: `${g.itemNumber} · ${g.name}` })),
    ...jewelry.map((j) => ({ id: j.id, type: "jewelry" as const, label: `${j.itemNumber} · ${j.name}` })),
  ];
}

/** Records that an existing listing is made with stones from a lot, on top of
 * any it already uses. */
export async function addListingStonesAction(itemId: string, type: "gemstone" | "jewelry", listingId: string, quantity: unknown): Promise<ActionResult> {
  await requireAdmin();
  const parsed = parseSources([{ itemId, quantity }]);
  if (!parsed.ok || !parsed.sources?.length) return { ok: false, error: "Choose the stones and enter how many." };
  const added = parsed.sources[0];
  const listing: ListingRef = type === "gemstone" ? { gemstoneId: listingId } : { jewelryId: listingId };
  const saved = await takingStock(() =>
    prisma.$transaction(async (tx) => {
      const current = await tx.stockUse.findMany({ where: listing, select: { itemId: true, quantity: true } });
      const merged = new Map(current.map((u) => [u.itemId, u.quantity]));
      merged.set(itemId, (merged.get(itemId) ?? 0) + added.quantity);
      await replaceStockUses(tx, listing, [...merged].map(([id, n]) => ({ itemId: id, quantity: n })));
    }),
  );
  if (!saved.ok) return saved;
  await syncListingCosts(listing);
  refresh();
  return { ok: true };
}

/** Puts a listing's stones back in the lot. */
export async function removeListingStonesAction(useId: string): Promise<ActionResult> {
  await requireAdmin();
  const use = await prisma.stockUse.findUnique({ where: { id: useId }, select: { gemstoneId: true, jewelryId: true } });
  const listing: ListingRef | null = use?.gemstoneId ? { gemstoneId: use.gemstoneId } : use?.jewelryId ? { jewelryId: use.jewelryId } : null;
  if (!listing) return { ok: false, error: "That's no longer part of this lot." };
  await prisma.stockUse.delete({ where: { id: useId } });
  if ((await prisma.stockUse.count({ where: listing })) > 0) {
    await syncListingCosts(listing);
  } else {
    // No stones left to work a cost out from: only its other costs remain.
    const lines = await prisma.itemCostLine.findMany({ where: listing, select: { label: true, amount: true } });
    const costPrice = lines.length > 0 ? costLinesTotal(lines) : null;
    if ("gemstoneId" in listing) await prisma.gemstone.update({ where: { id: listing.gemstoneId }, data: { costPrice } });
    else await prisma.jewelryPiece.update({ where: { id: listing.jewelryId }, data: { costPrice } });
  }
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
  if (data.lotId) await syncListingCosts({ lotId: data.lotId });
  refresh();
  return { ok: true };
}

export async function deleteExpenseAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  const expense = await prisma.tradeExpense.findUnique({ where: { id }, select: { lotId: true } });
  await prisma.tradeExpense.deleteMany({ where: { id } });
  if (expense?.lotId) await syncListingCosts({ lotId: expense.lotId });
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
