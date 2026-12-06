import { describe, expect, it } from "vitest";
import { normalizeSocialUrl, socialHostname, socialProfileLabel } from "./social-shared";

describe("normalizeSocialUrl", () => {
  it("keeps a full https address", () => {
    expect(normalizeSocialUrl("https://www.instagram.com/ratnavue")).toBe("https://www.instagram.com/ratnavue");
  });

  it("adds https:// to a bare address", () => {
    expect(normalizeSocialUrl("  facebook.com/marketplace/item/123 ")).toBe("https://facebook.com/marketplace/item/123");
  });

  it("refuses non-web schemes, which would become clickable links", () => {
    expect(normalizeSocialUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeSocialUrl("mailto:a@b.com")).toBeNull();
    expect(normalizeSocialUrl("data:text/html,hi")).toBeNull();
  });

  it("refuses empty input and things that aren't addresses", () => {
    expect(normalizeSocialUrl("")).toBeNull();
    expect(normalizeSocialUrl("   ")).toBeNull();
    expect(normalizeSocialUrl("instagram")).toBeNull();
  });
});

describe("labels", () => {
  it("uses the hostname without www when there is no name", () => {
    expect(socialHostname("https://www.tiktok.com/@ratnavue")).toBe("tiktok.com");
    expect(socialProfileLabel({ name: null, url: "https://www.tiktok.com/@ratnavue" })).toBe("tiktok.com");
    expect(socialProfileLabel({ name: "  ", url: "https://x.com/r" })).toBe("x.com");
  });

  it("prefers the profile's own name", () => {
    expect(socialProfileLabel({ name: "TikTok", url: "https://www.tiktok.com/@ratnavue" })).toBe("TikTok");
  });
});
