import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    emailCode: { findFirst: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    user: { update: vi.fn(), updateMany: vi.fn() },
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/lib/email", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/email")>()), sendEmail: vi.fn(), SUPPORT_EMAIL: "support@ratnavue.com" }));

import { checkEmailCode, hashCode, parsePendingValue, pendingValue } from "@/lib/email-codes";

const now = new Date("2026-12-22T10:00:00Z");

describe("pending sign-in cookie", () => {
  it("round-trips, and refuses tampering or expiry", () => {
    const value = pendingValue("user-1", "login", now.getTime() + 60_000);
    expect(parsePendingValue(value, now.getTime())).toEqual({ userId: "user-1", purpose: "login" });
    expect(parsePendingValue(value.replace("user-1", "user-2"), now.getTime())).toBeNull();
    expect(parsePendingValue(value.replace(".login.", ".verify."), now.getTime())).toBeNull();
    expect(parsePendingValue(value, now.getTime() + 120_000)).toBeNull();
    expect(parsePendingValue(undefined)).toBeNull();
  });

  it("knows a code-only sign-in", () => {
    const value = pendingValue("user-1", "signin", now.getTime() + 60_000);
    expect(parsePendingValue(value, now.getTime())).toEqual({ userId: "user-1", purpose: "signin" });
  });
});

describe("checkEmailCode", () => {
  const stored = (over: Record<string, unknown> = {}) => ({ id: "c1", codeHash: hashCode("user-1", "123456"), expiresAt: new Date(now.getTime() + 60_000), attempts: 0, ...over });

  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.emailCode.updateMany.mockResolvedValue({ count: 1 });
  });

  it("accepts the right code once, and a verify code marks the address verified", async () => {
    prismaMock.emailCode.findFirst.mockResolvedValue(stored());
    expect(await checkEmailCode("user-1", "verify", "123 456", now)).toBe("ok");
    expect(prismaMock.emailCode.updateMany).toHaveBeenCalledWith({ where: { id: "c1", consumedAt: null }, data: { consumedAt: now } });
    expect(prismaMock.user.update).toHaveBeenCalledWith({ where: { id: "user-1" }, data: { emailVerified: now } });
  });

  it("a sign-in code doesn't touch the account", async () => {
    prismaMock.emailCode.findFirst.mockResolvedValue(stored());
    expect(await checkEmailCode("user-1", "login", "123456", now)).toBe("ok");
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it("a code-only sign-in also marks a not-yet-verified address verified", async () => {
    prismaMock.emailCode.findFirst.mockResolvedValue(stored());
    expect(await checkEmailCode("user-1", "signin", "123456", now)).toBe("ok");
    expect(prismaMock.user.updateMany).toHaveBeenCalledWith({ where: { id: "user-1", emailVerified: null }, data: { emailVerified: now } });
  });

  it("counts wrong tries and locks after five", async () => {
    prismaMock.emailCode.findFirst.mockResolvedValue(stored());
    expect(await checkEmailCode("user-1", "login", "000000", now)).toBe("wrong");
    expect(prismaMock.emailCode.update).toHaveBeenCalledWith({ where: { id: "c1" }, data: { attempts: { increment: 1 } } });
    prismaMock.emailCode.findFirst.mockResolvedValue(stored({ attempts: 4 }));
    expect(await checkEmailCode("user-1", "login", "000000", now)).toBe("locked");
    prismaMock.emailCode.findFirst.mockResolvedValue(stored({ attempts: 5 }));
    expect(await checkEmailCode("user-1", "login", "123456", now)).toBe("locked");
  });

  it("refuses an expired or missing code, or one already used", async () => {
    prismaMock.emailCode.findFirst.mockResolvedValue(stored({ expiresAt: new Date(now.getTime() - 1) }));
    expect(await checkEmailCode("user-1", "login", "123456", now)).toBe("expired");
    prismaMock.emailCode.findFirst.mockResolvedValue(null);
    expect(await checkEmailCode("user-1", "login", "123456", now)).toBe("expired");
    prismaMock.emailCode.findFirst.mockResolvedValue(stored());
    prismaMock.emailCode.updateMany.mockResolvedValue({ count: 0 });
    expect(await checkEmailCode("user-1", "login", "123456", now)).toBe("expired");
  });
});
