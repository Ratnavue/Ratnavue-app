import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../messages/en.json";
import { OrderShipSelection, OrderShipBar, OrderRowCheckbox, OrderSelectAll, type ShippableOrder } from "./OrderBulkShip";
import { bulkShipOrdersAction } from "@/actions/orders";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/actions/orders", () => ({ bulkShipOrdersAction: vi.fn() }));

const orders: ShippableOrder[] = [
  { id: "o1", orderNumber: "ORD-1", customer: "a@x.com", shipTo: "Colombo, LK" },
  { id: "o2", orderNumber: "ORD-2", customer: "b@x.com", shipTo: "Kandy, LK" },
];

function renderList() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <OrderShipSelection items={orders}>
        <OrderSelectAll />
        <OrderShipBar />
        {orders.map((o) => <OrderRowCheckbox key={o.id} id={o.id} orderNumber={o.orderNumber} />)}
      </OrderShipSelection>
    </NextIntlClientProvider>,
  );
}

describe("bulk ship", () => {
  beforeEach(() => {
    vi.mocked(bulkShipOrdersAction).mockReset();
    window.localStorage.clear();
  });

  it("ships every ticked order with its own tracking number and the shared carrier", async () => {
    vi.mocked(bulkShipOrdersAction).mockResolvedValue([{ orderId: "o1", ok: true }, { orderId: "o2", ok: true }]);
    const user = userEvent.setup();
    renderList();
    await user.click(screen.getByLabelText("Select all on this page"));
    await user.click(screen.getByRole("button", { name: "Ship selected" }));

    await user.type(screen.getByLabelText("Carrier (for every order)"), "DHL");
    await user.type(screen.getByLabelText("Tracking number for ORD-1"), "T1{Enter}");
    // Enter moved on to the next order's box (as a barcode scanner would).
    expect(screen.getByLabelText("Tracking number for ORD-2")).toHaveFocus();
    await user.keyboard("T2");
    await user.type(screen.getByLabelText("Carrier for ORD-2"), "FedEx");
    await user.click(screen.getByRole("button", { name: "Mark 2 shipped" }));

    await waitFor(() => expect(bulkShipOrdersAction).toHaveBeenCalledWith([
      { orderId: "o1", carrier: "DHL", trackingNumber: "T1", trackingUrl: undefined },
      { orderId: "o2", carrier: "FedEx", trackingNumber: "T2", trackingUrl: undefined },
    ]));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.queryByText(/selected/)).not.toBeInTheDocument();
    expect(window.localStorage.getItem("admin-last-carrier")).toBe("DHL");
  });

  it("asks for every tracking number before sending anything", async () => {
    const user = userEvent.setup();
    renderList();
    await user.click(screen.getByLabelText("Select all on this page"));
    await user.click(screen.getByRole("button", { name: "Ship selected" }));
    await user.type(screen.getByLabelText("Carrier (for every order)"), "DHL");
    await user.type(screen.getByLabelText("Tracking number for ORD-1"), "T1");
    await user.click(screen.getByRole("button", { name: "Mark 2 shipped" }));
    expect(screen.getByText("Enter a tracking number for every order.")).toBeInTheDocument();
    expect(bulkShipOrdersAction).not.toHaveBeenCalled();
  });

  it("keeps the orders that didn't ship, each with its reason", async () => {
    vi.mocked(bulkShipOrdersAction).mockResolvedValue([{ orderId: "o1", ok: true }, { orderId: "o2", ok: false, error: "Only a paid order can be marked shipped." }]);
    const user = userEvent.setup();
    renderList();
    await user.click(screen.getByLabelText("Select all on this page"));
    await user.click(screen.getByRole("button", { name: "Ship selected" }));
    await user.type(screen.getByLabelText("Carrier (for every order)"), "DHL");
    await user.type(screen.getByLabelText("Tracking number for ORD-1"), "T1");
    await user.type(screen.getByLabelText("Tracking number for ORD-2"), "T2");
    await user.click(screen.getByRole("button", { name: "Mark 2 shipped" }));

    expect(await screen.findByText("Only a paid order can be marked shipped.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Tracking number for ORD-1")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mark 1 shipped" })).toBeInTheDocument();
  });
});
