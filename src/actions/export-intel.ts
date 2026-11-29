"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireStaffArea } from "@/lib/rbac";
import { runJob } from "@/lib/export-intel/jobs";
import { INGEST_JOBS, type IngestJob } from "@/lib/export-intel/runner";
import { computeExportProfit, type ProfitInputs } from "@/lib/export-intel/profit";
import type { ActionResult } from "./auth";

// Everything the export dashboard (/admin/export) changes. Admins, and
// STAFF with the "export" area. Every hand-entered value records who
// entered it and when — the dashboard shows that beside the figure.

type Result = ActionResult | { ok: true; message: string };

function revalidateExport(iso2?: string) {
  revalidatePath("/admin/export");
  revalidatePath("/admin/export/data");
  revalidatePath("/admin/export/profit");
  if (iso2) revalidatePath(`/admin/export/${iso2}`);
}

const optional = (max: number) => z.string().trim().max(max).optional().or(z.literal(""));

// ---------- Duty / VAT rates -------------------------------------------------

const tariffSchema = z.object({
  destIso2: z.string().length(2),
  hsCode: z.enum(["7103", "7113", "ALL"]),
  kind: z.enum(["DUTY", "EXTRA_DUTY", "VAT"]),
  ratePct: z.coerce.number().min(0, "A rate can't be negative.").max(100),
  note: optional(300),
  sourceUrl: z.string().trim().url("Check the source link.").max(500).optional().or(z.literal("")),
});

/** A rate a staff member has checked — beats fetched and researched figures. */
export async function saveTariffRate(formData: FormData): Promise<Result> {
  const user = await requireStaffArea("export");
  const parsed = tariffSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the rate." };
  const d = parsed.data;
  await prisma.tariffRate.create({
    data: {
      destIso2: d.destIso2.toUpperCase(), hsCode: d.hsCode, kind: d.kind, ratePct: d.ratePct,
      note: d.note || null, sourceUrl: d.sourceUrl || null, source: "manual", verifiedAt: new Date(), enteredById: user.id,
    },
  });
  revalidateExport(d.destIso2.toUpperCase());
  return { ok: true };
}

/** Confirms a researched or fetched rate as checked, as it stands. */
export async function confirmTariffRate(id: string): Promise<Result> {
  const user = await requireStaffArea("export");
  const row = await prisma.tariffRate.findUnique({ where: { id } });
  if (!row) return { ok: false, error: "Rate not found." };
  if (row.source === "WITS") {
    // Keep the fetched row as it is; record the check as a manual copy.
    await prisma.tariffRate.create({
      data: {
        destIso2: row.destIso2, hsCode: row.hsCode.slice(0, 4), kind: row.kind, ratePct: row.ratePct, note: row.note,
        sourceUrl: row.sourceUrl, source: "manual", verifiedAt: new Date(), enteredById: user.id,
      },
    });
  } else {
    await prisma.tariffRate.update({ where: { id }, data: { source: "manual", verifiedAt: new Date(), enteredById: user.id } });
  }
  revalidateExport(row.destIso2);
  return { ok: true };
}

export async function deleteTariffRate(id: string): Promise<Result> {
  await requireStaffArea("export");
  const row = await prisma.tariffRate.findUnique({ where: { id } });
  if (!row) return { ok: false, error: "Rate not found." };
  await prisma.tariffRate.delete({ where: { id } });
  revalidateExport(row.destIso2);
  return { ok: true };
}

// ---------- Destinations -------------------------------------------------------

const destinationSchema = z.object({
  iso2: z.string().trim().length(2, "Use the 2-letter country code, e.g. US."),
  name: z.string().trim().min(2).max(80),
  iso3: z.string().trim().length(3, "Use the 3-letter code, e.g. USA."),
  isoNumeric: z.string().trim().regex(/^\d{3}$/, "Use the 3-digit numeric code, e.g. 840."),
  hubIata: z.string().trim().regex(/^[A-Za-z]{3}$/, "Use a 3-letter airport code, e.g. JFK.").optional().or(z.literal("")),
  currency: z.string().trim().length(3, "Use a 3-letter currency code, e.g. AED."),
  dutyBase: z.enum(["CIF", "FOB"]),
});

export async function addDestination(formData: FormData): Promise<Result> {
  await requireStaffArea("export");
  const parsed = destinationSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the country details." };
  const d = parsed.data;
  const iso2 = d.iso2.toUpperCase();
  if (await prisma.exportDestination.findUnique({ where: { iso2 } })) return { ok: false, error: `${iso2} is already on the list.` };
  await prisma.exportDestination.create({
    data: { iso2, name: d.name, iso3: d.iso3.toUpperCase(), isoNumeric: d.isoNumeric, hubIata: d.hubIata ? d.hubIata.toUpperCase() : null, currency: d.currency.toUpperCase(), dutyBase: d.dutyBase },
  });
  revalidateExport(iso2);
  return { ok: true };
}

