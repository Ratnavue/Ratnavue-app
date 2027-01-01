import { describe, it, expect, vi, beforeEach } from "vitest";
import bcrypt from "bcryptjs";
import { prismaMock } from "@/test/prisma-mock";

vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  const messages = (await import("../../messages/en.json")).default;
  return {
    getTranslations: async (namespace: string) => createTranslator({ locale: "en", messages, namespace: namespace as never }),
    getLocale: async () => "en",
    getRequestConfig: (f: unknown) => f,
  };
});
const { requireUser, requireAdmin, rateLimit, sendEmail } = vi.hoisted(() => ({
  requireUser: vi.fn(),
  requireAdmin: vi.fn(),
  rateLimit: vi.fn(),
  sendEmail: vi.fn(),
}));
vi.mock("@/lib/rbac", () => ({ requireUser, requireAdmin }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: rateLimit }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/lib/email", () => ({ sendEmail, SUPPORT_EMAIL: "support@example.com", accountRecipients: (u: { email: string }) => [u.email] }));
vi.mock("@/lib/email-i18n", async () => {
  const { createTranslator } = await import("next-intl");
  const messages = (await import("../../messages/en.json")).default;
  const t = createTranslator({ locale: "en", messages, namespace: "emails" });
  return { emailTranslator: async () => (key: string, values?: Record<string, string>) => t(key as never, values as never) };
});

import { adminTurnOffAuthenticator, confirmAuthenticatorSetup, renewBackupCodes, startAuthenticatorSetup, turnOffAuthenticator } from "./authenticator";
import { codeAt, decryptSecret, encryptSecret, hashBackupCode, timeStep } from "@/lib/authenticator";

const SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
let passwordHash: string;

beforeEach(async () => {
  passwordHash ??= await bcrypt.hash("right-password", 4);
  requireUser.mockResolvedValue({ id: "u1" });
  requireAdmin.mockResolvedValue({ id: "admin-1" });
  rateLimit.mockResolvedValue({ allowed: true, remaining: 4 });
  sendEmail.mockReset().mockResolvedValue({ ok: true });
});

describe("setting it up", () => {
  it("asks for the password, then holds an encrypted secret and shows a QR code drawn here", async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce({ passwordHash } as never);
    expect(await startAuthenticatorSetup("wrong")).toEqual({ ok: false, error: "That password isn't right." });

    prismaMock.user.findUnique.mockResolvedValueOnce({ passwordHash } as never).mockResolvedValueOnce({ email: "jane@example.com", totpEnabledAt: null } as never);
    const result = await startAuthenticatorSetup("right-password");
    if (!result.ok) throw new Error(result.error);
    expect(result.qr).toMatch(/^data:image\/png;base64,/);
    const stored = prismaMock.user.update.mock.calls[0][0].data.totpPendingSecret as string;
    expect(decryptSecret(stored)).toBe(result.secret.replace(/ /g, ""));
  });

  it("refuses an account with no password (Google sign-in)", async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce({ passwordHash: null } as never);
    expect(await startAuthenticatorSetup("x")).toMatchObject({ ok: false });
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it("turns on with a right code from the app, gives 10 backup codes, keeps only their hashes, and emails the account", async () => {
    const pending = encryptSecret(SECRET);
    prismaMock.user.findUnique.mockResolvedValue({ totpPendingSecret: pending, totpEnabledAt: null, email: "jane@example.com", secondaryEmail: null, locale: "en" } as never);
    prismaMock.user.updateMany.mockResolvedValue({ count: 1 });

    expect(await confirmAuthenticatorSetup("000000")).toEqual({ ok: false, error: "That code isn't right. Check the app's clock and try the newest code." });

    const result = await confirmAuthenticatorSetup(codeAt(SECRET, timeStep()));
    if (!result.ok) throw new Error(result.error);
    expect(result.backupCodes).toHaveLength(10);
    const data = prismaMock.user.updateMany.mock.calls[0][0].data as Record<string, unknown>;
    expect(data).toMatchObject({ totpSecret: pending, totpPendingSecret: null, totpLastStep: timeStep() });
    expect(data.totpBackupCodes).toEqual(result.backupCodes.map((c) => hashBackupCode("u1", c)));
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: ["jane@example.com"], subject: "Authenticator app sign-in turned on" }));
  });
});

describe("turning it off and new backup codes", () => {
  const on = () => ({
    passwordHash, totpSecret: encryptSecret(SECRET), totpEnabledAt: new Date(), totpLastStep: null, totpBackupCodes: [hashBackupCode("u1", "abcd-efgh")],
    email: "jane@example.com", secondaryEmail: null, locale: "en",
  });

  it("needs the password and a code, then clears everything and emails the account", async () => {
    prismaMock.user.findUnique.mockResolvedValue(on() as never);
    expect(await turnOffAuthenticator("right-password", "000000")).toMatchObject({ ok: false });
    expect(prismaMock.user.update).not.toHaveBeenCalled();

    prismaMock.$executeRaw.mockResolvedValue(1);
    expect(await turnOffAuthenticator("right-password", "abcd-efgh")).toEqual({ ok: true });
    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { id: "u1" },
      data: { totpSecret: null, totpPendingSecret: null, totpEnabledAt: null, totpLastStep: null, totpBackupCodes: [] },
    });
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ subject: "Authenticator app sign-in turned off" }));
  });

  it("replaces the backup codes after the password and an app code", async () => {
    prismaMock.user.findUnique.mockResolvedValue(on() as never);
    prismaMock.user.updateMany.mockResolvedValue({ count: 1 });
    const result = await renewBackupCodes("right-password", codeAt(SECRET, timeStep()));
    if (!result.ok) throw new Error(result.error);
    expect(prismaMock.user.update).toHaveBeenCalledWith({ where: { id: "u1" }, data: { totpBackupCodes: result.backupCodes.map((c) => hashBackupCode("u1", c)) } });
  });
});

describe("adminTurnOffAuthenticator", () => {
  it("turns it off for someone else and tells them the shop did it", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ totpEnabledAt: new Date(), email: "ishan@example.com", secondaryEmail: null, locale: "en" } as never);
    expect(await adminTurnOffAuthenticator("u2")).toEqual({ ok: true });
    expect(prismaMock.user.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "u2" } }));
    expect(sendEmail.mock.calls[0][0].text).toContain("At your request");
  });

  it("not for the admin's own account, nor one without it", async () => {
    expect(await adminTurnOffAuthenticator("admin-1")).toMatchObject({ ok: false });
    prismaMock.user.findUnique.mockResolvedValue({ totpEnabledAt: null } as never);
    expect(await adminTurnOffAuthenticator("u2")).toEqual({ ok: false, error: "This account has no authenticator app set up." });
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });
});
