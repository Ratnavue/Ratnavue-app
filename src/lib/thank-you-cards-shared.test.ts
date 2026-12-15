import { describe, it, expect } from "vitest";
import { DEFAULT_TEMPLATE, fillCardText, firstName, normalizeTemplate } from "@/lib/thank-you-cards-shared";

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
