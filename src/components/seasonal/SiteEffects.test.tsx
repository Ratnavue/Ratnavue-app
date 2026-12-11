import { readFileSync } from "node:fs";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SiteLook } from "@/lib/site-looks-shared";

const look = (patch: Partial<SiteLook> = {}): SiteLook => ({
  id: "winter", name: "Winter", enabled: true, from: null, to: null, effects: ["snow"], amount: "some", speed: "normal", size: "normal", strength: "normal",
  pages: "all", plays: "always", onPhones: true, decoration: null, accent: null, tintChrome: false, greeting: null, greetingLink: true, ...patch,
});
const moving = () => document.querySelectorAll(".fx-particle").length > 0;
// A fresh copy of the module is what a page refresh gives.
async function open(l: SiteLook) {
  vi.resetModules();
  const { SiteEffects } = await import("./SiteEffects");
  return render(<SiteEffects look={l} path="/" />);
}
const wait = (seconds: number) => act(() => vi.advanceTimersByTime(seconds * 1000));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("SiteEffects", () => {
  it("keeps going when the look says so", async () => {
    await open(look());
    wait(3600);
    expect(moving()).toBe(true);
  });

  it("stops after the chosen time, and can be played again", async () => {
    await open(look({ plays: "s10" }));
    wait(9);
    expect(moving()).toBe(true);
    wait(2);
    expect(moving()).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Play effects" }));
    expect(moving()).toBe(true);
    wait(11);
    expect(moving()).toBe(false);
  });

  it("starts again on refresh after a visitor stops it", async () => {
    const page = await open(look());
    fireEvent.click(screen.getByRole("button", { name: "Stop effects" }));
    expect(moving()).toBe(false);
    page.unmount();
    await open(look());
    expect(moving()).toBe(true);
  });

  // The production build turns "animation: 10s linear infinite" into "none".
  it("has no animation shorthand without a name in the stylesheet", () => {
    const values = [...readFileSync("src/app/globals.css", "utf8").matchAll(/[\s;{]animation:\s*([^;}]+)/g)].map((m) => m[1].trim());
    expect(values.length).toBeGreaterThan(5);
    expect(values.filter((v) => /^[\d.]/.test(v))).toEqual([]);
  });
});
