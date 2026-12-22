import { createTranslator } from "next-intl";
import { getLocale } from "next-intl/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { loadMessages } from "@/lib/i18n-load";
import type { Messages } from "@/lib/translations";
import { LOCALE_COOKIE } from "@/i18n/request";

// Emails in the recipient's language. The wording lives in messages/*.json
// under "emails" (and can be edited per language at /admin/translations,
// like the rest of the site). The language is the one the customer uses
// the site in, remembered on their account (User.locale) or guest sign-up.
// The shop's own alerts (lib/staff-alerts.ts) stay in English.

export type EmailValue = string | number | { t: string };
/** A translator scoped to "emails". A value given as { t: key } is itself
 * translated first (a status name inside a sentence, say). */
export type EmailT = (key: string, values?: Record<string, EmailValue>) => string;

export async function emailTranslator(locale?: string | null): Promise<EmailT> {
  const lang = locale?.trim() || "en";
  let messages: Messages;
  try {
    messages = await loadMessages(lang);
  } catch (error) {
    // The admin's overrides come from the database; without them the
    // shipped wording still goes out.
    console.warn(`Email messages for "${lang}" could not be loaded:`, error);
    messages = (await import("../../messages/en.json")).default as Messages;
  }
  const translate = createTranslator({ locale: lang, messages, namespace: "emails" }) as unknown as (key: string, values?: Record<string, string | number>) => string;
  const t: EmailT = (key, values) => {
    if (!values) return translate(key);
    const resolved = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, typeof value === "object" ? translate(value.t) : value]));
    return translate(key, resolved);
  };
  return t;
}

/** A translator for an account's own language. */
export async function emailTranslatorForUser(userId: string): Promise<EmailT> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { locale: true } });
  return emailTranslator(user?.locale);
}

/** The language of the page visit this runs in: the visitor's choice, or
 * their browser's language (i18n/request.ts). Null outside a visit. */
export async function requestLocale(): Promise<string | null> {
  try {
    return await getLocale();
  } catch {
    try {
      return (await cookies()).get(LOCALE_COOKIE)?.value ?? null;
    } catch {
      return null;
    }
  }
}

/** Saves the visitor's current site language on their account, so later
 * emails use it. Best-effort, and only writes when it changed. */
export async function rememberLocale(userId: string): Promise<void> {
  const locale = await requestLocale();
  if (!locale) return;
  try {
    await prisma.user.updateMany({ where: { id: userId, OR: [{ locale: null }, { locale: { not: locale } }] }, data: { locale } });
  } catch (error) {
    console.warn("Could not save the account's language:", error);
  }
}
