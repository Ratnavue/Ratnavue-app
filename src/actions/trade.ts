"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { DEFAULT_COST_GROUP, isCostGroup } from "@/lib/cost-types-shared";
import { requireAdmin } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { SHIPMENT_STAGE_KEYS, dealCurrency } from "@/lib/payments-shared";
import { moveToBin } from "@/lib/recycle-bin";
import { createTradeSale, expensePaymentData, firstPaymentData, goodsFields, lotInUse, manualCustomerData } from "@/lib/trade";
import { returnedTotals } from "@/lib/trade-payments";
import { checkDocumentUpload } from "@/lib/business-documents";
import { blankToNull, day, invalid, money, optionalDay, optionalEmail, optionalId, optionalPhone, optionalText, WHATSAPP_INVALID, supplierSchema, uploadedFile, firstPayment } from "@/lib/validation/trade";
import { StockError, replaceStockUses, sourcesProblem, syncListingCosts, type ListingRef } from "@/lib/stock";
import { formatQuantity, parseSources, type StockSource } from "@/lib/stock-shared";
import { FOREIGN_CURRENCIES, costLinesTotal, ledgerMoney, lotCode, resolveMoney, saleCode } from "@/lib/trade-shared";
import { findMatchingAccount } from "@/lib/manual-customers";
import { syncJewelryCosts } from "@/lib/making-costs";
import { splitProblem } from "@/lib/making-costs-shared";
import { verifyOwnCredentials } from "@/lib/reauth";
import type { ActionResult } from "./auth";

// The private ledger (/admin/ledger, /admin/lots, manual customers). ADMIN
// only throughout — it's the business's own books.

const pieces = z.preprocess(blankToNull, z.coerce.number().int("Pieces must be a whole number.").min(1, "Pieces must be at least 1.").max(1_000_000).nullable());
const estimate = z.preprocess(blankToNull, money("estimated value").nullable());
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
  email: optionalEmail,
  phone: optionalPhone(),
  whatsapp: optionalPhone(WHATSAPP_INVALID),
  note: optionalText(2000),
});

const PAID_TOO_MUCH: { ok: false; error: string } = { ok: false, error: "The amount paid now is more than the price." };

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
  payment: firstPayment,
}).refine(hasRate, RATE_NEEDED);

const lotSchema = z.object({
  name: z.string().trim().min(1, "Give the lot a name.").max(200),
  note: optionalText(5000),
  amount: money("amount"),
  currency: paidCurrency,
  exchangeRate,
  estimatedValue: estimate,
  acquiredAt: day,
  supplierId: optionalId,
  shipmentStage: z.preprocess(blankToNull, z.enum(SHIPMENT_STAGE_KEYS).nullable()),
  trackingNo: optionalText(100),
  expectedOn: optionalDay,
});

const expenseSchema = z.object({ category, amount: money("amount").refine((v) => v > 0, "Enter the amount."), currency, spentAt: day, note: optionalText(500), saleId: optionalId, lotId: optionalId, taxPeriod: optionalText(100), file: uploadedFile, payment: firstPayment });

type Failure = { ok: false; error: string };

function refresh() {
  revalidatePath("/admin/ledger", "layout");
  revalidatePath("/admin/lots", "layout");
  revalidatePath("/admin/customers", "layout");
  for (const path of ["/admin", "/admin/expense-types", "/admin/expenses", "/admin/owed", "/admin/taxes", "/admin/stock-report"]) revalidatePath(path);
  revalidatePath("/admin/suppliers", "layout");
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
  const user = await requireAdmin();
  const parsed = newSaleSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const missing = await checkReferences(parsed.data);
  if (missing) return missing;
  if (parsed.data.amount === 0 && parsed.data.stones.length === 0) return { ok: false, error: "Enter the money or the stones you received." };
  if (!firstPaymentData(parsed.data.payment, resolveMoney(parsed.data), parsed.data.soldAt)) return PAID_TOO_MUCH;
  const saved = await takingStock(() => createTradeSale(parsed.data));
  if (!saved.ok) return saved;
  await logActivity(user, `Recorded a sale: ${parsed.data.description}`, `/admin/ledger/${saved.value}`);
  refresh();
  return { ok: true, redirectTo: `/admin/ledger/${saved.value}` };
}

