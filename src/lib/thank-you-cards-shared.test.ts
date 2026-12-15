import { describe, it, expect } from "vitest";
import {
  DEFAULT_TEMPLATE,
  SEASONAL_PRESETS,
  fillCardText,
  firstName,
  formatSeason,
  isMonthDay,
  monthDayOf,
  normalizeTemplate,
  pickTemplate,
  seasonContains,
  seasonLength,
} from "@/lib/thank-you-cards-shared";

describe("fillCardText", () => {
  it("fills the name, the piece and the business", () => {
    expect(fillCardText("Dear {name}, enjoy {piece} from {business}.", { name: "Amaya", items: ["Ruby Ring"], business: "Ratnavue" }))
      .toBe("Dear Amaya, enjoy your Ruby Ring from Ratnavue.");
  });

  it("speaks of several pieces together", () => {
    expect(fillCardText("{piece}", { name: "", items: ["Ring", "Pendant"], business: "R" })).toBe("your new pieces");
  });
});

describe("firstName", () => {
  it("takes the first word of a full name, and copes with none", () => {
    expect(firstName("  Amaya Perera ")).toBe("Amaya");
    expect(firstName(null)).toBe("");
  });
});

describe("normalizeTemplate", () => {
  it("fills missing fields and replaces unknown looks with the defaults", () => {
    const t = normalizeTemplate({ id: "t-1", name: "Old", theme: "neon" as never });
    expect(t).toMatchObject({ id: "t-1", name: "Old", theme: DEFAULT_TEMPLATE.theme, layout: DEFAULT_TEMPLATE.layout, message: DEFAULT_TEMPLATE.message });
  });
});

describe("seasons", () => {
  const t = (id: string, season: { from: string; to: string } | null) => ({ ...DEFAULT_TEMPLATE, id, name: id, season });
  const templates = [t("plain", null), t("december", { from: "12-01", to: "12-31" }), t("christmas", { from: "12-20", to: "12-26" }), t("new-year", { from: "12-27", to: "01-07" })];
  // Noon UTC is the same day in Sri Lanka.
  const on = (iso: string) => pickTemplate(templates, "plain", new Date(`${iso}T12:00:00Z`));

  it("uses the default outside every season", () => {
    expect(on("2026-06-10")).toEqual({ template: templates[0], seasonal: false });
  });

  it("picks the narrowest window that holds the day", () => {
    expect(on("2026-12-05").template.id).toBe("december");
    expect(on("2026-12-24").template.id).toBe("christmas");
  });

  it("handles windows that run over the new year", () => {
    expect(on("2026-12-30").template.id).toBe("new-year");
    expect(on("2027-01-03").template.id).toBe("new-year");
    expect(on("2027-01-08").seasonal).toBe(false);
  });

  it("reads the day in Sri Lanka time", () => {
    // 20:00 UTC on 31 Dec is already 1 Jan in Colombo.
    expect(monthDayOf(new Date("2026-12-31T20:00:00Z"))).toBe("01-01");
  });

  it("validates and measures windows", () => {
    expect(isMonthDay("02-29")).toBe(true);
    expect(isMonthDay("02-30")).toBe(false);
    expect(isMonthDay("13-01")).toBe(false);
    expect(seasonLength({ from: "12-27", to: "01-07" })).toBe(12);
    expect(seasonContains({ from: "12-27", to: "01-07" }, "06-01")).toBe(false);
    expect(formatSeason({ from: "12-01", to: "12-26" })).toBe("1 Dec – 26 Dec");
  });

  it("drops a broken stored season and unknown decorations", () => {
    const n = normalizeTemplate({ id: "x", season: { from: "99-99", to: "01-01" }, decoration: "glitter" as never });
    expect(n.season).toBeNull();
    expect(n.decoration).toBe("none");
  });

  it("ships valid seasonal presets", () => {
    for (const p of SEASONAL_PRESETS) {
      expect(isMonthDay(p.template.season!.from) && isMonthDay(p.template.season!.to)).toBe(true);
      expect(p.template.message.length).toBeLessThanOrEqual(500);
    }
  });
});
