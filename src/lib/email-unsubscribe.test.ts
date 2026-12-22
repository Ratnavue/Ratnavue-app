import { describe, expect, it } from "vitest";
import { unsubscribeLinks, unsubscribeToken, verifyUnsubscribeToken } from "@/lib/email-unsubscribe";

describe("unsubscribe links", () => {
  it("accept only the token for that account and list", () => {
    const token = unsubscribeToken("u1", "cart");
    expect(verifyUnsubscribeToken("u1", "cart", token)).toBe(true);
    expect(verifyUnsubscribeToken("u2", "cart", token)).toBe(false);
    expect(verifyUnsubscribeToken("u1", "arrivals", token)).toBe(false);
    expect(verifyUnsubscribeToken("u1", "everything", token)).toBe(false);
    expect(verifyUnsubscribeToken("u1", "cart", "nope")).toBe(false);
  });

  it("give a page link and the one-click headers", () => {
    process.env.AUTH_URL = "https://ratnavue.com";
    const { pageUrl, headers } = unsubscribeLinks("u1", "arrivals");
    expect(pageUrl).toMatch(/^https:\/\/ratnavue\.com\/email\/unsubscribe\?u=u1&l=arrivals&t=/);
    expect(headers["List-Unsubscribe"]).toMatch(/^<https:\/\/ratnavue\.com\/api\/email\/unsubscribe\?u=u1&l=arrivals&t=.+>$/);
    expect(headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
  });
});
