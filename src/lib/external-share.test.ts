import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/test/prisma-mock";
import { SHARE_LOCK_AFTER, deviceFrom, hasSharePass, maskIp, newShareCode, normalizeShareCode, openShareWithCode, sharePassAllows, sharePassValue, shareState } from "@/lib/external-share";

const { cookieSet, rateLimit } = vi.hoisted(() => ({ cookieSet: vi.fn(), rateLimit: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ set: cookieSet, get: () => undefined }),
  headers: async () => new Headers({ "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1", "x-vercel-ip-country": "AE", "x-vercel-ip-city": "Dubai" }),
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: rateLimit, getClientIp: async () => "1.2.3.4" }));

const share = { id: "sh1", code: "PEARL42", maxOpens: 3, opens: 1, expiresAt: null };

beforeEach(() => {
  cookieSet.mockClear();
  rateLimit.mockResolvedValue({ allowed: true, remaining: 9 });
});

describe("share links", () => {
  it("makes readable codes and reads typed ones loosely", () => {
    expect(newShareCode()).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(normalizeShareCode(" pearl 42 ")).toBe("PEARL42");
  });

  it("knows when a link has expired or been used up", () => {
    const now = new Date("2026-12-24T12:00:00Z");
    expect(shareState(share, now)).toBe("open");
    expect(shareState({ ...share, opens: 3 }, now)).toBe("used-up");
    expect(shareState({ ...share, maxOpens: null, opens: 500 }, now)).toBe("open");
    expect(shareState({ ...share, expiresAt: new Date("2026-12-24T11:59:59Z") }, now)).toBe("expired");
    expect(shareState({ ...share, lockedAt: now }, now)).toBe("locked");
    // Paused wins over everything: the admin turned it off.
    expect(shareState({ ...share, lockedAt: now, pausedAt: now, expiresAt: new Date("2026-12-24T11:59:59Z") }, now)).toBe("paused");
  });

  it("lets no one in while paused, pass or not", async () => {
    expect(await hasSharePass({ ...share, pausedAt: new Date() })).toBe(false);
  });

  it("keeps only rough places and devices in the log", () => {
    expect(maskIp("203.0.113.57")).toBe("203.0.113.x");
    expect(maskIp("2001:db8:85a3:0:0:8a2e:370:7334")).toBe("2001:db8:85a3::");
    expect(maskIp("unknown")).toBeNull();
    expect(deviceFrom("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36")).toBe("Windows · Chrome");
    expect(deviceFrom("Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36 Edg/131.0")).toBe("Windows · Edge");
    expect(deviceFrom(null)).toBeNull();
  });

  it("gives a pass that only works for the same link, code and time", () => {
    const later = Date.now() + 60_000;
    const pass = sharePassValue(share, later);
    expect(sharePassAllows(pass, share)).toBe(true);
    expect(sharePassAllows(pass, { ...share, code: "OTHER1" })).toBe(false);
    expect(sharePassAllows(pass, { ...share, id: "sh2" })).toBe(false);
    expect(sharePassAllows(pass, share, later + 1)).toBe(false);
    expect(sharePassAllows(`${later + 999_999}.${pass.split(".")[1]}`, share)).toBe(false);
    expect(sharePassAllows(undefined, share)).toBe(false);
  });
});

