import { getRequestConfig } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { loadMessages } from "@/lib/i18n-load";
import { getActiveCustomLocales } from "@/lib/locales";

// Deliberately no `[locale]` URL segment (see the multi-language plan) —
// the whole existing route tree, middleware.ts's scoped matcher, and
// sitemap.ts all stay untouched. Locale lives in a cookie instead, read
// here per request, same as any other per-request preference this app
// reads via next/headers.
//
// This is the built-in list — each ships its own messages/{locale}.json
// file. An admin can add further languages at runtime (lib/locales.ts,
// /admin/translations) with no such file: those are validated against the
// live Locale table instead, which is why AppLocale is a plain string, not
// a literal union of just these 7 — a value this type accepts isn't
// necessarily one of them.
export const SUPPORTED_LOCALES = ["en", "es", "fr", "de", "pt", "si", "ta"] as const;
export type AppLocale = string;
export const DEFAULT_LOCALE: AppLocale = "en";
export const LOCALE_COOKIE = "NEXT_LOCALE";

function isSupportedLocale(value: string | undefined, customCodes: readonly string[]): value is AppLocale {
  return !!value && ((SUPPORTED_LOCALES as readonly string[]).includes(value) || customCodes.includes(value));
}

// A returning visitor's explicit choice (the cookie, set by the
// LocaleSwitcher) always wins. A first-time visitor gets their browser's
// own language preference, which is only ever a light nudge — nothing
// here should ever silently show a customer a page they can't switch out
// of, so falling back to English for anything unsupported/unparseable is
// always safe.
function resolveLocale(cookieValue: string | undefined, acceptLanguage: string | null, customCodes: readonly string[]): AppLocale {
  if (isSupportedLocale(cookieValue, customCodes)) return cookieValue;
  const preferred = acceptLanguage
    ?.split(",")[0]
    ?.split("-")[0]
    ?.trim()
    .toLowerCase();
  if (isSupportedLocale(preferred, customCodes)) return preferred;
  return DEFAULT_LOCALE;
}

export default getRequestConfig(async () => {
  const [cookieStore, headerStore, customLocales] = await Promise.all([cookies(), headers(), getActiveCustomLocales()]);
  const customCodes = customLocales.map((l) => l.code);
  const locale = resolveLocale(cookieStore.get(LOCALE_COOKIE)?.value, headerStore.get("accept-language"), customCodes);
  return { locale, messages: await loadMessages(locale) };
});
