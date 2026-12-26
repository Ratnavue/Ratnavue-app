import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ReactNode } from "react";
import { render as rtlRender, screen, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../messages/en.json";
import { SaleForm } from "./SaleForm";
import { CostPriceField, StonesField, stoneCosts } from "./ListingLedgerFields";
import type { SourceRow, StockOption } from "@/lib/stock-shared";
import { useState } from "react";
import { LotDialog } from "./LotForms";
import { createLotAction, createTradeSaleAction } from "@/actions/trade";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));
vi.mock("@/actions/trade", () => ({ createTradeSaleAction: vi.fn(), updateTradeSaleAction: vi.fn(), createLotAction: vi.fn() }));
vi.mock("@/actions/trade-payments", () => ({}));
vi.mock("@/actions/business-documents", () => ({}));
vi.mock("@/components/providers/ConfirmProvider", () => ({ useConfirm: () => vi.fn() }));
vi.mock("@/components/providers/ToastProvider", () => ({ useToast: () => vi.fn() }));

const render = (ui: React.ReactElement) =>
  rtlRender(ui, { wrapper: ({ children }: { children: ReactNode }) => <NextIntlClientProvider locale="en" messages={messages} timeZone="Asia/Colombo">{children}</NextIntlClientProvider> });
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
/** Picks an option in a searchable dropdown (components/ui/SearchableSelect). */
const choose = (name: string, option: string) => {
  fireEvent.focus(screen.getByRole("combobox", { name }));
  fireEvent.mouseDown(screen.getByRole("option", { name: option }));
};

const sapphire: StockOption = { id: "sapphire", lotId: "lot1", lotLabel: "LOT-0001 · Mixed", name: "Blue sapphire", unit: "PCS", available: 6, currency: "LKR", unitCost: 1000, costRate: null, topPrice: 2500, topFrom: "sale" };
const noStock = { stock: [], lkrPerUsd: 300, latestRates: { USD: 332.1 } };

describe("SaleForm", () => {
  beforeEach(() => {
    push.mockClear();
    vi.mocked(createTradeSaleAction).mockReset();
  });

  it("sends the money, stones and expenses, shows the profit, then opens the sale", async () => {
    vi.mocked(createTradeSaleAction).mockResolvedValue({ ok: true, redirectTo: "/admin/ledger/s1" });
    const { container } = render(<SaleForm customers={[]} {...noStock} expenseTypes={[{ group: "Running the business", names: ["Travel"] }]} today="2026-12-07" />);
    type(screen.getByLabelText("What was sold"), "Yellow sapphire");
    type(screen.getByLabelText("Money received"), "8000");
    fireEvent.click(screen.getByText("Add stones"));
    type(screen.getByLabelText("Stones"), "Blue sapphires");
    // An estimate is for reference: it doesn't change the profit below.
    type(screen.getByLabelText("Estimated value"), "30000");
    fireEvent.click(screen.getByText("Add an expense"));
    choose("Expense type", "Travel");
    type(screen.getByLabelText("Expense amount"), "500");
    expect(screen.getByText("Rs 7,500")).toBeInTheDocument();

    fireEvent.submit(container.querySelector("form")!);
    await waitFor(() => expect(push).toHaveBeenCalledWith("/admin/ledger/s1"));
    expect(createTradeSaleAction).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "DIRECT",
        soldAt: "2026-12-07",
        amount: "8000",
        currency: "LKR",
        stones: [expect.objectContaining({ name: "Blue sapphires", amount: 0, estimatedValue: "30000" })],
        expenses: [expect.objectContaining({ category: "Travel", amount: "500" })],
      }),
    );
  });

  it("sends stones from a lot without a cost of their own, and foreign money with its rate", async () => {
    vi.mocked(createTradeSaleAction).mockResolvedValue({ ok: true });
    const { container } = render(<SaleForm customers={[]} {...noStock} stock={[sapphire]} sources={[{ lotId: "lot1", itemId: "sapphire", quantity: "" }]} expenseTypes={[]} today="2026-12-07" />);
    expect(screen.queryByLabelText("What it cost me (optional)")).not.toBeInTheDocument();
    type(screen.getByLabelText("Quantity 1"), "2");
    expect(screen.getByText(/4 pcs left after this/)).toBeInTheDocument();

    type(screen.getByLabelText("Money received"), "100");
    fireEvent.focus(screen.getByLabelText("Currency"));
    fireEvent.click(screen.getByLabelText("Currency"));
    fireEvent.mouseDown(await screen.findByRole("option", { name: "USD" }));
    fireEvent.click(screen.queryByRole("option", { name: "USD" }) ?? document.body);
    fireEvent.click(await screen.findByText("Use the latest rate, 332.1"));
    expect(screen.getByText("Rs 33,210")).toBeInTheDocument();

    fireEvent.submit(container.querySelector("form")!);
    await waitFor(() => expect(createTradeSaleAction).toHaveBeenCalledWith(expect.objectContaining({ amount: "100", currency: "USD", exchangeRate: "332.1", costAmount: 0, sources: [{ itemId: "sapphire", quantity: "2" }] })));
  });

  it("keeps what was typed and says what's wrong when refused", async () => {
    vi.mocked(createTradeSaleAction).mockResolvedValue({ ok: false, error: "Enter the money or the stones you received." });
    const { container } = render(<SaleForm customers={[]} {...noStock} expenseTypes={[]} today="2026-12-07" />);
    type(screen.getByLabelText("What was sold"), "Yellow sapphire");
    fireEvent.submit(container.querySelector("form")!);
    expect(await screen.findByText("Enter the money or the stones you received.")).toBeInTheDocument();
    expect(screen.getByLabelText("What was sold")).toHaveValue("Yellow sapphire");
  });
});

