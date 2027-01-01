"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/lib/rbac";
import { saveCertificateFile } from "@/lib/media";
import { parseEmailLocale } from "@/lib/language-names";
import { cancelScheduledMemo, createPromoterMemo, returnMemoItems, sellMemoItem, startMemo, type MemoItemInput } from "@/lib/promoter-memos";
import { visitDay } from "@/lib/visits-shared";
import type { ActionResult } from "./auth";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function memoErrors() {
  const t = await getTranslations("admin.salesReferrals.memo.errors");
  // Codes from lib/promoter-memos.ts; anything else (a manual-sale message) as is.
  return (code: string) => (t.has(code) ? t(code) : code);
}

function revalidateMemoPages(promoterId: string) {
  revalidatePath(`/admin/sales-referrals/${promoterId}`);
  revalidatePath("/admin/sales-referrals");
  revalidatePath("/account/sales-referral");
}

/** Parses the items JSON the form sends: listed items by id, unlisted by label. */
function parseItems(raw: FormDataEntryValue | null): MemoItemInput[] | null {
  try {
    const list = JSON.parse(String(raw ?? "[]"));
    if (!Array.isArray(list)) return null;
    const value = (v: unknown) => (v === "" || v == null ? null : Number(v));
    return list.map((i): MemoItemInput => {
      if (typeof i?.gemstoneId === "string") return { gemstoneId: i.gemstoneId, value: value(i.value) };
      if (typeof i?.jewelryId === "string") return { jewelryId: i.jewelryId, jewelryVariantId: typeof i.jewelryVariantId === "string" ? i.jewelryVariantId : null, value: value(i.value) };
      return { label: String(i?.label ?? "").slice(0, 200), description: i?.description ? String(i.description).slice(0, 500) : null, value: value(i?.value) };
    });
  } catch {
    return null;
  }
}

export async function createMemoAction(promoterId: string, formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const error = await memoErrors();
  const items = parseItems(formData.get("items"));
  if (!items) return { ok: false, error: error("noItems") };
  const email = String(formData.get("customerEmail") ?? "").trim();
  if (email && !EMAIL_PATTERN.test(email)) return { ok: false, error: error("badEmail") };
  const dueRaw = String(formData.get("dueBack") ?? "");
  const dueBack = dueRaw ? new Date(`${dueRaw}T12:00:00Z`) : null;
  if (dueBack && Number.isNaN(dueBack.getTime())) return { ok: false, error: error("badDate") };
  const market = formData.get("market") === "lk" ? "lk" : "intl";
  // Planned for a later day (a Sri Lanka day): within the next year.
  const goesRaw = String(formData.get("goesOutOn") ?? "");
  const goesOutOn = goesRaw ? new Date(`${goesRaw}T00:00:00Z`) : null;
  if (goesOutOn) {
    const today = visitDay();
    if (Number.isNaN(goesOutOn.getTime()) || goesOutOn < today || goesOutOn.getTime() > today.getTime() + 366 * 24 * 3600 * 1000) return { ok: false, error: error("badGoOutDate") };
    if (dueBack && dueBack < goesOutOn) return { ok: false, error: error("dueBeforeGoOut") };
  }

  const result = await createPromoterMemo({
    promoterId,
    market,
    customerName: String(formData.get("customerName") ?? "").slice(0, 200),
    customerEmail: email || null,
    customerPhone: String(formData.get("customerPhone") ?? "").slice(0, 40) || null,
    customerLocale: parseEmailLocale(formData.get("customerLocale")),
    note: String(formData.get("note") ?? "").slice(0, 1000) || null,
    dueBack,
    goesOutOn,
    items,
    createdById: admin.id,
  });
  if (!result.ok) return { ok: false, error: error(result.error) };
  revalidateMemoPages(promoterId);
  return { ok: true };
}

/** A scheduled list sent out now, ahead of its day (emails the buyer and promoter). */
export async function startMemoAction(promoterId: string, memoId: string): Promise<ActionResult> {
  await requireAdmin();
  const result = await startMemo(memoId);
  if (!result.ok) return { ok: false, error: (await memoErrors())(result.error) };
  revalidateMemoPages(promoterId);
  return { ok: true };
}

/** A scheduled list called off: its items back on sale. */
export async function cancelScheduledMemoAction(promoterId: string, memoId: string): Promise<ActionResult> {
  await requireAdmin();
  const result = await cancelScheduledMemo(memoId);
  if (!result.ok) return { ok: false, error: (await memoErrors())(result.error) };
  revalidateMemoPages(promoterId);
  return { ok: true };
}

export async function returnMemoItemsAction(promoterId: string, memoId: string, itemIds: string[]): Promise<ActionResult> {
  await requireAdmin();
  const result = await returnMemoItems(memoId, itemIds);
  if (!result.ok) return { ok: false, error: (await memoErrors())(result.error) };
  revalidateMemoPages(promoterId);
  return { ok: true };
}

export async function sellMemoItemAction(promoterId: string, itemId: string, formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const error = await memoErrors();
  const price = Number(formData.get("price"));
  const paymentMethod = formData.get("paymentMethod") === "WIRE_TRANSFER" ? "WIRE_TRANSFER" : "CASH";
  const paymentReference = String(formData.get("paymentReference") ?? "").trim() || undefined;

  let receiptUrl: string | undefined;
  const receipt = formData.get("receipt");
  if (receipt instanceof File && receipt.size > 0) {
    try {
      receiptUrl = (await saveCertificateFile(receipt)).url;
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : error("receiptFailed") };
    }
  }

  const result = await sellMemoItem(itemId, { price, paymentMethod, paymentReference, receiptUrl, recordedById: admin.id });
  if (!result.ok) return { ok: false, error: error(result.error) };
  revalidateMemoPages(promoterId);
  if (result.orderId) revalidatePath("/admin/orders");
  return { ok: true };
}
