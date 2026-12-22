import { describe, expect, it } from "vitest";
import { isHttpUrl, safeHref } from "@/lib/safe-url";
import { shipOrderSchema, codDeliveryDetailsSchema } from "@/lib/validation/orders";
import { secretMatches } from "@/lib/secure-compare";

const scripts = ["javascript:alert(1)", "JavaScript:alert(1)", " javascript:alert(1)", "javascript://x.com/%0aalert(1)", "data:text/html,<b>x</b>", "vbscript:x"];

describe("links people type in", () => {
  it("only web addresses and paths on this site are clickable", () => {
    expect(safeHref("https://track.example.com/123")).toBe("https://track.example.com/123");
    expect(safeHref("http://example.com")).toBe("http://example.com");
    expect(safeHref("/media/abc.pdf")).toBe("/media/abc.pdf");
    for (const bad of [...scripts, "//evil.com", "/\\evil.com", "", null, undefined]) expect(safeHref(bad)).toBeUndefined();
  });

  it("forms refuse script and data addresses for tracking links", () => {
    for (const bad of scripts) {
      expect(isHttpUrl(bad.trim())).toBe(false);
      expect(shipOrderSchema.safeParse({ carrier: "DHL", trackingNumber: "1", trackingUrl: bad }).success).toBe(false);
      expect(codDeliveryDetailsSchema.safeParse({ trackingUrl: bad }).success).toBe(false);
    }
    expect(shipOrderSchema.safeParse({ carrier: "DHL", trackingNumber: "1", trackingUrl: "" }).success).toBe(true);
    expect(codDeliveryDetailsSchema.safeParse({ trackingUrl: "https://koombiyo.lk/track/1" }).success).toBe(true);
  });
});

describe("secretMatches", () => {
  it("matches only the exact secret, and never when none is set", () => {
    expect(secretMatches("Bearer abc", "Bearer abc")).toBe(true);
    expect(secretMatches("Bearer abd", "Bearer abc")).toBe(false);
    expect(secretMatches("Bearer ab", "Bearer abc")).toBe(false);
    expect(secretMatches(null, "Bearer abc")).toBe(false);
    expect(secretMatches("", undefined)).toBe(false);
  });
});
