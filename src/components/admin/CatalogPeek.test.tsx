import { describe, it, expect, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../messages/en.json";
import { CatalogPeekButton, CatalogPeekDrawer } from "./CatalogPeek";
import { catalogPeekAction, type CatalogPeek } from "@/actions/catalog-peek";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("@/actions/catalog-peek", () => ({ catalogPeekAction: vi.fn() }));
vi.mock("@/actions/catalog-admin", () => ({ bulkSetCatalogStatus: vi.fn() }));

const gem = (id: string, name: string): CatalogPeek => ({
  kind: "gemstone", id, itemNumber: `G-00000${id}`, name, slug: name.toLowerCase(), market: "intl", listingStatus: "LIVE", stockStatus: "AVAILABLE",
  isFeatured: false, images: [], facts: [{ label: "cut", value: "Oval" }], specialties: ["Unheated"], variants: [], retailPrice: 1200, lkrRetailPrice: null,
  costPrice: 400, certificate: { lab: "GIA", number: "123", hasFile: true }, description: null, visitors: 3, createdAt: "2026-01-02T00:00:00Z", updatedAt: "2026-02-03T00:00:00Z",
});

function renderList() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <CatalogPeekButton id="1" name="Blue" />
      <CatalogPeekDrawer kind="gemstone" ids={["1", "2"]} />
    </NextIntlClientProvider>,
  );
}

describe("CatalogPeek", () => {
  it("opens on the eye button with the item's details, and steps with the arrow keys", async () => {
    vi.mocked(catalogPeekAction).mockImplementation(async (_k, id) => (id === "1" ? gem("1", "Blue") : gem("2", "Pink")));
    const user = userEvent.setup();
    renderList();

    await user.click(screen.getByRole("button", { name: "Quick view of Blue" }));
    expect(await screen.findByRole("heading", { name: "Blue" })).toBeInTheDocument();
    expect(screen.getByText("Oval")).toBeInTheDocument();
    expect(screen.getByText("Unheated")).toBeInTheDocument();
    expect(screen.getByText("GIA")).toBeInTheDocument();
    expect(screen.getByText("1 of 2")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Edit/ })).toHaveAttribute("href", "/admin/gems/1");
    expect(screen.getByRole("link", { name: /View in store/ })).toHaveAttribute("href", "/gems/blue");

    await user.keyboard("{ArrowRight}");
    expect(await screen.findByRole("heading", { name: "Pink" })).toBeInTheDocument();
    expect(catalogPeekAction).toHaveBeenLastCalledWith("gemstone", "2");

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("says so when the item can't be shown", async () => {
    vi.mocked(catalogPeekAction).mockResolvedValue(null);
    const user = userEvent.setup();
    renderList();
    await user.click(screen.getByRole("button", { name: "Quick view of Blue" }));
    expect(await screen.findByText(/This item is gone/)).toBeInTheDocument();
    await act(async () => {});
  });
});
