import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/test/prisma-mock";
import * as actions from "@/actions/site-looks";
import { auth } from "@/lib/auth";
import { getSeasonalContent } from "@/lib/page-content";
import { SEASONAL_THEMES, SEASONAL_THEME_KEYS, nextDates } from "@/lib/seasonal-themes";
import { ACCENTS, DECORATIONS, EFFECTS } from "@/lib/site-effects";
import { getSiteLooks } from "@/lib/site-looks";
import { activeLook, effectsOnPage, lookStatus, type SiteLook } from "@/lib/site-looks-shared";
import { STAFF_AREAS, staffCanAccessPath } from "@/lib/staff-permissions";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
const signIn = (role: string) => vi.mocked(auth).mockResolvedValue({ user: { id: "u1", role, staffMarketScope: "both", staffPermissions: [...STAFF_AREAS] } } as never);

const look = (id: string, patch: Partial<SiteLook> = {}): SiteLook => ({
  id, name: id, enabled: true, from: null, to: null, effects: ["snow"], amount: "some", speed: "normal", size: "normal", strength: "normal",
  pages: "all", plays: "always", onPhones: true, decoration: null, accent: null, tintChrome: false, greeting: null, greetingLink: true, ...patch,
});
const saved = (looks: unknown[]) => prismaMock.pageContent.findUnique.mockResolvedValue({ data: { looks } } as never);
const written = () => prismaMock.pageContent.upsert.mock.calls.at(-1)![0];

beforeEach(() => {
  signIn("ADMIN");
  saved([]);
});

describe("which look shows", () => {
  const always = look("always");
  const xmas = look("xmas", { from: "2026-12-01", to: "2026-12-26" });
  const looks = [xmas, always, look("off", { enabled: false, from: "2026-12-05" })];

  it("is the one that started last, on its days only", () => {
    expect(activeLook(looks, "2026-11-30")?.id).toBe("always");
    expect(activeLook(looks, "2026-12-01")?.id).toBe("xmas");
    expect(activeLook(looks, "2026-12-26")?.id).toBe("xmas");
    expect(activeLook(looks, "2026-12-27")?.id).toBe("always");
    expect(activeLook([], "2026-12-01")).toBeNull();
  });

  it("says where each one stands", () => {
    expect(looks.map((l) => lookStatus(l, looks, "2026-12-07"))).toEqual(["showing", "waiting", "off"]);
    expect(lookStatus(xmas, looks, "2026-11-01")).toBe("scheduled");
    expect(lookStatus(xmas, looks, "2027-01-01")).toBe("ended");
  });

  it("keeps effects away from checkout and accounts", () => {
    expect(["/", "/gems", "/gems/blue-1", "/about"].every((p) => effectsOnPage(always, p))).toBe(true);
    expect(["/checkout", "/account/orders", "/promotions", "/admin"].some((p) => effectsOnPage(always, p))).toBe(false);
    expect(effectsOnPage({ pages: "home" }, "/gems")).toBe(false);
    expect(effectsOnPage({ pages: "home" }, "/")).toBe(true);
  });
});

describe("saving looks", () => {
  it.each(["STAFF", "CUSTOMER"])("is closed to a %s", async (role) => {
    signIn(role);
    for (const action of Object.values(actions) as ((...args: unknown[]) => Promise<unknown>)[]) await expect(action("intl", "x", {}), action.name).rejects.toThrow("FORBIDDEN");
    expect(staffCanAccessPath([...STAFF_AREAS], "/admin/site-looks")).toBe(false);
  });

  it("adds to the chosen store only, and edits in place", async () => {
    const draft = look("x", { name: " Snow ", greeting: "", from: "" as never });
    expect(await actions.saveSiteLook("lk", null, draft)).toEqual({ ok: true });
    expect(written()).toMatchObject({ where: { page: "lk:site-looks" }, create: { data: { looks: [{ name: "Snow", greeting: null, from: null, effects: ["snow"] }] } } });

    saved([look("a"), look("b")]);
    await actions.saveSiteLook("intl", "b", { ...draft, name: "Changed" });
    expect(written()).toMatchObject({ where: { page: "site-looks" }, update: { data: { looks: [{ id: "a" }, { id: "b", name: "Changed" }] } } });
    await actions.setSiteLookEnabled("intl", "a", false);
    expect(written()).toMatchObject({ update: { data: { looks: [{ id: "a", enabled: false }, { id: "b", enabled: true }] } } });
    await actions.deleteSiteLook("intl", "a");
    expect(written()).toMatchObject({ update: { data: { looks: [{ id: "b" }] } } });
  });

  it.each([["intl", "site-looks", "lk", "lk:site-looks"], ["lk", "lk:site-looks", "intl", "site-looks"]] as const)("copies from %s to the other store", async (from, fromPage, to, toPage) => {
    const stores: Record<string, SiteLook[]> = { [fromPage]: [look("w", { name: "Winter", from: "2026-12-01", enabled: false })], [toPage]: [look("a")] };
    prismaMock.pageContent.findUnique.mockImplementation(((q: { where: { page: string } }) => Promise.resolve({ data: { looks: stores[q.where.page] } })) as never);
    expect(await actions.copySiteLook(from, "w")).toEqual({ ok: true, redirectTo: `/admin/site-looks?market=${to}` });
    expect(prismaMock.pageContent.upsert).toHaveBeenCalledTimes(1);
    expect(written()).toMatchObject({ where: { page: toPage }, update: { data: { looks: [{ id: "a" }, { name: "Winter", from: "2026-12-01", enabled: false }] } } });
    expect((written().update.data as unknown as { looks: SiteLook[] }).looks[1].id).not.toBe("w");

    stores[toPage] = [look("b", { name: "winter" })];
    expect(await actions.copySiteLook(from, "w")).toMatchObject({ ok: false, error: expect.stringMatching(/already has/) });
    expect((await actions.copySiteLook(from, "gone")).ok).toBe(false);
    expect(prismaMock.pageContent.upsert).toHaveBeenCalledTimes(1);
  });

  it("refuses dates the wrong way round, unknown effects and an empty look", async () => {
    const save = (patch: object) => actions.saveSiteLook("intl", null, { ...look("x"), ...patch });
    expect(await save({ from: "2026-12-10", to: "2026-12-01" })).toMatchObject({ ok: false, error: expect.stringMatching(/last day/) });
    expect((await save({ effects: ["lava"] })).ok).toBe(false);
    expect((await save({ accent: "toString" })).ok).toBe(false);
    expect((await save({ effects: [] })).ok).toBe(false);
    expect(prismaMock.pageContent.upsert).not.toHaveBeenCalled();
  });

  it("keeps effects going for looks saved before that was a choice", async () => {
    saved([look("a", { plays: undefined }), look("b", { plays: "s20" })]);
    expect((await getSiteLooks("intl")).map((l) => l.plays)).toEqual(["always", "s20"]);
    expect((await actions.saveSiteLook("intl", null, { ...look("x"), plays: "s99" })).ok).toBe(false);
  });

  it("ignores saved choices that no longer exist", async () => {
    saved([look("a", { effects: ["gone", "snow"] as never, decoration: "gone" as never, accent: "gone" as never })]);
    expect(await getSiteLooks("intl")).toMatchObject([{ effects: ["snow"], decoration: null, accent: null }]);
  });
});