export async function updateTradeSaleAction(id: string, input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = z.object(saleFields).refine(hasRate, RATE_NEEDED).safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const sale = await prisma.tradeSale.findUnique({ where: { id }, select: { currency: true, foreignCurrency: true, returns: { select: { amount: true, cost: true } }, _count: { select: { payments: true } }, receivedLots: { select: { stockItems: { select: { id: true } } } } } });
  if (!sale) return { ok: false, error: "Sale not found." };
  const missing = await checkReferences(parsed.data, id);
  if (missing) return missing;
  const received = sale.receivedLots.flatMap((l) => l.stockItems.map((i) => i.id));
  if (parsed.data.sources.some((s) => received.includes(s.itemId))) return { ok: false, error: "Those stones were received on this sale, so they can't also be what was sold." };
  const { sources, ...data } = parsed.data;
  const deal = resolveMoney(data);
  if ((sale._count.payments > 0 || sale.returns.length > 0) && dealCurrency(deal) !== dealCurrency(sale)) return { ok: false, error: "Payments or returns are recorded in the sale's currency, so it can't change. Remove those first." };
  const goods = goodsFields(parsed.data);
  const returned = returnedTotals(deal, sale.returns);
  if (returned.returnedAmount > deal.amount + 0.005 || returned.returnedCost > goods.costAmount + 0.005) return { ok: false, error: "Returns on this sale come to more than that. Remove the return first." };
  const saved = await takingStock(() =>
    prisma.$transaction(async (tx) => {
      await tx.tradeSale.update({ where: { id }, data: { ...data, ...deal, ...goods, ...returned } });
      await replaceStockUses(tx, { saleId: id }, data.kind === "DIRECT" ? sources : []);
    }),
  );
  if (!saved.ok) return saved;
  await logActivity(user, `Edited a sale: ${data.description}`, `/admin/ledger/${id}`);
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

/** Deletes a sale with its payments, expenses and the stones received on it —
 * unless those stones have since been listed, sold or spent on. */
export async function deleteTradeSaleAction(id: string): Promise<ActionResult> {
  const user = await requireAdmin();
  const sale = await prisma.tradeSale.findUnique({ where: { id }, select: { number: true, description: true, receivedLots: { select: { id: true, name: true } } } });
  if (!sale) return { ok: false, error: "Sale not found." };
  for (const lot of sale.receivedLots) {
    if (await lotInUse(lot.id)) return { ok: false, error: `"${lot.name}", received on this sale, already has listings, sales or expenses, or is out with someone. Remove those first.` };
  }
  const label = `${saleCode(sale.number)} · ${sale.description}`;
  await moveToBin(user, "sale", id, label);
  await logActivity(user, `Deleted sale ${label}`, "/admin/recycle-bin");
  refresh();
  return { ok: true, redirectTo: "/admin/ledger" };
}

// ---------- Lots ----------

const COSTS_TOO_HIGH: Failure = { ok: false, error: "The costs given to the items add up to more than the lot's amount." };
const costsFit = (items: readonly { cost: number | null }[], amount: number) => items.reduce((n, i) => n + (i.cost ?? 0), 0) <= amount + 0.005;

const NO_SUPPLIER: Failure = { ok: false, error: "That supplier no longer exists." };
const supplierExists = async (id: string | null) => !id || !!(await prisma.supplier.findUnique({ where: { id }, select: { id: true } }));

/** A lot that was bought, or (with saleId) stones received on a sale. */
export async function createLotAction(input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = lotSchema.extend({ saleId: optionalId, payment: firstPayment, newSupplier: supplierSchema.nullish().transform((v) => v ?? null), items: z.array(stockItemSchema).max(100).default([]) }).refine(hasRate, RATE_NEEDED).safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { saleId, items, payment, newSupplier, ...fields } = parsed.data;
  const data = { ...fields, ...resolveMoney(fields) };
  if (!costsFit(items, data.amount)) return COSTS_TOO_HIGH;
  if (saleId && !(await prisma.tradeSale.findUnique({ where: { id: saleId }, select: { id: true } }))) return { ok: false, error: "Sale not found." };
  if (!(await supplierExists(fields.supplierId))) return NO_SUPPLIER;
  // Stones received on a sale weren't bought, so there's nothing to pay.
  const paid = firstPaymentData(saleId ? { ...payment, payInParts: false } : payment, data, data.acquiredAt);
  if (!paid) return PAID_TOO_MUCH;
  const lot = await prisma.$transaction(async (tx) => {
    const supplierId = newSupplier ? (await tx.supplier.create({ data: newSupplier })).id : fields.supplierId;
    return tx.stockLot.create({ data: { ...data, ...paid, supplierId, receivedFromSaleId: saleId, stockItems: { create: items } } });
  });
  await logActivity(user, `Added a lot: ${data.name}`, `/admin/lots/${lot.id}`);
  refresh();
  return { ok: true, redirectTo: saleId ? undefined : `/admin/lots/${lot.id}` };
}

export async function updateLotAction(id: string, input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = lotSchema.refine(hasRate, RATE_NEEDED).safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const data = { ...parsed.data, ...resolveMoney(parsed.data) };
  const lot = await prisma.stockLot.findUnique({ where: { id }, select: { currency: true, foreignCurrency: true, stockItems: { select: { cost: true } }, _count: { select: { payments: true } } } });
  if (!lot) return { ok: false, error: "That lot no longer exists." };
  if (!costsFit(lot.stockItems, data.amount)) return COSTS_TOO_HIGH;
  if (lot._count.payments > 0 && dealCurrency(data) !== dealCurrency(lot)) return { ok: false, error: "Payments are recorded in the lot's currency, so it can't change. Remove those first." };
  if (!(await supplierExists(data.supplierId))) return NO_SUPPLIER;
  await prisma.stockLot.update({ where: { id }, data });
  await syncListingCosts({ lotId: id });
  await logActivity(user, `Edited lot ${data.name}`, `/admin/lots/${id}`);
  refresh();
  return { ok: true };
}

export async function deleteLotAction(id: string): Promise<ActionResult> {
  const user = await requireAdmin();
  const lot = await prisma.stockLot.findUnique({ where: { id }, select: { number: true, name: true } });
  if (!lot) return { ok: false, error: "That lot no longer exists." };
  if (await lotInUse(id)) return { ok: false, error: "This lot has listings, sales or expenses, or stones out with someone. Remove those first." };
  const label = `${lotCode(lot.number)} · ${lot.name}`;
  await moveToBin(user, "lot", id, label);
  await logActivity(user, `Deleted lot ${label}`, "/admin/recycle-bin");
  refresh();
  return { ok: true, redirectTo: "/admin/lots" };
}

/** Adds one kind of stone to a lot, or (itemId) changes one. */
export async function saveStockItemAction(lotId: string, itemId: string | null, input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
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
  await logActivity(user, `${item ? "Changed" : "Added"} stones in a lot: ${parsed.data.name}, ${formatQuantity(parsed.data.quantity, parsed.data.unit)}`, `/admin/lots/${lotId}`);
  refresh();
  return { ok: true };
}

export async function deleteStockItemAction(id: string): Promise<ActionResult> {
  const user = await requireAdmin();
  const item = await prisma.stockItem.findUnique({ where: { id }, select: { lotId: true, name: true, unit: true, quantity: true, _count: { select: { uses: true, outs: { where: { backOn: null } } } } } });
  if (!item) return { ok: false, error: "That item no longer exists." };
  if (item._count.uses > 0) return { ok: false, error: "Some of these are already in use. Take them out of the listings or sales first." };
  if (item._count.outs > 0) return { ok: false, error: "Some of these are out with someone. Mark them as back first." };
  const label = `${item.name}, ${formatQuantity(item.quantity, item.unit)}`;
  await moveToBin(user, "stones", id, label);
  await syncListingCosts({ lotId: item.lotId });
  await logActivity(user, `Deleted stones from a lot: ${label}`, "/admin/recycle-bin");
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
  } else if ("jewelryId" in listing) {
    // No stones left to work a cost out from: only its other costs and
    // making expenses remain.
    await syncJewelryCosts([listing.jewelryId]);
  } else {
    const lines = await prisma.itemCostLine.findMany({ where: listing, select: { label: true, amount: true } });
    await prisma.gemstone.update({ where: { id: listing.gemstoneId }, data: { costPrice: lines.length > 0 ? costLinesTotal(lines) : null } });
  }
  refresh();
  return { ok: true };
}

