import { applyOverrides, getTranslationOverrides, type Messages } from "@/lib/translations";

// The messages for one language: English underneath, then the shipped
// messages/{locale}.json (a built-in language), then the admin's own edits
// from /admin/translations. Shared by page requests (i18n/request.ts) and
// emails, which are written outside any request in the recipient's
// language (lib/email-i18n.ts).
export const BUILT_IN_LOCALES = ["en", "es", "fr", "de", "pt", "si", "ta"] as const;

// English underneath every locale: a key that hasn't been translated yet
// renders its English text instead of a raw "checkout.placeOrder" key (or
// throwing), so a locale can ship with partial coverage and fill in over
// time.
export function mergeMessages(base: Messages, overrides: Messages): Messages {
  const merged: Messages = { ...base };
  for (const [key, value] of Object.entries(overrides)) {
    const existing = merged[key];
    merged[key] =
      typeof value === "object" && typeof existing === "object" ? mergeMessages(existing, value) : value;
  }
  return merged;
}

export async function loadMessages(locale: string): Promise<Messages> {
  const english = (await import("../../messages/en.json")).default as Messages;
  const isBuiltIn = (BUILT_IN_LOCALES as readonly string[]).includes(locale);
  // A custom (admin-added) locale has no shipped messages/{locale}.json —
  // it starts from English and is filled in entirely through
  // TranslationOverride rows below, same mechanism as the built-in ones use
  // to fill gaps, just with nothing else underneath it.
  const localized = locale === "en" || !isBuiltIn ? english : mergeMessages(english, (await import(`../../messages/${locale}.json`)).default as Messages);
  // Admin-editable overlay on top of the shipped JSON catalogs — see
  // lib/translations.ts. Applies to English too, so an admin can tweak
  // base copy without a deploy, not just non-English locales.
  const overrides = await getTranslationOverrides(locale);
  return Object.keys(overrides).length === 0 ? localized : applyOverrides(localized, overrides);
}