describe("openShareWithCode", () => {
  it("refuses a wrong code without counting an open, but counts and logs the try", async () => {
    prismaMock.externalRequestShare.findUnique.mockResolvedValue(share as never);
    prismaMock.$queryRaw.mockResolvedValue([{ failedTries: 3 }] as never);

    expect(await openShareWithCode("tok", "WRONG1")).toEqual({ ok: false, error: "wrongCode" });
    expect(prismaMock.$executeRaw).not.toHaveBeenCalled();
    expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(1);
    expect(cookieSet).not.toHaveBeenCalled();
    expect(prismaMock.externalShareVisit.create).toHaveBeenCalledWith({ data: { shareId: "sh1", ok: false, ip: "1.2.3.x", country: "AE", city: "Dubai", device: "iPhone · Safari" } });
  });

  it("locks the link on the wrong code that reaches the limit, then checks no code at all", async () => {
    prismaMock.externalRequestShare.findUnique.mockResolvedValue(share as never);
    prismaMock.$queryRaw.mockResolvedValue([{ failedTries: SHARE_LOCK_AFTER }] as never);
    expect(await openShareWithCode("tok", "WRONG1")).toEqual({ ok: false, error: "locked" });

    // Even the right code is turned away while locked, so guessing gets nowhere.
    prismaMock.externalRequestShare.findUnique.mockResolvedValue({ ...share, lockedAt: new Date() } as never);
    expect(await openShareWithCode("tok", "PEARL42")).toEqual({ ok: false, error: "locked" });
    expect(prismaMock.$executeRaw).not.toHaveBeenCalled();
    expect(cookieSet).not.toHaveBeenCalled();
  });

  it("takes no code while paused", async () => {
    prismaMock.externalRequestShare.findUnique.mockResolvedValue({ ...share, pausedAt: new Date() } as never);
    expect(await openShareWithCode("tok", "PEARL42")).toEqual({ ok: false, error: "paused" });
    expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
  });

  it("counts an open and gives this browser a pass for the right code", async () => {
    prismaMock.externalRequestShare.findUnique.mockResolvedValue(share as never);
    prismaMock.$executeRaw.mockResolvedValue(1);

    expect(await openShareWithCode("tok", "pearl42")).toEqual({ ok: true });
    expect(prismaMock.$executeRaw).toHaveBeenCalledTimes(1);
    const [name, value, options] = cookieSet.mock.calls[0];
    expect(name).toBe("rv_share_sh1");
    expect(sharePassAllows(value, share)).toBe(true);
    expect(options).toMatchObject({ httpOnly: true, path: "/" });
    expect(prismaMock.externalShareVisit.create.mock.calls[0][0].data).toMatchObject({ shareId: "sh1", ok: true });
  });

  it("turns the right code away once the opens are used up or the link expired", async () => {
    prismaMock.externalRequestShare.findUnique.mockResolvedValue({ ...share, opens: 3 } as never);
    expect(await openShareWithCode("tok", "PEARL42")).toEqual({ ok: false, error: "usedUp" });

    prismaMock.externalRequestShare.findUnique.mockResolvedValue({ ...share, expiresAt: new Date(Date.now() - 1000) } as never);
    expect(await openShareWithCode("tok", "PEARL42")).toEqual({ ok: false, error: "expired" });

    // Someone else took the last open a moment before.
    prismaMock.externalRequestShare.findUnique.mockResolvedValue(share as never);
    prismaMock.$executeRaw.mockResolvedValue(0);
    expect(await openShareWithCode("tok", "PEARL42")).toEqual({ ok: false, error: "usedUp" });
    expect(cookieSet).not.toHaveBeenCalled();
  });

  it("slows down guessing", async () => {
    rateLimit.mockResolvedValue({ allowed: false, remaining: 0 });

    expect(await openShareWithCode("tok", "PEARL42")).toEqual({ ok: false, error: "tooManyTries" });
    expect(prismaMock.externalRequestShare.findUnique).not.toHaveBeenCalled();
  });
});

describe("the page's wording", () => {
  it("has every error the code check can give, in every language", async () => {
    const errors = ["enterCode", "wrongCode", "expired", "usedUp", "gone", "tooManyTries", "paused", "locked", "generic"];
    for (const locale of ["en", "de", "es", "fr", "pt", "si", "ta"]) {
      const messages = (await import(`../../messages/${locale}.json`)).default as { sharedRequest: { errors: Record<string, string> } };
      for (const key of errors) expect(messages.sharedRequest.errors[key], `${locale} ${key}`).toBeTruthy();
    }
  });
});