// ---------- Expenses ----------

/** On a sale, on a lot, or (neither) a general one such as marketing. */
export async function createExpenseAction(input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = expenseSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { file, payment, ...data } = parsed.data;
  if (data.saleId && data.lotId) return { ok: false, error: "An expense belongs to a sale or a lot, not both." };
  // Only a general expense can be owed: one on a sale or a lot is paid with
  // that deal, and a tax payment is paid when it's recorded.
  const paid = expensePaymentData(data.saleId || data.lotId || data.taxPeriod ? { ...payment, payInParts: false } : payment, data.amount, data.spentAt);
  if (!paid) return PAID_TOO_MUCH;
  if (data.saleId || data.lotId) {
    const owner = data.saleId
      ? await prisma.tradeSale.findUnique({ where: { id: data.saleId }, select: { currency: true } })
      : await prisma.stockLot.findUnique({ where: { id: data.lotId! }, select: { currency: true } });
    if (!owner) return { ok: false, error: "That sale or lot no longer exists." };
    data.currency = owner.currency === "USD" ? "USD" : "LKR";
  }
  if (file) {
    const problem = await checkDocumentUpload(file.key).then(() => null, (e: Error) => e.message);
    if (problem) return { ok: false, error: problem };
  }
  await prisma.tradeExpense.create({ data: { ...data, ...paid, fileKey: file?.key ?? null, fileName: file?.name || null } });
  if (data.lotId) await syncListingCosts({ lotId: data.lotId });
  await logActivity(user, `Added an expense: ${data.category}, ${ledgerMoney(data.amount, data.currency)}`, data.saleId ? `/admin/ledger/${data.saleId}` : data.lotId ? `/admin/lots/${data.lotId}` : data.taxPeriod ? "/admin/taxes" : "/admin/ledger");
  refresh();
  return { ok: true };
}

