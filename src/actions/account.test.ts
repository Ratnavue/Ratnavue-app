import { describe, it, expect, vi, beforeEach } from "vitest";
import bcrypt from "bcryptjs";
import { prismaMock } from "@/test/prisma-mock";
import { cancelSecondaryEmail, changePassword, confirmSecondaryEmail, removeSecondaryEmail, startSecondaryEmail } from "@/actions/account";
import { checkEmailCode, sendEmailCode } from "@/lib/email-codes";
import { auth } from "@/lib/auth";

vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  const messages = (await import("../../messages/en.json")).default;
  return {
    getTranslations: async (namespace: string) => createTranslator({ locale: "en", messages, namespace: namespace as never }),
    getLocale: async () => "en",
    getRequestConfig: (f: unknown) => f,
  };
});
vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
const { rateLimitMock, grantCarryMock } = vi.hoisted(() => ({ rateLimitMock: vi.fn(), grantCarryMock: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: rateLimitMock }));
vi.mock("@/lib/session-carry", () => ({ grantSessionCarry: grantCarryMock }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/email-codes", () => ({ sendEmailCode: vi.fn().mockResolvedValue({ ok: true }), checkEmailCode: vi.fn() }));

const mockedAuth = auth as unknown as { mockResolvedValue: (v: { user: { id: string } } | null) => void };

function formData(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

describe("changePassword", () => {
  beforeEach(() => {
    mockedAuth.mockResolvedValue({ user: { id: "user-1" } });
    rateLimitMock.mockResolvedValue({ allowed: true, remaining: 4 });
    grantCarryMock.mockClear();
  });

  it("requires a signed-in session", async () => {
    mockedAuth.mockResolvedValue(null);

    const result = await changePassword(formData({ currentPassword: "old-password", newPassword: "new-password-123" }));

    expect(result).toEqual({ ok: false, error: "Sign in required." });
  });

  it("refuses a new password shorter than 8 characters", async () => {
    const result = await changePassword(formData({ currentPassword: "old-password", newPassword: "short" }));

    expect(result.ok).toBe(false);
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
  });

  it("refuses an account with no password to change (Google-only sign-in)", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ passwordHash: null } as never);

    const result = await changePassword(formData({ currentPassword: "old-password", newPassword: "new-password-123" }));

    expect(result).toEqual({ ok: false, error: "This account doesn't have a password to change." });
  });

  it("refuses an incorrect current password", async () => {
    const realHash = await bcrypt.hash("actual-current-password", 12);
    prismaMock.user.findUnique.mockResolvedValue({ passwordHash: realHash } as never);

    const result = await changePassword(formData({ currentPassword: "wrong-password", newPassword: "new-password-123" }));

    expect(result).toEqual({ ok: false, error: "Current password is incorrect." });
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it("updates the password and clears mustChangePassword on success", async () => {
    const realHash = await bcrypt.hash("actual-current-password", 12);
    prismaMock.user.findUnique.mockResolvedValue({ passwordHash: realHash } as never);
    prismaMock.user.update.mockResolvedValue({ sessionVersion: 3 } as never);

    const result = await changePassword(formData({ currentPassword: "actual-current-password", newPassword: "new-password-123" }));

    expect(result).toEqual({ ok: true });
    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { passwordHash: expect.any(String), mustChangePassword: false, sessionVersion: { increment: 1 } },
      select: { sessionVersion: true },
    });
    // Other devices are signed out; this browser keeps its session.
    expect(grantCarryMock).toHaveBeenCalledWith("user-1", 3);
  });

  it("slows down guessing the current password", async () => {
    rateLimitMock.mockResolvedValue({ allowed: false, remaining: 0 });

    const result = await changePassword(formData({ currentPassword: "guess", newPassword: "new-password-123" }));

    expect(result.ok).toBe(false);
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
  });
});

describe("second email address", () => {
  const account = { email: "jane@example.com", pendingSecondaryEmail: null as string | null, disabledAt: null, disabledUntil: null, role: "CUSTOMER" };

  beforeEach(() => {
    vi.clearAllMocks();
    mockedAuth.mockResolvedValue({ user: { id: "user-1" } });
    rateLimitMock.mockResolvedValue({ allowed: true, remaining: 4 });
    prismaMock.user.findUnique.mockResolvedValue(account as never);
  });

  it("holds a new address as pending and emails it a code", async () => {
    expect(await startSecondaryEmail(formData({ email: " Jane.Work@Example.com " }))).toEqual({ ok: true });
    expect(prismaMock.user.update).toHaveBeenCalledWith({ where: { id: "user-1" }, data: { pendingSecondaryEmail: "jane.work@example.com" } });
    expect(sendEmailCode).toHaveBeenCalledWith("user-1", "jane.work@example.com", "secondary");
  });

  it("refuses the main address, a malformed one, and too many codes", async () => {
    expect(await startSecondaryEmail(formData({ email: "JANE@example.com" }))).toEqual({ ok: false, error: "That's already your main email address." });
    expect(await startSecondaryEmail(formData({ email: "nope" }))).toEqual({ ok: false, error: "Enter a valid email address." });
    rateLimitMock.mockResolvedValue({ allowed: false, remaining: 0 });
    expect((await startSecondaryEmail(formData({ email: "jane.work@example.com" }))).ok).toBe(false);
    expect(sendEmailCode).not.toHaveBeenCalled();
  });

  it("refuses an address another account already uses", async () => {
    prismaMock.user.count.mockResolvedValue(1);
    expect(await startSecondaryEmail(formData({ email: "taken@example.com" }))).toEqual({ ok: false, error: "That address is already used by another account." });
    expect(sendEmailCode).not.toHaveBeenCalled();
  });

  it("makes the pending address the second address once its code is right", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ ...account, pendingSecondaryEmail: "jane.work@example.com" } as never);
    vi.mocked(checkEmailCode).mockResolvedValue("ok");
    expect(await confirmSecondaryEmail(formData({ code: "123456" }))).toEqual({ ok: true });
    expect(checkEmailCode).toHaveBeenCalledWith("user-1", "secondary", "123456");
    expect(prismaMock.user.updateMany).toHaveBeenCalledWith({
      where: { id: "user-1", pendingSecondaryEmail: "jane.work@example.com" },
      data: { secondaryEmail: "jane.work@example.com", pendingSecondaryEmail: null },
    });
  });

  it("keeps it pending on a wrong code, and says so with nothing pending", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ ...account, pendingSecondaryEmail: "jane.work@example.com" } as never);
    vi.mocked(checkEmailCode).mockResolvedValue("wrong");
    expect(await confirmSecondaryEmail(formData({ code: "000000" }))).toEqual({ ok: false, error: "That code isn't right. Check the email and try again." });
    expect(prismaMock.user.updateMany).not.toHaveBeenCalled();
    prismaMock.user.findUnique.mockResolvedValue(account as never);
    expect(await confirmSecondaryEmail(formData({ code: "123456" }))).toEqual({ ok: false, error: "Enter the address again to get a new code." });
  });

  it("cancels a pending address, or removes the confirmed one, separately", async () => {
    await cancelSecondaryEmail();
    expect(prismaMock.user.update).toHaveBeenLastCalledWith({ where: { id: "user-1" }, data: { pendingSecondaryEmail: null } });
    await removeSecondaryEmail();
    expect(prismaMock.user.update).toHaveBeenLastCalledWith({ where: { id: "user-1" }, data: { secondaryEmail: null } });
  });
});
