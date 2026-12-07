import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { SaleForm } from "./SaleForm";
import { CostPriceField } from "./ListingLedgerFields";
import { createTradeSaleAction } from "@/actions/trade";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));
vi.mock("@/actions/trade", () => ({ createTradeSaleAction: vi.fn(), updateTradeSaleAction: vi.fn() }));
vi.mock("@/components/providers/ConfirmProvider", () => ({ useConfirm: () => vi.fn() }));
vi.mock("@/components/providers/ToastProvider", () => ({ useToast: () => vi.fn() }));

const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });

describe("SaleForm", () => {
  beforeEach(() => {
    push.mockClear();
    vi.mocked(createTradeSaleAction).mockReset();
  });

  it("sends the money, stones and expenses, shows the profit, then opens the sale", async () => {
    vi.mocked(createTradeSaleAction).mockResolvedValue({ ok: true, redirectTo: "/admin/ledger/s1" });
    const { container } = render(<SaleForm customers={[]} lots={[]} expenseTypes={["Travel"]} today="2026-12-07" />);
    type(screen.getByLabelText("What was sold"), "Yellow sapphire");
    type(screen.getByLabelText("Money received"), "8000");
    fireEvent.click(screen.getByText("Add stones"));
    type(screen.getByLabelText("Stones"), "Blue sapphires");
    // An estimate is for reference: it doesn't change the profit below.
    type(screen.getByLabelText("Estimated value"), "30000");
    fireEvent.click(screen.getByText("Add an expense"));
    type(screen.getByLabelText("Expense type"), "Travel");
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

  it("keeps what was typed and says what's wrong when refused", async () => {
    vi.mocked(createTradeSaleAction).mockResolvedValue({ ok: false, error: "Enter the money or the stones you received." });
    const { container } = render(<SaleForm customers={[]} lots={[]} expenseTypes={[]} today="2026-12-07" />);
    type(screen.getByLabelText("What was sold"), "Yellow sapphire");
    fireEvent.submit(container.querySelector("form")!);
    expect(await screen.findByText("Enter the money or the stones you received.")).toBeInTheDocument();
    expect(screen.getByLabelText("What was sold")).toHaveValue("Yellow sapphire");
  });
});

describe("CostPriceField", () => {
  const ledger = { lots: [], expenseTypes: ["Cutting"], lotId: "", costLines: [] };
  const submitted = (c: HTMLElement) => Object.fromEntries(new FormData(c.querySelector("form")!));

  it("switches from one total to named costs that add up, and back", () => {
    const { container } = render(<form><CostPriceField currency="LKR" initialTotal={5000} ledger={ledger}>Hint</CostPriceField></form>);
    expect(submitted(container)).toEqual({ costPrice: "5000", costLines: "[]" });

    fireEvent.click(screen.getByText("Break it down"));
    type(screen.getByLabelText("Cost 1 name"), "Rough");
    fireEvent.click(screen.getByText("Add a cost"));
    type(screen.getByLabelText("Cost 2 name"), "My own name");
    type(screen.getByLabelText("Cost 2 amount"), "800");
    expect(screen.getByText("Rs 5,800")).toBeInTheDocument();
    expect(submitted(container)).toEqual({ costPrice: "5800", costLines: JSON.stringify([{ label: "Rough", amount: "5000" }, { label: "My own name", amount: "800" }]) });

    fireEvent.click(screen.getByText("Enter one total"));
    expect(submitted(container)).toEqual({ costPrice: "5800", costLines: "[]" });
  });

  it("opens on the breakdown a listing already has", () => {
    render(<CostPriceField currency="USD" initialTotal={350} ledger={{ ...ledger, costLines: [{ label: "Rough", amount: 350 }] }}>Hint</CostPriceField>);
    expect(screen.getByLabelText("Cost 1 name")).toHaveValue("Rough");
  });
});
