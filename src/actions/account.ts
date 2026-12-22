"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { changePasswordSchema } from "@/lib/validation/auth";
import { requireUser } from "@/lib/rbac";
import { checkRateLimit } from "@/lib/rate-limit";
import { grantSessionCarry } from "@/lib/session-carry";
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

  const parsed = changePasswordSchema.safeParse({
    currentPassword: String(formData.get("currentPassword") ?? ""),
    newPassword: String(formData.get("newPassword") ?? ""),
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the details you entered." };
  const { currentPassword, newPassword } = parsed.data;

  // Guessing the current password from a hijacked session is slowed down.
  const limit = await checkRateLimit(`change-password:${session.user.id}`, { limit: 5, windowSeconds: 15 * 60 });
  if (!limit.allowed) return { ok: false, error: "Too many attempts. Try again in 15 minutes." };

  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { passwordHash: true } });
  // No passwordHash: a Google-only account has nothing to change here.
  if (!user?.passwordHash) return { ok: false, error: "This account doesn't have a password to change." };

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) return { ok: false, error: "Current password is incorrect." };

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
  const limit = await checkRateLimit(`two-factor:${user.id}`, { limit: 5, windowSeconds: 15 * 60 });
  if (!limit.allowed) return { ok: false, error: "Too many attempts. Try again in 15 minutes." };
  const account = await prisma.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  if (!account?.passwordHash) return { ok: false, error: "Your account signs in with Google, which has its own two-step sign-in." };
  if (!(await bcrypt.compare(password, account.passwordHash))) return { ok: false, error: "That password isn't right." };
  await prisma.user.update({ where: { id: user.id }, data: { twoFactorEmail: enabled } });
  revalidatePath("/account/change-password");
  return { ok: true };
}