const destinationUpdateSchema = z.object({
  hubIata: z.string().trim().regex(/^[A-Za-z]{3}$/, "Use a 3-letter airport code, e.g. JFK.").optional().or(z.literal("")),
  currency: z.string().trim().length(3, "Use a 3-letter currency code."),
  dutyBase: z.enum(["CIF", "FOB"]),
  enabled: z.preprocess((v) => v === "true" || v === "on", z.boolean()),
  notes: optional(4000),
});

export async function updateDestination(iso2: string, formData: FormData): Promise<Result> {
  await requireStaffArea("export");
  const parsed = destinationUpdateSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the details." };
  const d = parsed.data;
  await prisma.exportDestination.update({
    where: { iso2 },
    data: { hubIata: d.hubIata ? d.hubIata.toUpperCase() : null, currency: d.currency.toUpperCase(), dutyBase: d.dutyBase, enabled: d.enabled, notes: d.notes || null },
  });
  revalidateExport(iso2);
  return { ok: true };
}

// ---------- Buying prices --------------------------------------------------------

const priceSchema = z
  .object({
    destIso2: z.string().trim().length(2).optional().or(z.literal("")),
    stone: z.string().trim().min(2).max(80),
    quality: optional(80),
    caratFrom: z.preprocess((v) => (v === "" ? undefined : v), z.coerce.number().min(0).optional()),
    caratTo: z.preprocess((v) => (v === "" ? undefined : v), z.coerce.number().min(0).optional()),
    priceUsdPerCtLow: z.coerce.number().positive("Enter the low price per carat."),
    priceUsdPerCtHigh: z.coerce.number().positive("Enter the high price per carat."),
    basis: z.enum(["WHOLESALE", "RETAIL", "OWN_SALE"]),
    source: z.string().trim().min(2, "Say where the price came from.").max(200),
    sourceUrl: z.string().trim().url("Check the link.").max(500).optional().or(z.literal("")),
    observedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the date the price was seen."),
  })
  .refine((d) => d.priceUsdPerCtHigh >= d.priceUsdPerCtLow, { message: "The high price is below the low price." });

export async function addMarketPrice(formData: FormData): Promise<Result> {
  const user = await requireStaffArea("export");
  const parsed = priceSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the price." };
  const d = parsed.data;
  await prisma.marketPrice.create({
    data: {
      destIso2: d.destIso2 ? d.destIso2.toUpperCase() : null, stone: d.stone, quality: d.quality || null,
      caratFrom: d.caratFrom ?? null, caratTo: d.caratTo ?? null, priceUsdPerCtLow: d.priceUsdPerCtLow, priceUsdPerCtHigh: d.priceUsdPerCtHigh,
      basis: d.basis, source: d.source, sourceUrl: d.sourceUrl || null, observedAt: new Date(`${d.observedAt}T12:00:00Z`), enteredById: user.id,
    },
  });
  revalidateExport(d.destIso2 ? d.destIso2.toUpperCase() : undefined);
  return { ok: true };
}

export async function deleteMarketPrice(id: string): Promise<Result> {
  await requireStaffArea("export");
  const row = await prisma.marketPrice.delete({ where: { id } }).catch(() => null);
  if (!row) return { ok: false, error: "Price not found." };
  revalidateExport(row.destIso2 ?? undefined);
  return { ok: true };
}

// ---------- Fares ------------------------------------------------------------------

const fareSchema = z.object({
  destination: z.string().trim().regex(/^[A-Za-z]{3}$/, "Use a 3-letter airport code."),
  departDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the departure date."),
  priceUsd: z.coerce.number().positive("Enter the fare."),
  airline: optional(80),
  stops: z.preprocess((v) => (v === "" ? undefined : v), z.coerce.number().int().min(0).max(5).optional()),
  link: z.string().trim().url("Check the link.").max(500).optional().or(z.literal("")),
});

export async function addManualFare(formData: FormData): Promise<Result> {
  const user = await requireStaffArea("export");
  const parsed = fareSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the fare." };
  const d = parsed.data;
  await prisma.fareQuote.create({
    data: {
      destination: d.destination.toUpperCase(), departDate: new Date(`${d.departDate}T12:00:00Z`), priceUsd: d.priceUsd,
      airline: d.airline || null, stops: d.stops ?? null, link: d.link || null, source: "manual", enteredById: user.id,
    },
  });
  revalidatePath("/admin/export", "layout");
  return { ok: true };
}

// ---------- Run a fetch now --------------------------------------------------------

export async function runIngestJobNow(job: string): Promise<Result> {
  await requireStaffArea("export");
  if (!(INGEST_JOBS as readonly string[]).includes(job)) return { ok: false, error: "Unknown job." };
  // A short budget: this runs inside a page request, not the daily cron.
  const result = await runJob(job as IngestJob, 45_000);
  revalidatePath("/admin/export", "layout");
  if (result.status === "FAILED") return { ok: false, error: result.message ?? "The fetch failed." };
  return { ok: true, message: result.message ?? `${result.rowsWritten} rows updated.` };
}

