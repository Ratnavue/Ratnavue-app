import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../messages/en.json";
import { AdminSidebar, type NavCounts } from "./AdminSidebar";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/orders", useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/actions/admin-nav", () => ({ navCountsAction: vi.fn(async () => ({})) }));
vi.mock("@/actions/auth", () => ({ signOutAction: vi.fn() }));
vi.mock("@/actions/locale", () => ({ setLocaleAction: vi.fn() }));

const props = {
  role: "ADMIN",
  language: { locale: "en", customLocales: [] },
  user: { name: "Admin", role: "Admin" },
  openAreas: null,
};

function sidebar(counts: NavCounts) {
  return (
    <NextIntlClientProvider locale="en" messages={messages}>
      <AdminSidebar {...props} counts={counts} />
    </NextIntlClientProvider>
  );
}

describe("AdminSidebar counts", () => {
  it("takes the new counts as soon as the page is refreshed with them", () => {
    const { rerender } = render(sidebar({ "/admin/orders": { count: 1, urgent: true } }));
    expect(screen.getAllByText("1").length).toBeGreaterThan(0);
    // The order was marked delivered: the refreshed layout sends no count for Orders.
    rerender(sidebar({}));
    expect(screen.queryAllByText("1")).toHaveLength(0);
  });
});
