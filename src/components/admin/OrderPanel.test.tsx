import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../messages/en.json";
import { OrderPanelButton, OrderPanelDrawer } from "./OrderPanel";
import { orderPeekAction, type OrderPeek } from "@/actions/order-panel";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/actions/order-panel", () => ({ orderPeekAction: vi.fn() }));
vi.mock("@/actions/orders", () => ({ markOrderShippedByAdmin: vi.fn(), markOrderHandedOverByAdmin: vi.fn(), markOrderDeliveredByAdmin: vi.fn() }));
vi.mock("@/components/providers/ConfirmProvider", () => ({ useConfirm: () => async () => true }));

const walkIn: OrderPeek = {
  id: "o1", orderNumber: "ORD-2026-0001", status: "PAID", market: "lk", currency: "LKR", paymentMethod: "CASH",
  createdAt: "2026-11-01T00:00:00Z", paidAt: "2026-11-01T00:00:00Z", shippedAt: null, deliveredAt: null,
  customer: { name: "", email: null, phone: "", registered: false }, address: ["Sri Lanka"],
  lines: [{ label: "Natural Wine Red Garnet", itemNumber: "G-000012", quantity: 1, unitPrice: 5000, lineTotal: 5000, image: null, href: "/admin/gems/g12" }],
  money: [{ key: "subtotal", amount: 5000 }], total: 5000,
  shipping: { carrier: null, trackingNumber: null, trackingUrl: null },
  flags: { needsShippingDetails: false, shippingToBeArranged: false, needsPointsApproval: false, manualSale: true, fromQuote: false, fromSourcing: false },
  canShip: true, canDeliver: false,
};

describe("OrderPanel", () => {
  it("shows the order beside the list, with shipping and hand-over as next steps", async () => {
    vi.mocked(orderPeekAction).mockResolvedValue(walkIn);
    const user = userEvent.setup();
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <OrderPanelButton id="o1" orderNumber="ORD-2026-0001" />
        <OrderPanelDrawer ids={["o1"]} />
      </NextIntlClientProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Open ORD-2026-0001 beside the list" }));
    expect(await screen.findByRole("heading", { name: "ORD-2026-0001" })).toBeInTheDocument();
    expect(screen.getByText("Natural Wine Red Garnet")).toBeInTheDocument();
    expect(screen.getByText("Manual Sale")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mark Shipped" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Mark delivered \(handed over\)/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open full order/ })).toHaveAttribute("href", "/admin/orders/o1");

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});
