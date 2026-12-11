import { describe, expect, it } from "vitest";
import { analyticsAllowed, needsConsent, parseConsent, shouldAskConsent } from "./consent-shared";

describe("needsConsent", () => {
  it("asks visitors in the EU, EEA, UK and Switzerland, and unknown locations", () => {
    for (const c of ["DE", "FR", "IE", "NO", "IS", "GB", "CH", null]) expect(needsConsent(c), String(c)).toBe(true);
  });
  it("doesn't ask elsewhere", () => {
    for (const c of ["LK", "US", "IN", "AU", "AE"]) expect(needsConsent(c), c).toBe(false);
  });
});

describe("analyticsAllowed", () => {
  it("never counts an EU visitor before they accept", () => {
    expect(analyticsAllowed(null, "DE")).toBe(false);
    expect(analyticsAllowed("essential", "DE")).toBe(false);
    expect(analyticsAllowed("all", "DE")).toBe(true);
  });
  it("counts elsewhere unless the visitor said no", () => {
    expect(analyticsAllowed(null, "LK")).toBe(true);
    expect(analyticsAllowed("essential", "LK")).toBe(false);
  });
});

describe("shouldAskConsent", () => {
  it("shows the banner only to an EU visitor who hasn't answered", () => {
    expect(shouldAskConsent(null, "FR")).toBe(true);
    expect(shouldAskConsent("all", "FR")).toBe(false);
    expect(shouldAskConsent("essential", "FR")).toBe(false);
    expect(shouldAskConsent(null, "LK")).toBe(false);
  });
});

describe("parseConsent", () => {
  it("reads only the two saved answers", () => {
    expect(parseConsent("all")).toBe("all");
    expect(parseConsent("essential")).toBe("essential");
    expect(parseConsent("yes")).toBeNull();
    expect(parseConsent(undefined)).toBeNull();
  });
});
