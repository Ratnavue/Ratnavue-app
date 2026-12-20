import { SEASONAL_THEMES, themeName, type SeasonalThemeCopy, type SeasonalThemeKey } from "@/lib/seasonal-themes";

// Each theme's predefined name and copy are translated in messages/*.json
// under "seasonalThemes.<key>" (and can be overridden per language at
// /admin/translations). A field an admin has edited at /admin/promotions is
// shown exactly as they typed it, in every language: only the predefined
// text has translations. Pure.

/** The bit of a next-intl translator scoped to "seasonalThemes" this needs. */
export interface ThemeTranslator {
  (key: string): string;
  has(key: string): boolean;
}

export interface LocalizedTheme extends SeasonalThemeCopy {
  name: string;
}

export function localizedTheme(key: SeasonalThemeKey, saved: SeasonalThemeCopy, t: ThemeTranslator): LocalizedTheme {
  const def = SEASONAL_THEMES[key].copy;
  const field = (name: keyof SeasonalThemeCopy, msg: string) => (saved[name] === def[name] && t.has(`${key}.${msg}`) ? t(`${key}.${msg}`) : saved[name]);
  return {
    name: localizedThemeName(key, t),
    kicker: field("kicker", "kicker"),
    heading: field("heading", "heading"),
    body: field("body", "body"),
    ctaLabel: field("ctaLabel", "cta"),
  };
}

export function localizedThemeName(key: string, t: ThemeTranslator): string {
  if (t.has(`${key}.name`)) return t(`${key}.name`);
  const theme = SEASONAL_THEMES[key as SeasonalThemeKey];
  return theme ? themeName(theme) : key;
}
