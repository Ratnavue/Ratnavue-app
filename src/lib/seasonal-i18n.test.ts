import { describe, expect, it } from "vitest";
import { localizedTheme, localizedThemeName, type ThemeTranslator } from "@/lib/seasonal-i18n";
import { SEASONAL_THEMES, themeName } from "@/lib/seasonal-themes";

function translator(messages: Record<string, string>): ThemeTranslator {
  const t = ((key: string) => messages[key] ?? key) as ThemeTranslator;
  t.has = (key: string) => key in messages;
  return t;
}

const def = SEASONAL_THEMES.christmas.copy;
const si = translator({
  "christmas.name": "නත්තල",
  "christmas.kicker": "K-si",
  "christmas.heading": "H-si",
  "christmas.body": "B-si",
  "christmas.cta": "C-si",
});

describe("localizedTheme", () => {
  it("translates the predefined copy", () => {
    expect(localizedTheme("christmas", def, si)).toEqual({ name: "නත්තල", kicker: "K-si", heading: "H-si", body: "B-si", ctaLabel: "C-si" });
  });

  it("keeps an admin's own wording as typed", () => {
    const edited = { ...def, heading: "Our own heading" };
    const out = localizedTheme("christmas", edited, si);
    expect(out.heading).toBe("Our own heading");
    expect(out.kicker).toBe("K-si");
  });

  it("falls back to the saved copy when there is no translation", () => {
    expect(localizedTheme("christmas", def, translator({}))).toEqual({ name: themeName(SEASONAL_THEMES.christmas), ...def });
  });
});

describe("localizedThemeName", () => {
  it("uses the translation, else the English name, else the key", () => {
    expect(localizedThemeName("christmas", si)).toBe("නත්තල");
    expect(localizedThemeName("christmas", translator({}))).toBe(themeName(SEASONAL_THEMES.christmas));
    expect(localizedThemeName("nope", translator({}))).toBe("nope");
  });
});
