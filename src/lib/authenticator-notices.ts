import { prisma } from "@/lib/prisma";
import { accountRecipients, sendEmail, SUPPORT_EMAIL } from "@/lib/email";
import { backupCodesLowEmail } from "@/lib/email-templates";
import { emailTranslator } from "@/lib/email-i18n";

/** At or below this many backup codes, the account is warned (lib/authenticator.ts). */
export const LOW_BACKUP_CODES = 2;

/**
 * After a backup code signed an account in: if that left exactly
 * LOW_BACKUP_CODES, email them to make new ones. Codes only ever go down one
 * at a time from a fresh set of 10, so each set is warned about once; the
 * security page keeps showing the warning from then on. Best effort: a mail
 * problem never stands in the way of signing in.
 */
export async function warnIfBackupCodesLow(userId: string): Promise<boolean> {
  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, secondaryEmail: true, locale: true, totpBackupCodes: true } });
    if (!user || user.totpBackupCodes.length !== LOW_BACKUP_CODES) return false;
    const appUrl = process.env.AUTH_URL ?? "http://localhost:3000";
    const content = backupCodesLowEmail({ remaining: user.totpBackupCodes.length, securityUrl: `${appUrl}/account/change-password` }, await emailTranslator(user.locale ?? "en"));
    const result = await sendEmail({ to: accountRecipients(user), ...content, replyTo: SUPPORT_EMAIL });
    if (!result.ok) console.warn(`Backup-codes-low email not sent: ${result.error}`);
    return result.ok;
  } catch (error) {
    console.warn("Backup-codes-low email failed:", error);
    return false;
  }
}