describe("seasonal themes", () => {
  it("keeps the first five, and copy saved for them", async () => {
    prismaMock.pageContent.findUnique.mockResolvedValue({ data: { activeTheme: "halloween", themes: { halloween: { heading: "Mine" } } } } as never);
    const content = await getSeasonalContent();
    expect(content.activeTheme).toBe("halloween");
    expect(content.themes.halloween).toEqual({ ...SEASONAL_THEMES.halloween.copy, heading: "Mine" });
    expect(Object.keys(content.themes)).toEqual(expect.arrayContaining(["spring", "summer", "autumn", "winter", "avurudu", "christmas", "lunarNewYear"]));
  });

  it("falls back when the saved theme is unknown", async () => {
    prismaMock.pageContent.findUnique.mockResolvedValue({ data: { activeTheme: "gone" } } as never);
    expect((await getSeasonalContent()).activeTheme).toBe("autumn");
  });

  it("all fit what can be saved", () => {
    for (const key of SEASONAL_THEME_KEYS) {
      const t = SEASONAL_THEMES[key];
      expect(t.effects.length, key).toBeLessThanOrEqual(2);
      expect(t.effects.every((e) => EFFECTS[e]) && !!DECORATIONS[t.decoration] && !!ACCENTS[t.accent], key).toBe(true);
      expect(t.greeting.length, key).toBeLessThanOrEqual(120);
      expect(t.copy.ctaLabel.length, key).toBeLessThanOrEqual(50);
    }
  });

  it("works out the next dates, across the year end too", () => {
    expect(nextDates(SEASONAL_THEMES.christmas, "2026-12-07")).toEqual({ from: "2026-12-01", to: "2026-12-26" });
    expect(nextDates(SEASONAL_THEMES.christmas, "2026-12-27")).toEqual({ from: "2027-12-01", to: "2027-12-26" });
    expect(nextDates(SEASONAL_THEMES.newYear, "2026-12-07")).toEqual({ from: "2026-12-27", to: "2027-01-05" });
    expect(nextDates(SEASONAL_THEMES.newYear, "2027-01-02")).toEqual({ from: "2026-12-27", to: "2027-01-05" });
    expect(nextDates(SEASONAL_THEMES.vesak, "2026-12-07")).toBeNull();
  });
});

describe("accent colours", () => {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  // Against the page, button and band colours in globals.css.
  it.each(Object.entries(ACCENTS))("%s is readable by day and night", (_, a) => {
    expect(contrast(a.deep, "#f8f5ef")).toBeGreaterThan(4.5); // links on the page
    expect(contrast(a.deep, "#f0e2c6")).toBeGreaterThan(4.5); // links on the champagne band
    expect(contrast(a.deep, "#f7f2e8")).toBeGreaterThan(4.5); // button text
    expect(contrast(a.gold, "#141b2d")).toBeGreaterThan(4.5); // dark text on highlights
    expect(contrast(a.night, "#131b2f")).toBeGreaterThan(4.5);
    expect(contrast(a.night, "#1a2340")).toBeGreaterThan(4.5);
  });
});
