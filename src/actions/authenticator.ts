"use server";

import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireUser } from "@/lib/rbac";
import { checkRateLimit } from "@/lib/rate-limit";
import { authErrors } from "@/lib/auth-messages";
import { accountRecipients, sendEmail, SUPPORT_EMAIL } from "@/lib/email";
import { authenticatorChangedEmail } from "@/lib/email-templates";
import { emailTranslator } from "@/lib/email-i18n";
import {
  consumeAuthenticatorCode,
  decryptSecret,
  encryptSecret,
  groupSecret,
  hashBackupCode,
  matchCode,
  newBackupCodes,
  newSecret,
  otpauthUrl,
} from "@/lib/authenticator";
import type { ActionResult } from "./auth";

// Setting up sign-in with an authenticator app, from the account's security
// page (lib/authenticator.ts). Each step that changes it asks for the
// password, so a session left open can't quietly turn it off or read new
// backup codes; turning it off also wants a code from the app (or a backup
// code). The account is emailed whenever it's turned on or off.

const SECURITY_PATH = "/account/change-password";

type Fail = { ok: false; error: string };

async function checkPassword(userId: string, password: string): Promise<Fail | null> {
  const e = await authErrors();
  const limit = await checkRateLimit(`two-factor:${userId}`, { limit: 5, windowSeconds: 15 * 60 });
  if (!limit.allowed) return { ok: false, error: e.t("tooManyPasswordTries") };
  const account = await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  if (!account?.passwordHash) return { ok: false, error: e.t("googleTwoStep") };
  if (!password || !(await bcrypt.compare(password, account.passwordHash))) return { ok: false, error: e.t("passwordWrong") };
  return null;
}

async function notify(userId: string, on: boolean, byShop = false) {
  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, secondaryEmail: true, locale: true } });
    if (!user) return;
    const appUrl = process.env.AUTH_URL ?? "http://localhost:3000";
    const content = authenticatorChangedEmail({ on, byShop, securityUrl: `${appUrl}${SECURITY_PATH}` }, await emailTranslator(user.locale ?? "en"));
    const result = await sendEmail({ to: accountRecipients(user), ...content, replyTo: SUPPORT_EMAIL });
    if (!result.ok) console.warn(`Authenticator email not sent: ${result.error}`);
  } catch (error) {
    // The change itself stands; only the notice is lost.
    console.warn("Authenticator email failed:", error);
  }
}

/** Step 1: a new secret for the app to scan, held until a code confirms it. */
export async function startAuthenticatorSetup(password: string): Promise<{ ok: true; qr: string; secret: string } | Fail> {
  const user = await requireUser();
  const failed = await checkPassword(user.id, password);
  if (failed) return failed;
  const account = await prisma.user.findUnique({ where: { id: user.id }, select: { email: true, totpEnabledAt: true } });
  if (!account) return { ok: false, error: (await authErrors()).t("invalidRequest") };
  if (account.totpEnabledAt) return { ok: false, error: (await authErrors()).t("authenticatorAlreadyOn") };

  const secret = newSecret();
  await prisma.user.update({ where: { id: user.id }, data: { totpPendingSecret: encryptSecret(secret) } });
  // Drawn here, not by an outside service: the secret never leaves the site.
  const qr = await QRCode.toDataURL(otpauthUrl(secret, account.email), { margin: 1, width: 220 });
  return { ok: true, qr, secret: groupSecret(secret) };
}