const editExpenseSchema = z.object({
  category,
  amount: money("amount").refine((v) => v > 0, "Enter the amount."),
  currency,
  spentAt: day,
  note: optionalText(500),
  taxPeriod: optionalText(100),
  // Left out: who it was paid to stays as it was.
  artisanId: optionalId.optional(),
});

/** Changes an expense, once the admin has given their username and password
 * again (lib/reauth.ts). Its sale or lot sets its currency; a tax payment
 * keeps a period; a shared one must still fit its set per-piece amounts. */
export async function updateExpenseAction(id: string, credentials: { username: string; password: string }, input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const check = await verifyOwnCredentials(user.id, String(credentials?.username ?? ""), String(credentials?.password ?? ""));
  if (!check.ok) return check;
  const parsed = editExpenseSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const before = await prisma.tradeExpense.findUnique({
    where: { id },
    select: { category: true, amount: true, currency: true, saleId: true, lotId: true, taxPeriod: true, artisanId: true, payInParts: true, payments: { select: { amount: true } }, jewelryLinks: { select: { jewelryId: true, amount: true } } },
  });
  if (!before) return { ok: false, error: "That expense was deleted." };
  const { artisanId, ...fields } = parsed.data;
  if (before.taxPeriod && !fields.taxPeriod) return { ok: false, error: "Enter the period this tax payment was for." };
  const data = { ...fields, taxPeriod: before.taxPeriod ? fields.taxPeriod : null, currency: before.saleId || before.lotId ? before.currency : fields.currency };
  if (artisanId && !(await prisma.artisan.findUnique({ where: { id: artisanId }, select: { id: true } }))) return { ok: false, error: "That maker no longer exists." };
  const problem = splitProblem(data.amount, before.jewelryLinks.map((l) => l.amount), data.currency);
  if (problem) return { ok: false, error: `${problem} Edit the split first.` };
  // Paid in parts: what's been paid already stays in the currency it was paid in, and within the amount.
  if (before.payInParts && before.payments.length > 0) {
    if (data.currency !== before.currency) return { ok: false, error: "Payments are already recorded in its currency, so that can't change." };
    const paid = before.payments.reduce((n, p) => n + p.amount, 0);
    if (data.amount < paid - 0.005) return { ok: false, error: `${ledgerMoney(paid, before.currency)} is already paid, so the amount can't be less than that.` };
  }

  await prisma.tradeExpense.update({ where: { id }, data: { ...data, ...(artisanId === undefined ? {} : { artisanId }) } });
  if (before.lotId) await syncListingCosts({ lotId: before.lotId });
  await syncJewelryCosts(before.jewelryLinks.map((l) => l.jewelryId));
  const was = `${before.category}, ${ledgerMoney(before.amount, before.currency)}`;
  const now = `${data.category}, ${ledgerMoney(data.amount, data.currency)}`;
  await logActivity(user, was === now ? `Edited an expense: ${now}` : `Edited an expense: ${was} → ${now}`, before.saleId ? `/admin/ledger/${before.saleId}` : before.lotId ? `/admin/lots/${before.lotId}` : "/admin/ledger");
  refresh();
  revalidatePath("/admin/makers", "layout");
  revalidatePath("/admin/making-costs");
  return { ok: true };
}

