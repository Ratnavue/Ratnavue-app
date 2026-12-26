import { describe, it, expect } from "vitest";
import { SUPPLIER_SPECIALTIES, parseSpecialties, specialtiesMatch, suggestSpecialties } from "@/lib/supplier-specialties";
import { supplierSchema } from "@/lib/validation/trade";

describe("supplier specialities", () => {
  it("has no repeated ready-made tags", () => {
    expect(new Set(SUPPLIER_SPECIALTIES.map((t) => t.toLowerCase())).size).toBe(SUPPLIER_SPECIALTIES.length);
  });

  it("tidies tags from a form, dropping blanks and repeats", () => {
    expect(parseSpecialties("Blue sapphire\n  spinel  \n\nblue SAPPHIRE\nUnheated   sapphires")).toEqual(["Blue sapphire", "spinel", "Unheated sapphires"]);
    expect(parseSpecialties(undefined)).toEqual([]);
  });

  it("suggests tags starting with the text first, then any word, skipping chosen ones", () => {
    const known = ["Sapphires", "Blue sapphire", "Spinel", "Unheated sapphires", "Star sapphire"];
    expect(suggestSpecialties("sap", [], known)).toEqual(["Sapphires", "Blue sapphire", "Unheated sapphires", "Star sapphire"]);
    expect(suggestSpecialties("sap", ["Sapphires"], known)).not.toContain("Sapphires");
    expect(suggestSpecialties("unh", [], known)).toEqual(["Unheated sapphires"]);
    expect(suggestSpecialties("", [], known, 2)).toEqual(["Sapphires", "Blue sapphire"]);
  });

  it("matches part of a tag in a search", () => {
    expect(specialtiesMatch(["Blue sapphire"], "sapph")).toBe(true);
    expect(specialtiesMatch(["Spinel"], "ruby")).toBe(false);
  });

  it("leaves a supplier's tags alone when a form doesn't send them", () => {
    expect(supplierSchema.parse({ name: "Ziyad" }).specialties).toBeUndefined();
    expect(supplierSchema.parse({ name: "Ziyad", specialties: "Spinel" }).specialties).toEqual(["Spinel"]);
  });
});
