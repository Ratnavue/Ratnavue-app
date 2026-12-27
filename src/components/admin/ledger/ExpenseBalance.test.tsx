import { describe, it, expect, vi } from "vitest";
import type { ReactNode } from "react";
import { render as rtlRender, screen, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../messages/en.json";
import { ExpenseBalance } from "./ExpenseBalance";
import { oweExpenseAction } from "@/actions/trade-payments";
import { expensePay } from "@/lib/expense-pay";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/actions/trade-payments", () => ({ oweExpenseAction: vi.fn(), addPaymentAction: vi.fn(), deletePaymentAction: vi.fn(), setPayInPartsAction: vi.fn(), attachFileAction: vi.fn() }));
vi.mock("@/lib/client-upload", () => ({ uploadPrivateFile: vi.fn() }));
vi.mock("@/components/providers/ConfirmProvider", () => ({ useConfirm: () => vi.fn() }));
vi.mock("@/components/providers/ToastProvider", () => ({ useToast: () => vi.fn() }));

const render = (ui: React.ReactElement) =>
  rtlRender(ui, { wrapper: ({ children }: { children: ReactNode }) => <NextIntlClientProvider locale="en" messages={messages} timeZone="Asia/Colombo">{children}</NextIntlClientProvider> });

const expense = { amount: 27000, currency: "LKR", payInParts: false, dueOn: null, payments: [] };
const payment = { id: "p1", amount: 13000, paidOn: new Date("2026-12-10T00:00:00Z"), method: "cash", reference: null, note: null, fileKey: null };

describe("ExpenseBalance", () => {
  it("shows nothing for a lot's or a tax expense paid in full", () => {
    const { container } = render(<ExpenseBalance id="e1" pay={expensePay({ ...expense, lotId: "l1" })} spentOn="2026-12-10" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("turns one paid in full into one owed, with what was paid so far", async () => {
    vi.mocked(oweExpenseAction).mockResolvedValue({ ok: true });
    render(<ExpenseBalance id="e1" pay={expensePay(expense)} spentOn="2026-12-10" />);
    fireEvent.click(screen.getByText("Not fully paid?"));
    fireEvent.change(screen.getByLabelText("Paid so far (LKR)"), { target: { value: "13000" } });
    fireEvent.change(screen.getByLabelText(/rest due/i), { target: { value: "2027-01-31" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(oweExpenseAction).toHaveBeenCalledWith("e1", expect.objectContaining({ paidSoFar: "13000", paidOn: "2026-12-10", dueOn: "2027-01-31", method: "cash" })));
  });

  it("shows what's still owed and the payments so far", () => {
    render(<ExpenseBalance id="e1" pay={expensePay({ ...expense, payInParts: true, payments: [payment] })} spentOn="2026-12-10" />);
    expect(screen.getByText(/Rs 14,000/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("1 payment"));
    expect(screen.getByText("Rs 13,000")).toBeInTheDocument();
    expect(screen.getByText("Hide payments")).toBeInTheDocument();
  });
});