/** Moves an expense to the recycle bin, once the admin has given their
 * username and password again, as for editing one. */
export async function deleteExpenseAction(id: string, credentials: { username: string; password: string }): Promise<ActionResult> {
  const user = await requireAdmin();
  const check = await verifyOwnCredentials(user.id, String(credentials?.username ?? ""), String(credentials?.password ?? ""));
  if (!check.ok) return check;
  const expense = await prisma.tradeExpense.findUnique({ where: { id }, select: { lotId: true, category: true, amount: true, currency: true, jewelryLinks: { select: { jewelryId: true } } } });
  if (expense) {
    const label = `${expense.category}, ${ledgerMoney(expense.amount, expense.currency)}`;
    await moveToBin(user, "expense", id, label);
    if (expense.lotId) await syncListingCosts({ lotId: expense.lotId });
    await syncJewelryCosts(expense.jewelryLinks.map((l) => l.jewelryId));
    await logActivity(user, `Deleted an expense: ${label}`, "/admin/recycle-bin");
  }
  refresh();
  return { ok: true };
}

const typeName = z.string().trim().min(1, "Enter a name.").max(80);

async function nameTaken(name: string, exceptId?: string): Promise<boolean> {
  return !!(await prisma.expenseType.findFirst({ where: { name: { equals: name, mode: "insensitive" }, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { id: true } }));
}

export async function createExpenseTypeAction(name: string, group: string = DEFAULT_COST_GROUP): Promise<ActionResult> {
  await requireAdmin();
  const parsed = typeName.safeParse(name);
  if (!parsed.success) return invalid(parsed.error);
  if (!isCostGroup(group)) return { ok: false, error: "Pick a group for it." };
  if (await nameTaken(parsed.data)) return { ok: false, error: "That cost type already exists." };
  const last = await prisma.expenseType.aggregate({ _max: { sortOrder: true } });
  await prisma.expenseType.create({ data: { name: parsed.data, groupName: group, sortOrder: (last._max.sortOrder ?? -1) + 1 } });
  refresh();
  return { ok: true };
}

export async function setExpenseTypeGroupAction(id: string, group: string): Promise<ActionResult> {
  await requireAdmin();
  if (!isCostGroup(group)) return { ok: false, error: "Pick a group for it." };
  await prisma.expenseType.update({ where: { id }, data: { groupName: group } });
  refresh();
  return { ok: true };
}

/** Renames the type everywhere: on the list, and on every expense and
 * listing cost line recorded with it (tax payments have their own list). */
export async function renameExpenseTypeAction(id: string, name: string): Promise<ActionResult> {
  await requireAdmin();
  const parsed = typeName.safeParse(name);
  if (!parsed.success) return invalid(parsed.error);
  if (await nameTaken(parsed.data, id)) return { ok: false, error: "That cost type already exists." };
  const before = await prisma.expenseType.findUnique({ where: { id }, select: { name: true } });
  if (!before) return { ok: false, error: "That cost type no longer exists." };
  await prisma.$transaction([
    prisma.expenseType.update({ where: { id }, data: { name: parsed.data } }),
    prisma.tradeExpense.updateMany({ where: { category: before.name, taxPeriod: null }, data: { category: parsed.data } }),
    prisma.itemCostLine.updateMany({ where: { label: before.name }, data: { label: parsed.data } }),
  ]);
  refresh();
  return { ok: true };
}

/** Only takes it off the list: costs already recorded keep their name. */
export async function deleteExpenseTypeAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  await prisma.expenseType.deleteMany({ where: { id } });
  refresh();
  return { ok: true };
}

