import { describe, it, expect } from "vitest";
import { jpegPdf, planExport, withPngDpi } from "@/lib/card-export";

const SIDE_BOX = { width: 46, height: 89 };
const FULL_BOX = { width: 92, height: 105 };

describe("planExport", () => {
  it("never goes under 300 dpi on the chosen paper", () => {
    const plan = planExport("a4", null, null);
    expect(plan.dpi).toBeGreaterThanOrEqual(299);
    expect(plan.widthPx).toBeGreaterThanOrEqual(3500); // 297 mm at 300 dpi = 3508 px
  });

  it("grows to keep a large photo at its own resolution", () => {
    // A 4000 × 3000 original filling the 92 mm photo area: kept 1:1, the card comes out wider still.
    const plan = planExport("a6", { width: 4000, height: 3000 }, FULL_BOX);
    expect(plan.widthPx).toBeGreaterThanOrEqual(4200);
    expect(plan.photoDpi).toBeGreaterThan(600);
    expect(plan.capped).toBe(false);
  });

  it("caps at the browser's canvas limit and says so", () => {
    const plan = planExport("a6", { width: 12000, height: 24000 }, SIDE_BOX);
    expect(plan.widthPx).toBeLessThanOrEqual(10000);
    expect(plan.capped).toBe(true);
  });

  it("reports a photo too small for the paper", () => {
    const plan = planExport("a4", { width: 1600, height: 1135 }, FULL_BOX);
    expect(plan.photoDpi).toBeLessThan(300);
  });
});

describe("withPngDpi", () => {
  it("puts a valid pHYs chunk straight after IHDR", () => {
    const fakePng = new Uint8Array(33 + 12); // signature + IHDR, then an IEND-sized tail
    const out = withPngDpi(fakePng, 300);
    expect(out.length).toBe(fakePng.length + 21);
    expect(new TextDecoder().decode(out.subarray(37, 41))).toBe("pHYs");
    const view = new DataView(out.buffer, out.byteOffset);
    expect(view.getUint32(41)).toBe(Math.round(300 / 0.0254)); // pixels per metre
  });
});

describe("jpegPdf", () => {
  it("writes one page of the paper's size whose xref points at each object", () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]);
    const pdf = jpegPdf(jpeg, 1000, 709, 148, 105);
    const text = new TextDecoder("latin1").decode(pdf);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("/MediaBox [0 0 419.528 297.638]");
    expect(text).toContain("/Width 1000 /Height 709");
    const startxref = Number(text.match(/startxref\n(\d+)/)![1]);
    expect(text.slice(startxref, startxref + 4)).toBe("xref");
    const offsets = [...text.slice(startxref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    expect(offsets).toHaveLength(5);
    offsets.forEach((o, i) => expect(text.slice(o, o + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`));
  });
});
