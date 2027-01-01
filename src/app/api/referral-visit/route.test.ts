import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const recordReferralVisit = vi.fn();
vi.mock("@/lib/referral-visits", async (orig) => ({
  ...(await orig<typeof import("@/lib/referral-visits")>()),
  recordReferralVisit: (...args: unknown[]) => recordReferralVisit(...args),
}));
vi.mock("@/lib/rate-limit", () => ({ getClientIp: async () => "203.0.113.7" }));
const auth = vi.fn();
vi.mock("@/lib/auth", () => ({ auth: () => auth() }));

import { POST } from "./route";

const BROWSER = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const request = (body: unknown, headers: Record<string, string> = {}) =>
  new NextRequest("https://ratnavue.com/api/referral-visit", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "user-agent": BROWSER, "sec-fetch-site": "same-origin", "content-type": "application/json", ...headers },
  });

beforeEach(() => {
  recordReferralVisit.mockReset().mockResolvedValue("counted");
  auth.mockReset().mockResolvedValue({ user: { id: "u-visitor" } });
});

describe("POST /api/referral-visit", () => {
  it("counts a browser visit with the signed-in user, so a promoter's own clicks can be left out", async () => {
    const res = await POST(request({ token: "cmyd3hju20002jz07k484xzoa" }));
    expect(res.status).toBe(204);
    expect(recordReferralVisit).toHaveBeenCalledWith("cmyd3hju20002jz07k484xzoa", { ip: "203.0.113.7", userAgent: BROWSER, userId: "u-visitor" });
  });

  it("drops crawlers, other sites and bad tokens, still answering 204", async () => {
    for (const req of [
      request({ token: "cmyd3hju20002jz07k484xzoa" }, { "user-agent": "Googlebot/2.1" }),
      request({ token: "cmyd3hju20002jz07k484xzoa" }, { "sec-fetch-site": "cross-site" }),
      request({ token: "../../etc" }),
      request("nope"),
    ]) {
      expect((await POST(req)).status).toBe(204);
    }
    expect(recordReferralVisit).not.toHaveBeenCalled();
  });

  it("never fails the page when counting fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    recordReferralVisit.mockRejectedValue(new Error("db down"));
    expect((await POST(request({ token: "cmyd3hju20002jz07k484xzoa" }))).status).toBe(204);
  });
});
