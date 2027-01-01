import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import de from "../../../messages/de.json";
import { PromoterMemos, type MemoRow } from "./PromoterMemos";
import { cancelScheduledMemoAction, returnMemoItemsAction, startMemoAction } from "@/actions/promoter-memos";
import { ConfirmProvider } from "@/components/providers/ConfirmProvider";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/actions/promoter-memos", () => ({ createMemoAction: vi.fn(), returnMemoItemsAction: vi.fn(), sellMemoItemAction: vi.fn(), startMemoAction: vi.fn(), cancelScheduledMemoAction: vi.fn() }));
vi.mock("@/actions/manual-sale", () => ({ searchAvailableCatalogItems: vi.fn().mockResolvedValue([]) }));

const memo: MemoRow = {
  id: "memo-1",
  number: "OUT-2027-0001",
  market: "lk",
  customerName: "Nimal",
  customerEmail: "nimal@example.com",
  customerPhone: null,
  note: null,
  dueBack: "2026-12-20T00:00:00.000Z",
  createdAt: "2026-12-15T00:00:00.000Z",
  items: [
    { id: "i1", label: "Blue Sapphire", description: null, value: 250000, listed: true, status: "OUT", salePrice: null, orderId: null },
    { id: "i2", label: "Gold ring", description: "18k", value: 90000, listed: false, status: "OUT", salePrice: null, orderId: null },
    { id: "i3", label: "Ruby", description: null, value: null, listed: true, status: "SOLD", salePrice: 120000, orderId: "o1" },
  ],
};

function renderMemos(memos: MemoRow[]) {
  return render(
    <NextIntlClientProvider locale="de" messages={de} timeZone="Asia/Colombo">
      <ConfirmProvider>
        <PromoterMemos promoterId="p1" memos={memos} />
      </ConfirmProvider>
    </NextIntlClientProvider>,
  );
}

describe("PromoterMemos (German)", () => {
  beforeEach(() => {
    vi.mocked(returnMemoItemsAction).mockReset();
    refresh.mockClear();
  });

  it("says when nothing is out, and opens the form in German", async () => {
    renderMemos([]);
    expect(screen.getByText(de.admin.salesReferrals.memo.none)).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: de.admin.salesReferrals.memo.new }));
    expect(screen.getByLabelText(de.admin.salesReferrals.memo.customerName)).toBeTruthy();
    expect(screen.getByRole("button", { name: de.admin.salesReferrals.memo.record })).toBeTruthy();
  });

  it("shows each item's state and marks the ticked ones received back", async () => {
    vi.mocked(returnMemoItemsAction).mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    renderMemos([memo]);
    expect(screen.getByText(/OUT-2027-0001/)).toBeTruthy();
    expect(screen.getByText(/überfällig seit/)).toBeTruthy();
    expect(screen.getAllByText(de.admin.salesReferrals.memo.status.OUT)).toHaveLength(2);
    expect(screen.getByText(/Verkauft für/)).toBeTruthy();

    await user.click(screen.getByLabelText("Gold ring"));
    await user.click(screen.getByRole("button", { name: "1 als zurückerhalten markieren" }));
    expect(returnMemoItemsAction).toHaveBeenCalledWith("p1", "memo-1", ["i2"]);
  });

  it("shows a scheduled list as held, with mark-out-now and cancel instead of return and sell", async () => {
    vi.mocked(startMemoAction).mockResolvedValue({ ok: true });
    vi.mocked(cancelScheduledMemoAction).mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    const m = de.admin.salesReferrals.memo;
    renderMemos([{ ...memo, items: memo.items.slice(0, 2), goesOutOn: "2027-01-15", wentOutAt: null, cancelledAt: null }]);

    expect(screen.getByText("Geplant für 15.1.2027")).toBeTruthy();
    expect(screen.queryByText(/überfällig/)).toBeNull();
    expect(screen.getAllByText(m.status.HELD)).toHaveLength(2);
    expect(screen.queryByRole("button", { name: m.markSold })).toBeNull();
    expect(screen.queryByLabelText("Gold ring")).toBeNull();

    await user.click(screen.getByRole("button", { name: m.startNow }));
    // The confirm dialog's own button, with the same label.
    await user.click(screen.getAllByRole("button", { name: m.startNow }).at(-1)!);
    expect(startMemoAction).toHaveBeenCalledWith("p1", "memo-1");

    await user.click(screen.getByRole("button", { name: m.cancelPlan }));
    await user.click(screen.getAllByRole("button", { name: m.cancelPlan }).at(-1)!);
    expect(cancelScheduledMemoAction).toHaveBeenCalledWith("p1", "memo-1");
  });

  it("opens the form with a go-out day that switches the button to scheduling", async () => {
    const user = userEvent.setup();
    const m = de.admin.salesReferrals.memo;
    renderMemos([]);
    await user.click(screen.getByRole("button", { name: m.new }));
    const goes = screen.getByLabelText(m.goesOutOn);
    fireEvent.change(goes, { target: { value: "2099-01-01" } });
    expect(screen.getByRole("button", { name: m.schedule })).toBeTruthy();
    expect(screen.getByText(m.goesOutLater)).toBeTruthy();
  });
});
