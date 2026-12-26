import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { AdminCommandPalette, openAdminPalette } from "./AdminCommandPalette";
import messages from "../../../messages/en.json";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => "/admin" }));
const search = vi.fn(async (q: string) => (q.startsWith("G-") ? [{ kind: "gem", href: "/admin/gems/g1", title: "Blue sapphire 2.1ct", sub: "G-000123 · AVAILABLE" }] : []));
vi.mock("@/actions/admin-nav", () => ({ searchAdminRecordsAction: (q: string) => search(q) }));

function renderPalette(role = "ADMIN", staffPermissions: string[] = []) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <AdminCommandPalette role={role} staffPermissions={staffPermissions} />
    </NextIntlClientProvider>,
  );
}

describe("the Ctrl K search", () => {
  beforeEach(() => {
    push.mockClear();
    localStorage.clear();
  });

  it("opens on Ctrl K, finds a page, and Enter opens it", () => {
    renderPalette();
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    const box = screen.getByRole("combobox");
    fireEvent.change(box, { target: { value: "suppliers" } });
    expect(screen.getByRole("option", { name: /Suppliers/ })).toBeTruthy();
    fireEvent.keyDown(box, { key: "Enter" });
    expect(push).toHaveBeenCalledWith("/admin/suppliers");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("finds records by item number", async () => {
    vi.useFakeTimers();
    renderPalette();
    act(() => openAdminPalette());
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "G-123" } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    vi.useRealTimers();
    await waitFor(() => expect(screen.getByRole("option", { name: /Blue sapphire 2\.1ct/ })).toBeTruthy());
    expect(search).toHaveBeenCalledWith("G-123");
  });

  it("offers a staff member only their own pages and no admin-only tasks", () => {
    renderPalette("STAFF", ["catalog"]);
    act(() => openAdminPalette());
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "suppliers" } });
    expect(screen.queryByRole("option", { name: /Suppliers/ })).toBeNull();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "" } });
    expect(screen.getByRole("option", { name: /Add a gemstone/ })).toBeTruthy();
    expect(screen.queryByRole("option", { name: /Record a manual sale/ })).toBeNull();
  });

  it("closes on Escape", () => {
    renderPalette();
    act(() => openAdminPalette());
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
