import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/test/prisma-mock";

const sendEmail = vi.hoisted(() => vi.fn());
vi.mock("@/lib/email", async (orig) => ({ ...(await orig<typeof import("@/lib/email")>()), sendEmail }));
vi.mock("@/lib/email-i18n", async () => {
  const { createTranslator } = await import("next-intl");
  const messages = (await import("../../messages/de.json")).default;
  const t = createTranslator({ locale: "de", messages, namespace: "emails" });
  return { emailTranslator: async () => (key: string, values?: Record<string, string | number>) => t(key as never, values as never) };
});

import { warnIfBackupCodesLow } from "./authenticator-notices";

const user = (codes: number) => ({ email: "jane@example.com", secondaryEmail: "jane.work@example.com", locale: "de", totpBackupCodes: Array.from({ length: codes }, (_, i) => `h${i}`) });

beforeEach(() => sendEmail.mockReset().mockResolvedValue({ ok: true }));

describe("warnIfBackupCodesLow", () => {
  it("emails both addresses when a backup code leaves 2", async () => {
    prismaMock.user.findUnique.mockResolvedValue(user(2) as never);
    expect(await warnIfBackupCodesLow("u1")).toBe(true);
    const mail = sendEmail.mock.calls[0][0];
    expect(mail.to).toEqual(["jane@example.com", "jane.work@example.com"]);
    expect(mail.subject).toBe("Ihre Backup-Codes gehen zur Neige");
    expect(mail.text).toContain("Nur noch 2 sind übrig");
    expect(mail.text).toContain("/account/change-password");
  });

  it("only once per set: not with more left, nor as the last ones go", async () => {
    for (const left of [9, 3, 1, 0]) {
      prismaMock.user.findUnique.mockResolvedValue(user(left) as never);
      expect(await warnIfBackupCodesLow("u1")).toBe(false);
    }
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("never gets in the way of signing in", async () => {
    prismaMock.user.findUnique.mockResolvedValue(user(2) as never);
    sendEmail.mockResolvedValue({ ok: false, error: "smtp down" });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await warnIfBackupCodesLow("u1")).toBe(false);
  });
});
