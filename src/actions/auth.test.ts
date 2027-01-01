import { describe, it, expect, vi } from "vitest";
import { prismaMock } from "@/test/prisma-mock";
import { registerCustomer, authenticateWithCredentials, requestSignInCode, resendEmailCode } from "@/actions/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { signIn } from "@/lib/auth";
import { readPendingSignin, startDecoySignin, startEmailCode } from "@/lib/email-codes";
import { redirect } from "next/navigation";
import { startTotpSignin } from "@/lib/authenticator";
import { AuthError } from "next-auth";

// src/actions/auth.ts imports AuthError directly from "next-auth" (not
// from "@/lib/auth"), which otherwise pulls in the real next-auth package
// and its "next/server" import at module-load time — unnecessary and
// broken in this test environment, since nothing here exercises real
// NextAuth internals (signIn is mocked below).
vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  const messages = (await import("../../messages/en.json")).default;
  return {
    getTranslations: async (namespace: string) => createTranslator({ locale: "en", messages, namespace: namespace as never }),
    getLocale: async () => "en",
    getRequestConfig: (f: unknown) => f,
  };
});
vi.mock("next-auth", () => ({ AuthError: class AuthError extends Error {} }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(),
  getClientIp: vi.fn().mockResolvedValue("203.0.113.4"),
}));
vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue({ get: () => undefined }),
  headers: vi.fn().mockResolvedValue({ get: () => null }),
}));
vi.mock("@/lib/auth", () => ({ signIn: vi.fn().mockResolvedValue(undefined), signOut: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/email-codes", () => ({ startEmailCode: vi.fn().mockResolvedValue({ ok: true }), startDecoySignin: vi.fn(), DECOY_PREFIX: "none-", readPendingSignin: vi.fn(), clearPendingSignin: vi.fn() }));
vi.mock("@/lib/authenticator", () => ({ startTotpSignin: vi.fn(), readTotpPending: vi.fn(), clearTotpPending: vi.fn() }));

function registerFormData(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData();
  const data = { name: "Jane Doe", email: "jane@example.com", password: "password123", agreedToTerms: "true", ...overrides };
  for (const [key, value] of Object.entries(data)) fd.set(key, value);
  return fd;
}

describe("registerCustomer rate limiting", () => {
  it("refuses to create an account once the per-IP register limit is exceeded", async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({ allowed: false, remaining: 0 });

    const result = await registerCustomer(registerFormData());

    expect(result).toEqual({ ok: false, error: "Too many accounts created recently — please try again later." });
    expect(prismaMock.user.create).not.toHaveBeenCalled();
  });

  it("checks the register rate limit keyed by IP with a 5-per-hour cap", async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({ allowed: true, remaining: 4 });
    prismaMock.user.findUnique.mockResolvedValue(null);
    prismaMock.user.create.mockResolvedValue({ id: "user-1" } as never);

    await registerCustomer(registerFormData());

    expect(checkRateLimit).toHaveBeenCalledWith("register:203.0.113.4", { limit: 5, windowSeconds: 60 * 60 });
  });

  it("links the new account to a hand-registered customer with the same name and email", async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({ allowed: true, remaining: 4 });
    prismaMock.user.findUnique.mockResolvedValue(null);
    prismaMock.user.create.mockResolvedValue({ id: "user-1", name: "Jane Doe", email: "jane@example.com" } as never);
    prismaMock.manualCustomer.findMany.mockResolvedValue([{ id: "manual-1", name: "jane doe", email: "jane@example.com" }] as never);

    expect((await registerCustomer(registerFormData())).ok).toBe(true);

    expect(prismaMock.manualCustomer.updateMany).toHaveBeenCalledWith({ where: { id: { in: ["manual-1"] }, userId: null }, data: { userId: "user-1", linkedAt: expect.any(Date) } });
  });

  it("proceeds to create the account when the request is under the limit", async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({ allowed: true, remaining: 4 });
    prismaMock.user.findUnique.mockResolvedValue(null);
    prismaMock.user.create.mockResolvedValue({ id: "user-1" } as never);

    const result = await registerCustomer(registerFormData());

    expect(result).toEqual({ ok: true });
    expect(prismaMock.user.create).toHaveBeenCalledTimes(1);
  });
});

