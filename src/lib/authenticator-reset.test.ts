import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/test/prisma-mock";

const sendEmail = vi.hoisted(() => vi.fn());
vi.mock("@/lib/email", async (orig) => ({ ...(await orig<typeof import("@/lib/email")>()), sendEmail }));

import { emergencyResetAuthenticator } from "./authenticator-reset";

const account = (over: Record<string, unknown> = {}) => ({
  id: "admin-1", name: "Owner", email: "owner@example.com", secondaryEmail: "owner.work@example.com", role: "ADMIN", locale: "de",
  totpEnabledAt: new Date("2027-01-02T06:00:00Z"), totpBackupCodes: ["h1", "h2"], ...over,
});

beforeEach(() => sendEmail.mockReset().mockResolvedValue({ ok: true }));

describe("emergencyResetAuthenticator", () => {
  it("finds the account by its main or second address, in any case", async () => {
    prismaMock.user.findFirst.mockResolvedValue(account() as never);
    await emergencyResetAuthenticator(" Owner.Work@Example.com ", { apply: false });
    expect(prismaMock.user.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { OR: [{ email: { equals: "Owner.Work@Example.com", mode: "insensitive" } }, { secondaryEmail: { equals: "Owner.Work@Example.com", mode: "insensitive" } }] },
    }));
  });

  it("only reports without apply", async () => {
    prismaMock.user.findFirst.mockResolvedValue(account() as never);
    expect(await emergencyResetAuthenticator("owner@example.com", { apply: false })).toMatchObject({ status: "wouldReset", user: { role: "ADMIN", backupCodesLeft: 2 } });
    expect(prismaMock.user.update).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("clears it, then emails both addresses in the account's language", async () => {
    prismaMock.user.findFirst.mockResolvedValue(account() as never);
    expect(await emergencyResetAuthenticator("owner@example.com", { apply: true })).toMatchObject({ status: "reset", emailed: true });
    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { id: "admin-1" },
      data: { totpSecret: null, totpPendingSecret: null, totpEnabledAt: null, totpLastStep: null, totpBackupCodes: [] },
    });
    const mail = sendEmail.mock.calls[0][0];
    expect(mail.to).toEqual(["owner@example.com", "owner.work@example.com"]);
    expect(mail.subject).toBe("Anmeldung mit Authenticator-App ausgeschaltet");
  });

  it("the reset stands when the email fails", async () => {
    prismaMock.user.findFirst.mockResolvedValue(account({ locale: null }) as never);
    // How lib/email reports a send that failed.
    sendEmail.mockResolvedValue({ ok: false, error: "smtp down" });
    expect(await emergencyResetAuthenticator("owner@example.com", { apply: true })).toMatchObject({ status: "reset", emailed: false });
    expect(prismaMock.user.update).toHaveBeenCalled();
  });

  it("does nothing for an unknown address or an account without it", async () => {
    prismaMock.user.findFirst.mockResolvedValue(null);
    expect(await emergencyResetAuthenticator("nobody@example.com", { apply: true })).toEqual({ status: "notFound" });
    prismaMock.user.findFirst.mockResolvedValue(account({ totpEnabledAt: null }) as never);
    expect(await emergencyResetAuthenticator("owner@example.com", { apply: true })).toMatchObject({ status: "alreadyOff" });
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });
});
