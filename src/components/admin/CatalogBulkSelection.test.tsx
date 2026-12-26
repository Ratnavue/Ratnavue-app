import { describe, it, expect, vi } from "vitest";
import { render as rtlRender, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../messages/en.json";

// The form's words come from messages/en.json.
const render = (ui: React.ReactElement) =>
  rtlRender(ui, { wrapper: ({ children }) => <NextIntlClientProvider locale="en" messages={messages}>{children}</NextIntlClientProvider> });
import userEvent from "@testing-library/user-event";
import { CatalogBulkSelectionProvider, CatalogRowCheckbox, CatalogBulkToolbar, CatalogSelectAll } from "./CatalogBulkSelection";
import { TOAST_EVENT, type ToastInput } from "@/lib/admin-toast";
import { bulkSetCatalogStatus } from "@/actions/catalog-admin";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/actions/catalog-admin", () => ({ bulkSetCatalogStatus: vi.fn() }));

function renderTable() {
  return render(
    <CatalogBulkSelectionProvider>
      <CatalogBulkToolbar kind="gemstone" />
      <CatalogRowCheckbox id="gem-1" />
      <CatalogRowCheckbox id="gem-2" />
    </CatalogBulkSelectionProvider>,
  );
}

describe("CatalogBulkSelection", () => {
  it("shows the toolbar only once a row is checked, with the right count", async () => {
    const user = userEvent.setup();
    renderTable();

    expect(screen.queryByText(/selected/)).not.toBeInTheDocument();

    const [row1] = screen.getAllByLabelText("Select row");
    await user.click(row1);

    expect(screen.getByText("1 selected")).toBeInTheDocument();
  });

  it("passes every checked id to the bulk action and clears selection on success", async () => {
    vi.mocked(bulkSetCatalogStatus).mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    renderTable();

    const [row1, row2] = screen.getAllByLabelText("Select row");
    await user.click(row1);
    await user.click(row2);
    await user.click(screen.getByRole("button", { name: "Draft" }));

    expect(bulkSetCatalogStatus).toHaveBeenCalledWith("gemstone", ["gem-1", "gem-2"], "DRAFT");
    await waitFor(() => expect(screen.queryByText(/selected/)).not.toBeInTheDocument());
  });

  it("shows an error and keeps the selection when the action is declined", async () => {
    vi.mocked(bulkSetCatalogStatus).mockResolvedValue({ ok: false, error: "Nothing selected." });
    const user = userEvent.setup();
    renderTable();

    await user.click(screen.getAllByLabelText("Select row")[0]);
    await user.click(screen.getByRole("button", { name: "Live" }));

    await waitFor(() => expect(screen.getByText("Nothing selected.")).toBeInTheDocument());
    expect(screen.getByText("1 selected")).toBeInTheDocument();
  });

  function renderWithItems() {
    const items = [
      { id: "a", status: "DRAFT" as const },
      { id: "b", status: "LIVE" as const },
      { id: "c", status: "FINISHED" as const },
      { id: "d", status: "DRAFT" as const },
    ];
    return render(
      <CatalogBulkSelectionProvider items={items}>
        <CatalogSelectAll />
        <CatalogBulkToolbar kind="jewelry" />
        {items.map((i) => <CatalogRowCheckbox key={i.id} id={i.id} />)}
      </CatalogBulkSelectionProvider>,
    );
  }

  it("ticks every row on the page from the header box, and none on a second click", async () => {
    const user = userEvent.setup();
    renderWithItems();
    await user.click(screen.getByLabelText("Select all on this page"));
    expect(screen.getByText("4 selected")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Select all on this page"));
    expect(screen.queryByText(/selected/)).not.toBeInTheDocument();
  });

  it("shift-click ticks every row between the last click and this one", async () => {
    const user = userEvent.setup();
    renderWithItems();
    const rows = screen.getAllByLabelText("Select row");
    await user.click(rows[0]);
    await user.keyboard("{Shift>}");
    await user.click(rows[3]);
    await user.keyboard("{/Shift}");
    expect(screen.getByText("4 selected")).toBeInTheDocument();
  });

  it("Esc clears the ticks", async () => {
    const user = userEvent.setup();
    renderWithItems();
    await user.click(screen.getAllByLabelText("Select row")[1]);
    await user.keyboard("{Escape}");
    expect(screen.queryByText(/selected/)).not.toBeInTheDocument();
  });

  it("says what changed, and Undo puts each row back to its own status", async () => {
    vi.mocked(bulkSetCatalogStatus).mockReset();
    vi.mocked(bulkSetCatalogStatus).mockResolvedValue({ ok: true });
    const toasts: ToastInput[] = [];
    const listen = (e: Event) => toasts.push((e as CustomEvent<ToastInput>).detail);
    window.addEventListener(TOAST_EVENT, listen);
    const user = userEvent.setup();
    renderWithItems();
    await user.click(screen.getByLabelText("Select all on this page"));
    await user.click(screen.getByRole("button", { name: "Live" }));

    await waitFor(() => expect(toasts).toHaveLength(1));
    expect(bulkSetCatalogStatus).toHaveBeenCalledWith("jewelry", ["a", "b", "c", "d"], "LIVE");
    expect(toasts[0].message).toBe("4 items set to Live.");
    await toasts[0].action!.run();
    // "b" was already Live, so only the others go back: Draft (a, d) and Finished (c).
    expect(bulkSetCatalogStatus).toHaveBeenCalledWith("jewelry", ["a", "d"], "DRAFT");
    expect(bulkSetCatalogStatus).toHaveBeenCalledWith("jewelry", ["c"], "FINISHED");
    expect(bulkSetCatalogStatus).toHaveBeenCalledTimes(3);
    window.removeEventListener(TOAST_EVENT, listen);
  });
});
