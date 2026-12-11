import { describe, expect, it } from "vitest";
import { jewelrySchema } from "./catalog";

const base = { name: "Sapphire ring", pieceType: "RING", metalType: "WHITE_GOLD", market: "intl" };

describe("jewelrySchema plating", () => {
  it("accepts each plating, or none", () => {
    for (const plating of ["RHODIUM", "BLACK_RHODIUM", "YELLOW_GOLD", "ROSE_GOLD", ""]) {
      const r = jewelrySchema.safeParse({ ...base, plating });
      expect(r.success, plating).toBe(true);
    }
    expect(jewelrySchema.safeParse(base).success).toBe(true);
  });

  it("rejects an unknown plating", () => {
    expect(jewelrySchema.safeParse({ ...base, plating: "CHROME" }).success).toBe(false);
  });
});
