"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireUser } from "@/lib/rbac";
import {
  designatePromoter,
  isValidCommissionRate,
  setPromoterActive,
  setPromoterCommissionRate,
  requestSalesReferralPayout,
  resolveSalesReferralPayout,
  payPromoterNow,
} from "@/lib/sales-referrals";
import type { ActionResult } from "./auth";

// ---------- Admin: designate/manage promoters ----------

// Candidates are existing users with *any* admin-portal access — an ADMIN,
// or a STAFF member with at least one area switched on — same
// "full or partial admin access" eligibility hasAdminPortalAccess
// (src/lib/admin-access.ts) already encodes for the nav-link decision.
// Deliberately the inverse of searchUsersForStaff (actions/staff.ts),
// which searches CUSTOMER accounts to promote *to* staff.
export async function searchPromoterCandidates(query: string): Promise<{ id: string; name: string | null; email: string; role: string }[]> {
  await requireAdmin();
  const q = query.trim();
  if (q.length < 2) return [];
  return prisma.user.findMany({
    where: {
      AND: [
        { OR: [{ role: "ADMIN" }, { role: "STAFF", staffPermissions: { isEmpty: false } }] },
        { OR: [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] },
      ],
    },
    select: { id: true, name: true, email: true, role: true },
    orderBy: { email: "asc" },
    take: 8,
  });
}

export async function createPromoter(userId: string): Promise<ActionResult> {
  await requireAdmin();
  const t = await getTranslations("admin.salesReferrals.errors");
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, staffPermissions: true } });
  if (!user) return { ok: false, error: t("userNotFound") };
  const hasAdminAccess = user.role === "ADMIN" || (user.role === "STAFF" && user.staffPermissions.length > 0);
  if (!hasAdminAccess) return { ok: false, error: t("noAdminAccess") };

  // designatePromoter's only failure is the user already being a promoter.
  const result = await designatePromoter(userId);
  if (!result.ok) return { ok: false, error: t("alreadyPromoter") };
  revalidatePath("/admin/sales-referrals");
  return { ok: true };
}

export async function togglePromoterActive(promoterId: string, active: boolean): Promise<ActionResult> {
  await requireAdmin();
  await setPromoterActive(promoterId, active);
  revalidatePath("/admin/sales-referrals");
  return { ok: true };
}

/** A promoter's profit share (percent), for sales paid from now on. */
export async function updatePromoterRate(promoterId: string, rate: number): Promise<ActionResult> {
  await requireAdmin();
  if (!isValidCommissionRate(rate)) {
    const t = await getTranslations("admin.salesReferrals.errors");
    return { ok: false, error: t("invalidRate") };
  }
  await setPromoterCommissionRate(promoterId, rate);
  revalidatePath("/admin/sales-referrals");
  revalidatePath(`/admin/sales-referrals/${promoterId}`);
  revalidatePath("/account/sales-referral");
  return { ok: true };
}

// ---------- Admin: resolve a payout request ----------

function payoutNotes(formData: FormData) {
  return {
    paymentReference: String(formData.get("paymentReference") ?? "").trim().slice(0, 200) || undefined,
    adminNotes: String(formData.get("adminNotes") ?? "").trim().slice(0, 1000) || undefined,
  };
}

function revalidatePayouts() {
  revalidatePath("/admin/sales-referrals");
  revalidatePath("/admin/sales-referrals/payouts");
  revalidatePath("/account/sales-referral");
}

export async function resolvePayoutRequest(payoutId: string, resolution: "PAID" | "DENIED", formData: FormData): Promise<ActionResult> {
  await requireAdmin();
  const result = await resolveSalesReferralPayout(payoutId, resolution, payoutNotes(formData));
  revalidatePayouts();
  if (!result.ok) {
    const t = await getTranslations("admin.salesReferrals.errors");
    return { ok: false, error: t(result.error) };
  }
  return { ok: true };
}

/** Pays a promoter everything eligible in one currency, no request needed. */
export async function payPromoterNowAction(promoterId: string, currency: string, formData: FormData): Promise<ActionResult> {
  await requireAdmin();
  const result = await payPromoterNow(promoterId, currency, payoutNotes(formData));
  revalidatePayouts();
  revalidatePath(`/admin/sales-referrals/${promoterId}`);
  if (!result.ok) {
    const t = await getTranslations("admin.salesReferrals.errors");
    return { ok: false, error: t(result.error) };
  }
  return { ok: true };
}

// ---------- Promoter: request their own payout ----------

// Scoped to the signed-in user's own promoter row — never an id passed
// in from the client, same "never trust which record the request claims
// to be about" discipline every other self-service action in this app
// follows.
export async function requestOwnPayout(currency: string): Promise<ActionResult> {
  const user = await requireUser();
  const t = await getTranslations("account.salesReferral.errors");
  const promoter = await prisma.salesReferralPromoter.findUnique({ where: { userId: user.id }, select: { id: true, active: true } });
  if (!promoter) return { ok: false, error: t("notPromoter") };

  // requestSalesReferralPayout's only failure is having nothing eligible yet.
  const result = await requestSalesReferralPayout(promoter.id, currency);
  if (!result.ok) return { ok: false, error: t("nothingEligible") };
  revalidatePath("/account/sales-referral");
  return { ok: true };
}