describe("LotDialog", () => {
  it("asks for that day's rate on a lot bought in dollars", async () => {
    vi.mocked(createLotAction).mockResolvedValue({ ok: true });
    render(<LotDialog today="2026-12-07" latestRates={{ USD: 332.1 }} buttonLabel="Add a lot" />);
    fireEvent.click(screen.getByText("Add a lot"));
    type(screen.getByLabelText("Name"), "Bangkok parcel");
    type(screen.getByLabelText("Amount paid"), "1000");
    expect(screen.queryByLabelText(/Exchange rate/)).not.toBeInTheDocument();
    fireEvent.focus(screen.getByLabelText("Currency"));
    fireEvent.click(screen.getByLabelText("Currency"));
    fireEvent.mouseDown(await screen.findByRole("option", { name: "USD" }));
    fireEvent.click(screen.queryByRole("option", { name: "USD" }) ?? document.body);
    type(await screen.findByLabelText(/Exchange rate that day/), "330");
    expect(screen.getByText(/Comes to Rs 330,000/)).toBeInTheDocument();
    fireEvent.submit(screen.getByRole("dialog").querySelector("form")!);
    await waitFor(() => expect(createLotAction).toHaveBeenCalledWith(expect.objectContaining({ name: "Bangkok parcel", amount: "1000", currency: "USD", exchangeRate: "330" })));
  });
});

describe("CostPriceField", () => {
  const ledger = { stock: [sapphire], sources: [], lkrPerUsd: 300, expenseTypes: [{ group: "Stones & gem work", names: ["Stone purchase", "Cutting & polishing"] }], costLines: [], making: null };
  const submitted = (c: HTMLElement) => Object.fromEntries(new FormData(c.querySelector("form")!));

  it("switches from one total to typed costs that add up, and back", () => {
    const { container } = render(<form><CostPriceField currency="LKR" initialTotal={5000} ledger={ledger}>Hint</CostPriceField></form>);
    expect(submitted(container)).toEqual({ costPrice: "5000", costLines: "[]" });

    fireEvent.click(screen.getByText("Break it down"));
    // The types are a dropdown of the cost types, grouped by cluster.
    fireEvent.focus(screen.getByRole("combobox", { name: "Cost 1 type" }));
    expect(screen.getByText("Stones & gem work")).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole("option", { name: "Stone purchase" }));
    fireEvent.click(screen.getByText("Add a cost"));
    choose("Cost 2 type", "Cutting & polishing");
    type(screen.getByLabelText("Cost 2 amount"), "800");
    expect(screen.getByText("Rs 5,800")).toBeInTheDocument();
    expect(submitted(container)).toEqual({ costPrice: "5800", costLines: JSON.stringify([{ label: "Stone purchase", amount: "5000" }, { label: "Cutting & polishing", amount: "800" }]) });

    fireEvent.click(screen.getByText("Enter one total"));
    expect(submitted(container)).toEqual({ costPrice: "5800", costLines: "[]" });
  });

  it("adds the stones to the other costs, actual and predicted", () => {
    function Form() {
      const [sources, setSources] = useState<SourceRow[]>([{ lotId: "lot1", itemId: "sapphire", quantity: "2" }]);
      return (
        <form>
          <StonesField ledger={ledger} sources={sources} onChange={setSources} currency="LKR" />
          <CostPriceField currency="LKR" initialTotal={null} ledger={ledger} stones={stoneCosts(ledger, sources, "LKR")}>Hint</CostPriceField>
        </form>
      );
    }
    const { container } = render(<Form />);
    type(screen.getByLabelText("Other costs (LKR)"), "700");
    expect(screen.getByText("Rs 2,700")).toBeInTheDocument();
    expect(screen.getByText("Rs 5,700")).toBeInTheDocument();
    expect(submitted(container)).toMatchObject({ costPrice: "700", stockSources: JSON.stringify([{ lotId: "lot1", itemId: "sapphire", quantity: "2" }]) });

    type(screen.getByLabelText("Quantity 1"), "7");
    expect(screen.getByRole("alert")).toHaveTextContent('Only 6 pcs of "Blue sapphire" left.');
    fireEvent.click(screen.getByLabelText("Remove line"));
    expect(screen.getByLabelText("Cost Price (LKR)")).toBeInTheDocument();
    expect(submitted(container).stockSources).toBe("[]");
  });

  it("doesn't put a saved total, which includes the stones, back in as other costs", () => {
    const sources = [{ lotId: "lot1", itemId: "sapphire", quantity: "2" }];
    render(<CostPriceField currency="LKR" initialTotal={2000} ledger={{ ...ledger, sources }} stones={stoneCosts(ledger, sources, "LKR")}>Hint</CostPriceField>);
    expect(screen.getByLabelText("Other costs (LKR)")).toHaveValue(null);
  });

  it("opens on the breakdown a listing already has, keeping a type no longer on the list", () => {
    render(<CostPriceField currency="USD" initialTotal={350} ledger={{ ...ledger, costLines: [{ label: "Cutting & polishing", amount: 300 }, { label: "Rough", amount: 50 }] }}>Hint</CostPriceField>);
    expect(screen.getByRole("combobox", { name: "Cost 1 type" })).toHaveValue("Cutting & polishing");
    expect(screen.getByRole("combobox", { name: "Cost 2 type" })).toHaveValue("Rough (not on the list)");
  });
});
