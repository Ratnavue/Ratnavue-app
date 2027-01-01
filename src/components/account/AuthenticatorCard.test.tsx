import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import de from "../../../messages/de.json";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
const actions = vi.hoisted(() => ({
  startAuthenticatorSetup: vi.fn(),
  confirmAuthenticatorSetup: vi.fn(),
  turnOffAuthenticator: vi.fn(),
  renewBackupCodes: vi.fn(),
  cancelAuthenticatorSetup: vi.fn(),
}));
vi.mock("@/actions/authenticator", () => actions);

import { AuthenticatorCard } from "./AuthenticatorCard";

const a = de.account.authenticator;
const card = (props: Parameters<typeof AuthenticatorCard>[0]) =>
  render(<NextIntlClientProvider locale="de" messages={de}><AuthenticatorCard {...props} /></NextIntlClientProvider>);

describe("AuthenticatorCard (German)", () => {
  it("walks through setup: password, QR code and key, then the backup codes", async () => {
    actions.startAuthenticatorSetup.mockResolvedValue({ ok: true, qr: "data:image/png;base64,AAAA", secret: "ABCD EFGH" });
    actions.confirmAuthenticatorSetup.mockResolvedValue({ ok: true, backupCodes: ["abcd-efgh", "jkmn-pqrs"] });
    card({ enabledOn: null, backupLeft: 0, hasPassword: true });

    fireEvent.click(screen.getByRole("button", { name: a.setUp }));
    fireEvent.change(screen.getByLabelText(de.account.twoFactor.confirmLabel), { target: { value: "pw" } });
    fireEvent.click(screen.getByRole("button", { name: a.continue }));

    expect(await screen.findByAltText(a.qrAlt)).toBeTruthy();
    expect(screen.getByText("ABCD EFGH")).toBeTruthy();
    expect(actions.startAuthenticatorSetup).toHaveBeenCalledWith("pw");

    fireEvent.change(screen.getByLabelText(a.enterCode), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: a.confirm }));
    expect(await screen.findByText(a.codesTitle)).toBeTruthy();
    expect(screen.getByText("abcd-efgh")).toBeTruthy();
    expect(actions.confirmAuthenticatorSetup).toHaveBeenCalledWith("123456");
  });

  it("when on, shows since when and the backup codes left, and turning off asks for a code", async () => {
    actions.turnOffAuthenticator.mockResolvedValue({ ok: false, error: "Falscher Code" });
    card({ enabledOn: "2.1.2027", backupLeft: 7, hasPassword: true });
    expect(screen.getByText("Aktiv seit 2.1.2027 · 7 Backup-Codes übrig")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: a.turnOff }));
    fireEvent.change(screen.getByLabelText(de.account.twoFactor.confirmLabel), { target: { value: "pw" } });
    fireEvent.change(screen.getByLabelText(a.codeOrBackup), { target: { value: "000000" } });
    fireEvent.click(screen.getAllByRole("button", { name: a.turnOff })[0]);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Falscher Code"));
    expect(actions.turnOffAuthenticator).toHaveBeenCalledWith("pw", "000000");
  });

  it("warns when 2 or fewer backup codes are left, not before", () => {
    const { unmount } = card({ enabledOn: "2.1.2027", backupLeft: 3, hasPassword: true });
    expect(screen.queryByText(/Nur noch/)).toBeNull();
    unmount();
    card({ enabledOn: "2.1.2027", backupLeft: 2, hasPassword: true });
    expect(screen.getByRole("status").textContent).toContain("Nur noch 2 Backup-Codes übrig.");
  });

  it("explains that a Google-only account needs a password first", () => {
    card({ enabledOn: null, backupLeft: 0, hasPassword: false });
    expect(screen.getByText(a.bodyGoogle)).toBeTruthy();
    expect(screen.queryByRole("button", { name: a.setUp })).toBeNull();
  });
});
