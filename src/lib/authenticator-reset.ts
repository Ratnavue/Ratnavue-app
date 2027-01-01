import { createTranslator } from "next-intl";
import { prisma } from "@/lib/prisma";
import { accountRecipients, sendEmail, SUPPORT_EMAIL } from "@/lib/email";
import { authenticatorChangedEmail } from "@/lib/email-templates";
import type { EmailT } from "@/lib/email-i18n";

// The emergency way back in when an account can't pass the authenticator
// step and no admin can turn it off from the site: above all the only admin
// locked out of their own account. Run from a computer holding the
// database password (scripts/authenticator-reset.mts, `npm run
// authenticator:reset -- <email>`), never from the website. It does what
// the admin's "Turn off authenticator" does (actions/authenticator.ts) and
// emails the account the same notice, so a reset nobody asked for is seen.
//
// It runs outside Next.js, so the email's wording comes straight from
// messages/*.json (lib/email-i18n needs a request): the admin's wording
// overrides from /admin/translations aren't applied to this one email.

const LOCALES = ["en", "de", "es", "fr", "pt", "si", "ta"] as const;

export type ResetOutcome =
  | { status: "notFound" }
  | { status: "alreadyOff"; user: ResetUser }
  | { status: "wouldReset"; user: ResetUser }
  | { status: "reset"; user: ResetUser; emailed: boolean };

export interface ResetUser {
  id: string;
  name: string | null;
  email: string;
  role: string;
  /** When the authenticator was turned on, or null. */
  since: Date | null;
  backupCodesLeft: number;
}

/** The account with this sign-in address, main or second, any case. */
async function findAccount(email: string) {
  const address = email.trim();
  if (!address) return null;
  return prisma.user.findFirst({
    where: { OR: [{ email: { equals: address, mode: "insensitive" } }, { secondaryEmail: { equals: address, mode: "insensitive" } }] },
    select: { id: true, name: true, email: true, secondaryEmail: true, role: true, locale: true, totpEnabledAt: true, totpBackupCodes: true },
  });
}

async function translatorFor(locale: string | null): Promise<EmailT> {
  const lang = (LOCALES as readonly string[]).includes(locale ?? "") ? (locale as string) : "en";
  const messages = (await import(`../../messages/${lang}.json`)).default;
  const t = createTranslator({ locale: lang, messages, namespace: "emails" }) as unknown as (key: string, values?: Record<string, string | number>) => string;
  return (key, values) => t(key, values as Record<string, string | number> | undefined);
}

/**
 * Looks the account up and, with `apply`, turns its authenticator off:
 * the secret, any setup in progress and the backup codes are cleared, so it
 * signs in with its password alone until set up again. Without `apply` it
 * only reports what it would do.
 */
export async function emergencyResetAuthenticator(email: string, options: { apply: boolean }): Promise<ResetOutcome> {
  const account = await findAccount(email);
  if (!account) return { status: "notFound" };
  const user: ResetUser = {
    id: account.id,
    name: account.name,
    email: account.email,
    role: account.role,
    since: account.totpEnabledAt,
    backupCodesLeft: account.totpBackupCodes.length,
  };
  if (!account.totpEnabledAt) return { status: "alreadyOff", user };
  if (!options.apply) return { status: "wouldReset", user };

  await prisma.user.update({
    where: { id: account.id },
    data: { totpSecret: null, totpPendingSecret: null, totpEnabledAt: null, totpLastStep: null, totpBackupCodes: [] },
  });

  let emailed = false;
  try {
    const appUrl = process.env.AUTH_URL ?? "http://localhost:3000";
    const content = authenticatorChangedEmail({ on: false, byShop: true, securityUrl: `${appUrl}/account/change-password` }, await translatorFor(account.locale));
    const result = await sendEmail({ to: accountRecipients(account), ...content, replyTo: SUPPORT_EMAIL });
    emailed = result.ok;
  } catch {
    // The reset stands; the script says the notice didn't go.
  }
  return { status: "reset", user, emailed };
}
