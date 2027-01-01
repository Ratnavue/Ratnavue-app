import { describe, it, expect, vi, beforeEach } from "vitest";
import bcrypt from "bcryptjs";
import { prismaMock } from "@/test/prisma-mock";

// lib/auth.ts's own sign-in checks, with NextAuth itself mocked out: the
// providers' authorize() functions and the signIn callback are captured
// from the config and called directly.
const captured = vi.hoisted(() => ({ config: null as null | { providers: { id?: string; authorize: (c: Record<string, string>) => Promise<unknown> }[]; callbacks: { signIn: (a: unknown) => Promise<unknown> } } }));
vi.mock("next-auth", () => ({
  default: (config: never) => {
    captured.config = config;
    return { handlers: {}, auth: vi.fn(), signIn: vi.fn(), signOut: vi.fn() };
  },
  CredentialsSignin: class CredentialsSignin extends Error {
    code = "credentials";
  },
}));
vi.mock("next-auth/providers/credentials", () => ({ default: (c: object) => ({ id: "credentials", ...c }) }));
vi.mock("next-auth/providers/google", () => ({ default: (c: unknown) => ({ id: "google", ...(c as object) }) }));
vi.mock("@auth/prisma-adapter", () => ({ PrismaAdapter: () => ({}) }));
vi.mock("@/lib/auth.config", () => ({ default: { callbacks: {} } }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn().mockResolvedValue({ allowed: true, remaining: 4 }), getClientIp: vi.fn().mockResolvedValue("203.0.113.4") }));
vi.mock("@/lib/email-codes", () => ({ checkEmailCode: vi.fn(), readPendingSignin: vi.fn() }));
vi.mock("@/lib/email-i18n", () => ({ rememberLocale: vi.fn() }));
vi.mock("@/lib/session-token", () => ({ refreshSessionToken: vi.fn() }));
vi.mock("@/lib/manual-customers", () => ({ linkManualCustomersToAccount: vi.fn() }));
vi.mock("@/lib/rewards", () => ({ captureReferral: vi.fn(), REF_COOKIE: "ref_code" }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
const totp = vi.hoisted(() => ({ consume: vi.fn(), pending: vi.fn() }));
vi.mock("@/lib/authenticator", () => ({ consumeAuthenticatorCode: totp.consume, readTotpPending: totp.pending }));
const warnLow = vi.hoisted(() => vi.fn());
vi.mock("@/lib/authenticator-notices", () => ({ warnIfBackupCodesLow: warnLow }));

import "./auth";

const provider = (id: string) => captured.config!.providers.find((p) => p.id === id)!;
let passwordHash: string;
const user = (over: Record<string, unknown> = {}) => ({
  id: "u1", email: "jane@example.com", name: "Jane", passwordHash, emailVerified: new Date(), twoFactorEmail: false, totpEnabledAt: null,
  disabledAt: null, disabledUntil: null, role: "CUSTOMER", staffMarketScope: null, staffPermissions: [], sessionVersion: 0, ...over,
});

beforeEach(async () => {
  passwordHash ??= await bcrypt.hash("right-password", 4);
  totp.consume.mockReset();
  warnLow.mockReset();
  totp.pending.mockReset().mockResolvedValue({ userId: "u1" });
});

describe("password sign-in with an authenticator app on", () => {
  it("stops at the authenticator step after the right password, ahead of an emailed code", async () => {
    prismaMock.user.findUnique.mockResolvedValue(user({ totpEnabledAt: new Date(), twoFactorEmail: true }) as never);
    await expect(provider("credentials").authorize({ email: "jane@example.com", password: "right-password" })).rejects.toMatchObject({ code: "totp_required" });
  });

  it("still verifies a new address first, and signs straight in without it", async () => {
    prismaMock.user.findUnique.mockResolvedValue(user({ totpEnabledAt: new Date(), emailVerified: null }) as never);
    await expect(provider("credentials").authorize({ email: "jane@example.com", password: "right-password" })).rejects.toMatchObject({ code: "code_required" });
    prismaMock.user.findUnique.mockResolvedValue(user() as never);
    await expect(provider("credentials").authorize({ email: "jane@example.com", password: "right-password" })).resolves.toMatchObject({ id: "u1" });
  });

  it("gives nothing away for a wrong password", async () => {
    prismaMock.user.findUnique.mockResolvedValue(user({ totpEnabledAt: new Date() }) as never);
    await expect(provider("credentials").authorize({ email: "jane@example.com", password: "wrong" })).resolves.toBeNull();
  });
});

describe("the authenticator step", () => {
  it("signs in with a right app code or backup code", async () => {
    prismaMock.user.findUnique.mockResolvedValue(user({ totpEnabledAt: new Date() }) as never);
    totp.consume.mockResolvedValueOnce("ok").mockResolvedValueOnce("backup");
    await expect(provider("authenticator").authorize({ code: "123456" })).resolves.toMatchObject({ id: "u1" });
    await expect(provider("authenticator").authorize({ code: "abcd-efgh" })).resolves.toMatchObject({ id: "u1" });
    expect(totp.consume).toHaveBeenCalledWith("u1", "123456");
    // Only the backup code can leave them running low.
    expect(warnLow).toHaveBeenCalledTimes(1);
    expect(warnLow).toHaveBeenCalledWith("u1");
  });

  it("refuses a wrong code, no waiting browser, and a disabled account", async () => {
    prismaMock.user.findUnique.mockResolvedValue(user({ totpEnabledAt: new Date() }) as never);
    totp.consume.mockResolvedValue("wrong");
    await expect(provider("authenticator").authorize({ code: "000000" })).rejects.toMatchObject({ code: "code_wrong" });
    totp.pending.mockResolvedValue(null);
    await expect(provider("authenticator").authorize({ code: "123456" })).rejects.toMatchObject({ code: "code_expired" });
    totp.pending.mockResolvedValue({ userId: "u1" });
    prismaMock.user.findUnique.mockResolvedValue(user({ totpEnabledAt: new Date(), disabledAt: new Date("2026-01-01") }) as never);
    await expect(provider("authenticator").authorize({ code: "123456" })).rejects.toMatchObject({ code: "account_disabled" });
  });
});

describe("other ways in for an account with the app on", () => {
  it("an emailed sign-in code never stands in for it", async () => {
    const { readPendingSignin, checkEmailCode } = await import("@/lib/email-codes");
    vi.mocked(readPendingSignin).mockResolvedValue({ userId: "u1", purpose: "signin" });
    vi.mocked(checkEmailCode).mockResolvedValue("ok");
    prismaMock.user.findUnique.mockResolvedValue(user({ totpEnabledAt: new Date() }) as never);
    await expect(provider("email-code").authorize({ code: "123456" })).rejects.toMatchObject({ code: "code_expired" });
  });

  it("Google sign-in is sent back to sign in with the password and code", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ disabledAt: null, disabledUntil: null, totpEnabledAt: new Date() } as never);
    expect(await captured.config!.callbacks.signIn({ user: { email: "jane@example.com" }, account: { provider: "google" } })).toBe("/account/login?error=authenticator");
    prismaMock.user.findUnique.mockResolvedValue({ disabledAt: null, disabledUntil: null, totpEnabledAt: null } as never);
    expect(await captured.config!.callbacks.signIn({ user: { email: "jane@example.com" }, account: { provider: "google" } })).toBe(true);
  });
});
