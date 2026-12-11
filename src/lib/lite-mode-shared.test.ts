import { describe, expect, it } from "vitest";
import { parseLiteChoice, shouldOfferLite } from "./lite-mode-shared";

describe("parseLiteChoice", () => {
  it("reads a saved choice and ignores anything else", () => {
    expect(parseLiteChoice("on")).toBe("on");
    expect(parseLiteChoice("off")).toBe("off");
    expect(parseLiteChoice(undefined)).toBeNull();
    expect(parseLiteChoice("yes")).toBeNull();
  });
});

describe("shouldOfferLite", () => {
  const phone = { choice: null, path: "/gems", isPhone: true, dismissed: false } as const;

  it("offers it to a phone visitor who hasn't chosen", () => {
    expect(shouldOfferLite(phone)).toBe(true);
  });

  it("doesn't ask again once chosen or dismissed, or on a computer", () => {
    expect(shouldOfferLite({ ...phone, choice: "off" })).toBe(false);
    expect(shouldOfferLite({ ...phone, choice: "on" })).toBe(false);
    expect(shouldOfferLite({ ...phone, dismissed: true })).toBe(false);
    expect(shouldOfferLite({ ...phone, isPhone: false })).toBe(false);
  });

  it("never interrupts checkout or signing in", () => {
    for (const path of ["/checkout", "/checkout/return", "/account/login", "/account/register"]) {
      expect(shouldOfferLite({ ...phone, path })).toBe(false);
    }
    expect(shouldOfferLite({ ...phone, path: "/account/orders" })).toBe(true);
  });
});
