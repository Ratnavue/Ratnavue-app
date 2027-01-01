"use server";

import bcrypt from "bcryptjs";
import { authErrors } from "@/lib/auth-messages";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { emailInUse } from "@/lib/login-email";
import { changePasswordSchema } from "@/lib/validation/auth";
import { requireUser } from "@/lib/rbac";
import { checkRateLimit } from "@/lib/rate-limit";
import { grantSessionCarry } from "@/lib/session-carry";
import { getTranslations } from "next-intl/server";
import { checkEmailCode, sendEmailCode } from "@/lib/email-codes";
import type { ActionResult } from "./auth";

/**
 * A signed-in customer changing their own password — requires the
 * current one first (proves the request came from someone who actually
 * knows it, not just a hijacked session), unlike the forgot-password flow
 * which proves ownership via an emailed token instead. Also clears
 * mustChangePassword, if it was set (see createWholesaleAccount).
 */
export async function changePassword(formData: FormData): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user) return { ok: false, error: "Sign in required." };

  const e = await authErrors();
  const parsed = changePasswordSchema.safeParse({
    currentPassword: String(formData.get("currentPassword") ?? ""),
    newPassword: String(formData.get("newPassword") ?? ""),
  });
  if (!parsed.success) return { ok: false, error: e.issue(parsed.error.issues[0]?.message, "invalidInput") };
  const { currentPassword, newPassword } = parsed.data;

  // Guessing the current password from a hijacked session is slowed down.
  const limit = await checkRateLimit(`change-password:${session.user.id}`, { limit: 5, windowSeconds: 15 * 60 });
  if (!limit.allowed) return { ok: false, error: e.t("tooManyPasswordTries") };

  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { passwordHash: true } });
  // No passwordHash: a Google-only account has nothing to change here.
  if (!user?.passwordHash) return { ok: false, error: e.t("noPassword") };

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) return { ok: false, error: e.t("currentWrong") };

  const passwordHash = await bcrypt.hash(newPassword, 12);
  // Signs out every other device (sessionVersion, lib/auth.ts); this one
  // stays signed in.
  const updated = await prisma.user.update({
    where: { id: session.user.id },
    data: { passwordHash, mustChangePassword: false, sessionVersion: { increment: 1 } },
    select: { sessionVersion: true },
  });
  await grantSessionCarry(session.user.id, updated.sessionVersion);

  revalidatePath("/account");
  return { ok: true };
}

/** Two-step sign-in by email (lib/email-codes.ts), on or off. Asks for the
 * current password either way, so a session left open can't quietly turn
 * it off. */
export async function setTwoFactorEmail(enabled: boolean, password: string): Promise<ActionResult> {
  const user = await requireUser();
  const e = await authErrors();
  const limit = await checkRateLimit(`two-factor:${user.id}`, { limit: 5, windowSeconds: 15 * 60 });
  if (!limit.allowed) return { ok: false, error: e.t("tooManyPasswordTries") };
  const account = await prisma.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  if (!account?.passwordHash) return { ok: false, error: e.t("googleTwoStep") };
  if (!(await bcrypt.compare(password, account.passwordHash))) return { ok: false, error: e.t("passwordWrong") };
  await prisma.user.update({ where: { id: user.id }, data: { twoFactorEmail: enabled } });
  revalidatePath("/account/change-password");
  return { ok: true };
}

// ---------- A second email address (User.secondaryEmail) ----------

const SECOND_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SECOND_EMAIL_PATH = "/account/email-preferences";

/** Starts adding (or changing) the second address: holds it as pending and
 * emails it a code. The confirmed one, if any, keeps getting emails until
 * the new one is confirmed. Also "send a new code" for the pending one. */
export async function startSecondaryEmail(formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const e = await authErrors();
  const t = await getTranslations("account.secondEmail");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!SECOND_EMAIL_PATTERN.test(email) || email.length > 200) return { ok: false, error: e.t("validEmail") };
  const account = await prisma.user.findUnique({ where: { id: user.id }, select: { email: true } });
  if (!account) return { ok: false, error: e.t("invalidRequest") };
  if (account.email.toLowerCase() === email) return { ok: false, error: t("sameAsMain") };
  // It will sign in too (lib/login-email.ts), so it can't be another account's address.
  if (await emailInUse(email, user.id)) return { ok: false, error: t("inUse") };
  const limit = await checkRateLimit(`second-email-code:${user.id}`, { limit: 5, windowSeconds: 60 * 60 });
  if (!limit.allowed) return { ok: false, error: e.t("tooManyCodes") };

  await prisma.user.update({ where: { id: user.id }, data: { pendingSecondaryEmail: email } });
  await sendEmailCode(user.id, email, "secondary");
  revalidatePath(SECOND_EMAIL_PATH);
  return { ok: true };
}

const SECOND_CODE_ERRORS = { wrong: "codeWrong", expired: "codeExpired", locked: "codeLocked" } as const;

/** The code from the pending address: it becomes the second address. */
export async function confirmSecondaryEmail(formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const e = await authErrors();
  const account = await prisma.user.findUnique({ where: { id: user.id }, select: { pendingSecondaryEmail: true } });
  if (!account?.pendingSecondaryEmail) {
    const t = await getTranslations("account.secondEmail");
    return { ok: false, error: t("noPending") };
  }
  const limit = await checkRateLimit(`second-email-check:${user.id}`, { limit: 20, windowSeconds: 15 * 60 });
  if (!limit.allowed) return { ok: false, error: e.t("tooManyCodeTries") };
  const result = await checkEmailCode(user.id, "secondary", String(formData.get("code") ?? ""));
  if (result !== "ok") return { ok: false, error: e.t(SECOND_CODE_ERRORS[result]) };
  // Taken by another account since the code was sent?
  if (await emailInUse(account.pendingSecondaryEmail, user.id)) {
    const t = await getTranslations("account.secondEmail");
    return { ok: false, error: t("inUse") };
  }
  // Conditional: the pending address can't have changed since the code was checked.
  try {
    await prisma.user.updateMany({
      where: { id: user.id, pendingSecondaryEmail: account.pendingSecondaryEmail },
      data: { secondaryEmail: account.pendingSecondaryEmail, pendingSecondaryEmail: null },
    });
  } catch (error) {
    // Another account claimed it at the same moment (secondaryEmail is unique).
    if ((error as { code?: string }).code === "P2002") {
      const t = await getTranslations("account.secondEmail");
      return { ok: false, error: t("inUse") };
    }
    throw error;
  }
  revalidatePath(SECOND_EMAIL_PATH);
  return { ok: true };
}

/** Drops the address waiting for its code (the confirmed one stays). */
export async function cancelSecondaryEmail(): Promise<ActionResult> {
  const user = await requireUser();
  await prisma.user.update({ where: { id: user.id }, data: { pendingSecondaryEmail: null } });
  revalidatePath(SECOND_EMAIL_PATH);
  return { ok: true };
}

/** Stops emails going to the confirmed second address. */
export async function removeSecondaryEmail(): Promise<ActionResult> {
  const user = await requireUser();
  await prisma.user.update({ where: { id: user.id }, data: { secondaryEmail: null } });
  revalidatePath(SECOND_EMAIL_PATH);
  return { ok: true };
}