// ---------- Manual customers ----------

export async function createManualCustomerAction(input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const customer = await prisma.manualCustomer.create({ data: await manualCustomerData(parsed.data) });
  await logActivity(user, `Added customer ${parsed.data.name}`, `/admin/customers/manual/${customer.id}`);
  refresh();
  return { ok: true, redirectTo: `/admin/customers/manual/${customer.id}` };
}

export async function updateManualCustomerAction(id: string, input: unknown): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const existing = await prisma.manualCustomer.findUnique({ where: { id }, select: { userId: true, name: true, email: true } });
  if (!existing) return { ok: false, error: "Customer not found." };
  // Only new details can produce a new match: re-saving a note must not
  // redo a link an admin deliberately removed.
  const changed = existing.name !== parsed.data.name || existing.email !== parsed.data.email;
  const userId = !existing.userId && changed ? await findMatchingAccount(parsed.data) : null;
  await prisma.manualCustomer.update({ where: { id }, data: { ...parsed.data, ...(userId ? { userId, linkedAt: new Date() } : {}) } });
  await logActivity(user, `Edited customer ${parsed.data.name}`, `/admin/customers/manual/${id}`);
  refresh();
  return { ok: true };
}

export async function deleteManualCustomerAction(id: string): Promise<ActionResult> {
  const user = await requireAdmin();
  const customer = await prisma.manualCustomer.findUnique({ where: { id }, select: { name: true, _count: { select: { sales: true } } } });
  if (!customer) return { ok: false, error: "Customer not found." };
  if (customer._count.sales > 0) return { ok: false, error: "This customer has sales recorded, so they can't be deleted." };
  await moveToBin(user, "customer", id, customer.name);
  await logActivity(user, `Deleted customer ${customer.name}`, "/admin/recycle-bin");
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
