import { describe, expect, it } from "vitest";
import { isBotUserAgent, isValidVisitorId, parseTrackedPath, visitDay } from "./visits-shared";

describe("parseTrackedPath", () => {
  it("counts the home page of each store", () => {
    expect(parseTrackedPath("/")).toEqual({ market: "intl", path: "/", listing: null });
    expect(parseTrackedPath("/lk")).toEqual({ market: "lk", path: "/", listing: null });
  });

  it("strips the /lk prefix, query string, hash and trailing slash", () => {
    expect(parseTrackedPath("/lk/gems/?mineral=sapphire#top")).toEqual({ market: "lk", path: "/gems", listing: null });
  });

  it("recognises product pages as listings", () => {
    expect(parseTrackedPath("/gems/blue-sapphire-2ct")?.listing).toEqual({ kind: "gem", slug: "blue-sapphire-2ct" });
    expect(parseTrackedPath("/lk/jewelry/gold-ring")).toEqual({ market: "lk", path: "/jewelry/gold-ring", listing: { kind: "jewelry", slug: "gold-ring" } });
  });

  it("doesn't treat deeper or listing-index paths as a listing", () => {
    expect(parseTrackedPath("/gems")?.listing).toBeNull();
    expect(parseTrackedPath("/auction/abc123")?.listing).toBeNull();
  });

  it("ignores admin, API, redirectors, unknown sections and junk", () => {
    for (const p of ["/admin", "/admin/gems", "/lk/admin", "/api/track", "/i/G-000001", "/r/CODE", "/wp-login.php", "//evil.com", "gems", "", 42, null]) {
      expect(parseTrackedPath(p)).toBeNull();
    }
    expect(parseTrackedPath("/gems/" + "a".repeat(300))).toBeNull();
    expect(parseTrackedPath("/gems/<script>")).toBeNull();
  });
});

describe("isValidVisitorId", () => {
  it("accepts a UUID only", () => {
    expect(isValidVisitorId(crypto.randomUUID())).toBe(true);
    expect(isValidVisitorId("not-a-uuid")).toBe(false);
    expect(isValidVisitorId(undefined)).toBe(false);
  });
});

describe("isBotUserAgent", () => {
  it("flags crawlers, headless browsers and a missing user agent", () => {
    expect(isBotUserAgent("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true);
    expect(isBotUserAgent("Mozilla/5.0 HeadlessChrome/120.0")).toBe(true);
    expect(isBotUserAgent(null)).toBe(true);
  });

  it("lets a real browser through", () => {
    expect(isBotUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36")).toBe(false);
  });
});

describe("visitDay", () => {
  it("uses the Sri Lanka calendar day", () => {
    // 20:00 UTC is 01:30 the next day in Colombo (UTC+5:30).
    expect(visitDay(new Date("2026-12-10T20:00:00Z")).toISOString()).toBe("2026-12-11T00:00:00.000Z");
    expect(visitDay(new Date("2026-12-10T10:00:00Z")).toISOString()).toBe("2026-12-10T00:00:00.000Z");
  });
});
