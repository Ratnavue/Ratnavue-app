import { describe, expect, it } from "vitest";
import { RING_SIZES, ringSizeDiameter, ringSizeLabel } from "./ring-sizes";

describe("ring sizes", () => {
  it("gives each size in the chart its inside diameter, matching its circumference", () => {
    expect(RING_SIZES.find((r) => r.us === "7")).toMatchObject({ diameterMm: 17.3, circumferenceMm: 54.4 });
    expect(RING_SIZES.find((r) => r.us === "4")).toMatchObject({ diameterMm: 14.9, circumferenceMm: 46.8 });
    for (const r of RING_SIZES) expect(Math.abs(r.diameterMm * Math.PI - r.circumferenceMm)).toBeLessThan(0.2);
  });

  it("reads the ways a size is typed, and leaves the rest alone", () => {
    expect(["7", "US 7", "us7", "7 US", " 7 "].map(ringSizeDiameter)).toEqual([17.3, 17.3, 17.3, 17.3, 17.3]);
    expect(ringSizeDiameter("7.5")).toBe(17.7);
    expect(ringSizeDiameter("7½")).toBe(17.7);
    expect(["Adjustable", "", null, "N½", "54", "7-8"].map(ringSizeDiameter)).toEqual([null, null, null, null, null, null]);
    expect(ringSizeLabel("US 7")).toBe("US 7 (17.3 mm)");
    expect(ringSizeLabel("Adjustable")).toBe("Adjustable");
  });
});