// ---------- Profit check -------------------------------------------------------------

export interface ExportItemLookup {
  itemNumber: string;
  name: string;
  heading: "7103" | "7113";
  caratWeight: number | null;
  costPrice: number | null;
  costCurrency: "USD" | "LKR";
  retailPrice: number | null;
  retailCurrency: "USD" | "LKR";
}

/** An item by its number (G-000123 / J-000045), with its cost for the profit check. */
export async function lookupExportItem(itemNumber: string): Promise<ExportItemLookup | null> {
  await requireStaffArea("export");
  const number = itemNumber.trim().toUpperCase().replace(/^([GJ])-?0*(\d+)$/, (_, p: string, n: string) => `${p}-${n.padStart(6, "0")}`);
  if (number.startsWith("G-")) {
    const g = await prisma.gemstone.findUnique({ where: { itemNumber: number }, select: { itemNumber: true, name: true, caratWeight: true, costPrice: true, retailPrice: true, lkrRetailPrice: true, market: true } });
    if (!g) return null;
    const lk = g.market === "lk";
    return { itemNumber: g.itemNumber, name: g.name, heading: "7103", caratWeight: g.caratWeight, costPrice: g.costPrice, costCurrency: lk ? "LKR" : "USD", retailPrice: lk ? g.lkrRetailPrice : g.retailPrice, retailCurrency: lk ? "LKR" : "USD" };
  }
  if (number.startsWith("J-")) {
    const j = await prisma.jewelryPiece.findUnique({ where: { itemNumber: number }, select: { itemNumber: true, name: true, costPrice: true, retailPrice: true, lkrRetailPrice: true, market: true } });
    if (!j) return null;
    const lk = j.market === "lk";
    return { itemNumber: j.itemNumber, name: j.name, heading: "7113", caratWeight: null, costPrice: j.costPrice, costCurrency: lk ? "LKR" : "USD", retailPrice: lk ? j.lkrRetailPrice : j.retailPrice, retailCurrency: lk ? "LKR" : "USD" };
  }
  return null;
}

const money = z.object({ amount: z.number().min(0), currency: z.enum(["USD", "LKR"]) });
const inputsSchema = z.object({
  purchase: money, cutting: money, certificate: money, packing: money, otherLocal: money,
  ngjaFeeMode: z.enum(["auto", "manual"]), ngjaFeeLkr: z.number().min(0).optional(),
  mode: z.enum(["COURIER", "HAND_CARRY"]), freightUsd: z.number().min(0), insurancePct: z.number().min(0).max(100),
  trip: z.object({ airfareUsd: z.number().min(0), hotelUsd: z.number().min(0), otherUsd: z.number().min(0), itemsCarried: z.number().int().min(1).max(10000) }),
  importPaidBy: z.enum(["BUYER", "SELLER"]), dutyBase: z.enum(["CIF", "FOB"]),
  dutyPct: z.number().min(0).max(100), extraDutyPct: z.number().min(0).max(200), vatPct: z.number().min(0).max(100), vatRecoverable: z.boolean(),
  brokerUsd: z.number().min(0), salePrice: z.number().min(0), saleCurrencyPerUsd: z.number().positive(),
  paymentFeePct: z.number().min(0).max(100), commissionPct: z.number().min(0).max(100), lkrPerUsd: z.number().positive(),
});

const sheetSchema = z.object({
  name: z.string().trim().min(2, "Give it a name.").max(120),
  destIso2: z.string().length(2),
  itemNumber: z.string().max(20).optional().nullable(),
  saleCurrency: z.string().length(3),
  inputs: inputsSchema,
});

/** Saves a profit check — recomputed here, so what's stored is the server's own answer. */
export async function saveCostSheet(payload: unknown): Promise<Result> {
  const user = await requireStaffArea("export");
  const parsed = sheetSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the figures." };
  const d = parsed.data;
  const result = computeExportProfit(d.inputs as ProfitInputs);
  await prisma.exportCostSheet.create({
    data: {
      name: d.name, destIso2: d.destIso2, itemNumber: d.itemNumber || null,
      inputs: { ...d.inputs, saleCurrency: d.saleCurrency }, result: JSON.parse(JSON.stringify(result)), createdById: user.id,
    },
  });
  revalidatePath("/admin/export/profit");
  return { ok: true, message: "Saved." };
}

export async function deleteCostSheet(id: string): Promise<Result> {
  await requireStaffArea("export");
  await prisma.exportCostSheet.delete({ where: { id } }).catch(() => null);
  revalidatePath("/admin/export/profit");
  return { ok: true };
}
