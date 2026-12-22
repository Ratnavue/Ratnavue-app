"use server";

import { requireAdmin } from "@/lib/rbac";
import { emailProvider, sendEmail } from "@/lib/email";
import { notificationEmail } from "@/lib/email-templates";
import { emailTranslator } from "@/lib/email-i18n";
import { prisma } from "@/lib/prisma";
import { parseEmailLocale } from "@/lib/language-names";
import { getCommerceSettings } from "@/lib/commerce-settings";
import type { ActionResult } from "./auth";

/** Sends a test email to the signed-in admin's own address, so the mail
 * settings (Spacemail SMTP or Resend) can be checked without placing an
 * order or resetting a password. */
export async function sendTestEmail(): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin.email) return { ok: false, error: "Your account has no email address." };
  if (!emailProvider()) return { ok: false, error: "Email isn't set up yet: add SMTP_USER and SMTP_PASSWORD (your Spacemail mailbox) to the server's environment." };

  const base = process.env.AUTH_URL ?? "http://localhost:3000";
  const result = await sendEmail({
    to: admin.email,
    ...notificationEmail({
      subject: "Ratnavue test email",
      message: "Email is working. Password resets, order emails and account notifications will be sent from this address.",
      actionLabel: "Open the Admin Portal",
      actionUrl: `${base}/admin`,
    }, await emailTranslator("en")),
  });
  return result.ok ? { ok: true } : { ok: false, error: result.error ?? "Could not send the email." };
}

/** The language of the new-order and new-request alerts to the sales
 * inbox (lib/staff-alerts.ts). */
export async function setSalesAlertLocale(locale: string): Promise<ActionResult> {
  await requireAdmin();
  await getCommerceSettings(); // makes the settings row if it isn't there yet
  await prisma.commerceSettings.update({ where: { id: "singleton" }, data: { salesAlertLocale: parseEmailLocale(locale) } });
  return { ok: true };
}
