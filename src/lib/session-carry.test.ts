import { describe, expect, it } from "vitest";
import { carryAllows, carryValue } from "@/lib/session-carry";

describe("session carry pass", () => {
  const now = 1_000_000;
  const pass = carryValue("user-1", 4, now + 60_000);

  it("lets the browser that changed the password onto the new version", () => {
    expect(carryAllows(pass, "user-1", 4, now)).toBe(true);
  });

  it("is refused for another account, another version, or once expired", () => {
    expect(carryAllows(pass, "user-2", 4, now)).toBe(false);
    expect(carryAllows(pass, "user-1", 5, now)).toBe(false);
    expect(carryAllows(pass, "user-1", 4, now + 61_000)).toBe(false);
  });

  it("can't be forged or altered", () => {
    expect(carryAllows(undefined, "user-1", 4, now)).toBe(false);
    expect(carryAllows("user-1.4.9999999999999.fake", "user-1", 4, now)).toBe(false);
    expect(carryAllows(pass.replace("user-1.4", "user-1.5"), "user-1", 5, now)).toBe(false);
  });
});
