// The built-in languages, each named in its own language — the site's
// language switcher and the admin's "Email language" choice.
export const LANGUAGE_LABELS: Record<string, { code: string; name: string }> = {
  en: { code: "EN", name: "English" },
  es: { code: "ES", name: "Español" },
  fr: { code: "FR", name: "Français" },
  de: { code: "DE", name: "Deutsch" },
  pt: { code: "PT", name: "Português" },
  si: { code: "SI", name: "සිංහල" },
  ta: { code: "TA", name: "தமிழ்" },
};

/** A built-in language code from a form, or English. */
export function parseEmailLocale(value: unknown): string {
  return typeof value === "string" && Object.hasOwn(LANGUAGE_LABELS, value) ? value : "en";
}
