import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock, cancelMock } = vi.hoisted(() => ({
  prismaMock: { order: { findUnique: vi.fn() } },
  cancelMock: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/orders", () => ({ cancelPendingOrder: cancelMock }));

import { cancelOwnUnpaidCardOrder } from "@/lib/checkout-cancel";

const unpaidCard = { userId: "u1", status: "PENDING_PAYMENT", paymentMethod: "PAYHERE_CARD" };

describe("cancelOwnUnpaidCardOrder", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cancelMock.mockResolvedValue({ cancelled: true });
  });

  it("cancels the customer's own unpaid card order, without notifying them of their own action", async () => {
    prismaMock.order.findUnique.mockResolvedValue(unpaidCard);
    expect(await cancelOwnUnpaidCardOrder("o1", "u1")).toEqual({ cancelled: true });
    expect(cancelMock).toHaveBeenCalledWith("o1", { notifyCustomer: false });
  });

  it("leaves someone else's order alone", async () => {
    prismaMock.order.findUnique.mockResolvedValue(unpaidCard);
    expect(await cancelOwnUnpaidCardOrder("o1", "u2")).toEqual({ cancelled: false });
    expect(cancelMock).not.toHaveBeenCalled();
  });

  it("never cancels a paid order, or a bank transfer or cash-on-delivery order", async () => {
    for (const order of [{ ...unpaidCard, status: "PAID" }, { ...unpaidCard, paymentMethod: "WIRE_TRANSFER" }, { ...unpaidCard, paymentMethod: "COD" }]) {
      prismaMock.order.findUnique.mockResolvedValue(order);
      expect(await cancelOwnUnpaidCardOrder("o1", "u1")).toEqual({ cancelled: false });
    }
    prismaMock.order.findUnique.mockResolvedValue(null);
    expect(await cancelOwnUnpaidCardOrder("missing", "u1")).toEqual({ cancelled: false });
    expect(cancelMock).not.toHaveBeenCalled();
  });
});