describe("authenticateWithCredentials rate limiting", () => {
  function loginFormData(overrides: Record<string, string> = {}): FormData {
    const fd = new FormData();
    const data = { email: "jane@example.com", password: "x", callbackUrl: "/account", ...overrides };
    for (const [key, value] of Object.entries(data)) fd.set(key, value);
    return fd;
  }

  it("refuses to attempt sign-in once the per-email limit is exceeded, even if the IP limit is fine", async () => {
    vi.mocked(checkRateLimit)
      .mockResolvedValueOnce({ allowed: false, remaining: 0 }) // email check (first call)
      .mockResolvedValueOnce({ allowed: true, remaining: 10 }); // ip check (second call)

    const result = await authenticateWithCredentials(loginFormData());

    expect(result).toEqual({ ok: false, error: "Too many sign-in attempts — please wait a few minutes and try again." });
  });

  it("refuses to attempt sign-in once the per-IP limit is exceeded, even if the email limit is fine", async () => {
    vi.mocked(checkRateLimit)
      .mockResolvedValueOnce({ allowed: true, remaining: 4 })
      .mockResolvedValueOnce({ allowed: false, remaining: 0 });

    const result = await authenticateWithCredentials(loginFormData());

    expect(result).toEqual({ ok: false, error: "Too many sign-in attempts — please wait a few minutes and try again." });
  });

  it("checks an email-keyed limit (5/15min) and an IP-keyed limit (20/15min)", async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({ allowed: true, remaining: 10 });

    await authenticateWithCredentials(loginFormData());

    expect(checkRateLimit).toHaveBeenCalledWith("login-email:jane@example.com", { limit: 5, windowSeconds: 15 * 60 });
    expect(checkRateLimit).toHaveBeenCalledWith("login-ip:203.0.113.4", { limit: 20, windowSeconds: 15 * 60 });
  });

  it("shows the too-many-attempts message when the password check itself refuses (its own limit)", async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({ allowed: true, remaining: 10 });
    const { AuthError } = await import("next-auth");
    const { signIn } = await import("@/lib/auth");
    vi.mocked(signIn).mockRejectedValueOnce(Object.assign(new AuthError(), { code: "rate_limited" }));

    const result = await authenticateWithCredentials(loginFormData());

    expect(result).toEqual({ ok: false, error: "Too many sign-in attempts — please wait a few minutes and try again." });
  });
});

describe("authenticateWithCredentials code step", () => {
  function loginFormData(): FormData {
    const fd = new FormData();
    for (const [key, value] of Object.entries({ email: "jane@example.com", password: "right", callbackUrl: "/account/orders" })) fd.set(key, value);
    return fd;
  }
  const codeRequired = () => Object.assign(new AuthError("code"), { code: "code_required" });

  it("emails a verify code to an unverified account and goes to the code page", async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({ allowed: true, remaining: 4 });
    vi.mocked(signIn).mockRejectedValueOnce(codeRequired());
    prismaMock.user.findUnique.mockResolvedValue({ id: "user-1", email: "jane@example.com", emailVerified: null } as never);

    await authenticateWithCredentials(loginFormData());

    expect(startEmailCode).toHaveBeenCalledWith(expect.objectContaining({ id: "user-1" }), "verify");
    expect(redirect).toHaveBeenCalledWith(`/account/verify-code?callbackUrl=${encodeURIComponent("/account/orders")}`);
  });

  it("sends a sign-in code when the account has two-step sign-in", async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({ allowed: true, remaining: 4 });
    vi.mocked(signIn).mockRejectedValueOnce(codeRequired());
    prismaMock.user.findUnique.mockResolvedValue({ id: "user-1", email: "jane@example.com", emailVerified: new Date() } as never);

    await authenticateWithCredentials(loginFormData());

    expect(startEmailCode).toHaveBeenLastCalledWith(expect.objectContaining({ id: "user-1" }), "login");
  });
});

describe("authenticateWithCredentials authenticator step", () => {
  it("goes to the authenticator code page after the right password, sending no email", async () => {
    const fd = new FormData();
    for (const [key, value] of Object.entries({ email: "jane@example.com", password: "right", callbackUrl: "/account/orders" })) fd.set(key, value);
    vi.mocked(checkRateLimit).mockResolvedValue({ allowed: true, remaining: 4 });
    vi.mocked(signIn).mockRejectedValueOnce(Object.assign(new AuthError("totp"), { code: "totp_required" }));
    prismaMock.user.findUnique.mockResolvedValue({ id: "user-1", email: "jane@example.com", emailVerified: new Date() } as never);
    vi.mocked(startEmailCode).mockClear();

    await authenticateWithCredentials(fd);

    expect(startTotpSignin).toHaveBeenCalledWith("user-1");
    expect(startEmailCode).not.toHaveBeenCalled();
    expect(redirect).toHaveBeenCalledWith(`/account/authenticator-code?callbackUrl=${encodeURIComponent("/account/orders")}`);
  });
});