/** Step 2: a code from the app proves it scanned the secret; it's on, and here are the backup codes (shown once). */
export async function confirmAuthenticatorSetup(code: string): Promise<{ ok: true; backupCodes: string[] } | Fail> {
  const user = await requireUser();
  const e = await authErrors();
  const limit = await checkRateLimit(`totp-setup:${user.id}`, { limit: 10, windowSeconds: 15 * 60 });
  if (!limit.allowed) return { ok: false, error: e.t("tooManyCodeTries") };
  const account = await prisma.user.findUnique({ where: { id: user.id }, select: { totpPendingSecret: true, totpEnabledAt: true } });
  if (account?.totpEnabledAt) return { ok: false, error: e.t("authenticatorAlreadyOn") };
  const secret = account?.totpPendingSecret ? decryptSecret(account.totpPendingSecret) : null;
  if (!secret) return { ok: false, error: e.t("timedOut") };
  const step = matchCode(secret, code);
  if (step == null) return { ok: false, error: e.t("authenticatorWrong") };

  const backupCodes = newBackupCodes();
  const saved = await prisma.user.updateMany({
    where: { id: user.id, totpEnabledAt: null, totpPendingSecret: account!.totpPendingSecret },
    data: {
      totpSecret: account!.totpPendingSecret,
      totpPendingSecret: null,
      totpEnabledAt: new Date(),
      totpLastStep: step,
      totpBackupCodes: backupCodes.map((c) => hashBackupCode(user.id, c)),
    },
  });
  if (saved.count !== 1) return { ok: false, error: e.t("timedOut") };
  await notify(user.id, true);
  revalidatePath(SECURITY_PATH);
  return { ok: true, backupCodes };
}

/** Turns it off: the password, and a code from the app or a backup code. */
export async function turnOffAuthenticator(password: string, code: string): Promise<ActionResult> {
  const user = await requireUser();
  const failed = await checkPassword(user.id, password);
  if (failed) return failed;
  const e = await authErrors();
  const result = await consumeAuthenticatorCode(user.id, code);
  if (result === "wrong") return { ok: false, error: e.t("authenticatorWrong") };
  await clearAuthenticator(user.id);
  if (result !== "off") await notify(user.id, false);
  revalidatePath(SECURITY_PATH);
  return { ok: true };
}

/** A fresh set of backup codes, the old ones no longer working: the password and a code from the app. */
export async function renewBackupCodes(password: string, code: string): Promise<{ ok: true; backupCodes: string[] } | Fail> {
  const user = await requireUser();
  const failed = await checkPassword(user.id, password);
  if (failed) return failed;
  const e = await authErrors();
  const result = await consumeAuthenticatorCode(user.id, code);
  if (result === "off") return { ok: false, error: e.t("invalidRequest") };
  if (result === "wrong") return { ok: false, error: e.t("authenticatorWrong") };
  const backupCodes = newBackupCodes();
  await prisma.user.update({ where: { id: user.id }, data: { totpBackupCodes: backupCodes.map((c) => hashBackupCode(user.id, c)) } });
  revalidatePath(SECURITY_PATH);
  return { ok: true, backupCodes };
}

/** Drops a setup that was started but never confirmed. */
export async function cancelAuthenticatorSetup(): Promise<ActionResult> {
  const user = await requireUser();
  await prisma.user.updateMany({ where: { id: user.id, totpEnabledAt: null }, data: { totpPendingSecret: null } });
  return { ok: true };
}

function clearAuthenticator(userId: string) {
  return prisma.user.update({
    where: { id: userId },
    data: { totpSecret: null, totpPendingSecret: null, totpEnabledAt: null, totpLastStep: null, totpBackupCodes: [] },
  });
}

/** Admin: turns it off for someone who lost their phone and their backup
 * codes. They sign in with their password alone again and are emailed
 * about it. Not for the admin's own account: that's done from their own
 * security page, with a code. */
export async function adminTurnOffAuthenticator(userId: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (admin.id === userId) return { ok: false, error: "Turn off your own authenticator from your account's security page." };
  const target = await prisma.user.findUnique({ where: { id: userId }, select: { totpEnabledAt: true } });
  if (!target) return { ok: false, error: "User not found." };
  if (!target.totpEnabledAt) return { ok: false, error: "This account has no authenticator app set up." };
  await clearAuthenticator(userId);
  await notify(userId, false, true);
  revalidatePath("/admin/staff");
  revalidatePath(`/admin/customers/${userId}`);
  return { ok: true };
}