describe("signing in with the second address", () => {
  const form = (email: string) => {
    const fd = new FormData();
    fd.set("email", email);
    fd.set("callbackUrl", "/account/orders");
    return fd;
  };

  it("emails the sign-in code to the second address that was typed", async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({ allowed: true, remaining: 4 });
    // No account has it as its main address; one has it as its second.
    prismaMock.user.findUnique.mockImplementation(((args: { where: { email?: string; secondaryEmail?: string } }) =>
      Promise.resolve(args.where.secondaryEmail === "jane.work@example.com" ? { id: "user-1", email: "jane@example.com", twoFactorEmail: false, disabledAt: null, disabledUntil: null } : null)) as never);
    vi.mocked(startEmailCode).mockClear();

    await requestSignInCode(form("Jane.Work@example.com"));

    expect(startEmailCode).toHaveBeenCalledWith({ id: "user-1", email: "jane.work@example.com" }, "signin");
  });
});

describe("requestSignInCode", () => {
  const form = (email: string) => {
    const fd = new FormData();
    fd.set("email", email);
    fd.set("callbackUrl", "/account/orders");
    return fd;
  };
  const codePage = `/account/verify-code?callbackUrl=${encodeURIComponent("/account/orders")}`;

  it("emails a code to an account without two-step sign-in and goes to the code page", async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({ allowed: true, remaining: 4 });
    prismaMock.user.findUnique.mockResolvedValue({ id: "user-1", email: "jane@example.com", twoFactorEmail: false, disabledAt: null, disabledUntil: null } as never);
    vi.mocked(startEmailCode).mockClear();

    await requestSignInCode(form(" Jane@Example.com "));

    expect(prismaMock.user.findUnique).toHaveBeenLastCalledWith(expect.objectContaining({ where: { email: "jane@example.com" } }));
    expect(startEmailCode).toHaveBeenCalledWith(expect.objectContaining({ id: "user-1" }), "signin");
    expect(redirect).toHaveBeenLastCalledWith(codePage);
  });

  it("sends nothing for an unknown address, a two-step account or a disabled one, but looks the same", async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({ allowed: true, remaining: 4 });
    vi.mocked(startEmailCode).mockClear();
    for (const found of [
      null,
      { id: "user-2", email: "two@example.com", twoFactorEmail: true, disabledAt: null, disabledUntil: null },
      { id: "user-3", email: "off@example.com", twoFactorEmail: false, disabledAt: new Date("2026-01-01"), disabledUntil: null },
      { id: "user-4", email: "app@example.com", twoFactorEmail: false, totpEnabledAt: new Date(), disabledAt: null, disabledUntil: null },
    ]) {
      prismaMock.user.findUnique.mockResolvedValue(found as never);
      vi.mocked(startDecoySignin).mockClear();
      vi.mocked(redirect).mockClear();
      await requestSignInCode(form("someone@example.com"));
      expect(startDecoySignin).toHaveBeenCalledTimes(1);
      expect(redirect).toHaveBeenCalledWith(codePage);
    }
    expect(startEmailCode).not.toHaveBeenCalled();
  });

  it("refuses a malformed address and too many requests", async () => {
    expect(await requestSignInCode(form("not-an-email"))).toEqual({ ok: false, error: "Enter a valid email address." });
    vi.mocked(checkRateLimit).mockResolvedValue({ allowed: false, remaining: 0 });
    expect(await requestSignInCode(form("jane@example.com"))).toEqual({ ok: false, error: "Too many codes sent — please wait a while and try again." });
  });

  it("answers \"send a new code\" for an address that got none as if one went out", async () => {
    vi.mocked(readPendingSignin).mockResolvedValue({ userId: "none-abc", purpose: "signin" });
    vi.mocked(startEmailCode).mockClear();
    expect(await resendEmailCode()).toEqual({ ok: true });
    expect(startEmailCode).not.toHaveBeenCalled();
  });
});
