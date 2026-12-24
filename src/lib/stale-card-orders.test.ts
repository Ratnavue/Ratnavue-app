import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/test/prisma-mock";
import { cancelStaleCardOrders, sweepStaleCardOrders, resetSweepClock, CARD_ORDER_TIMEOUT_HOURS } from "@/lib/stale-card-orders";
import { cancelPendingOrder } from "@/lib/orders";

vi.mock("@/lib/orders", () => ({ cancelPendingOrder: vi.fn() }));

const NOW = new Date("2026-12-24T12:00:00Z");

beforeEach(() => {
  vi.mocked(cancelPendingOrder).mockReset();
  resetSweepClock();
});

describe("cancelStaleCardOrders", () => {
  it("looks only for checkout card orders unpaid past the timeout", async () => {
    prismaMock.order.findMany.mockResolvedValue([]);

    await cancelStaleCardOrders(NOW);

    expect(prismaMock.order.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        status: "PENDING_PAYMENT",
        paymentMethod: "PAYHERE_CARD",
        createdAt: { lt: new Date(NOW.getTime() - CARD_ORDER_TIMEOUT_HOURS * 3600_000) },
        quoteRequestId: null,
        sourcingRequestId: null,
        auctionId: null,
      },
    }));
  });

  it("cancels each one quietly and counts only those actually cancelled", async () => {
    prismaMock.order.findMany.mockResolvedValue([{ id: "a" }, { id: "b" }, { id: "c" }] as never);
    vi.mocked(cancelPendingOrder)
      .mockResolvedValueOnce({ cancelled: true })
      .mockResolvedValueOnce({ cancelled: false })
      .mockRejectedValueOnce(new Error("boom"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await cancelStaleCardOrders(NOW);

    expect(result).toEqual({ cancelled: 1 });
    expect(cancelPendingOrder).toHaveBeenCalledTimes(3);
    expect(cancelPendingOrder).toHaveBeenCalledWith("a", { notifyCustomer: false });
  });
});

describe("sweepStaleCardOrders", () => {
  it("runs at most once every few minutes", async () => {
    prismaMock.order.findMany.mockResolvedValue([]);

    await sweepStaleCardOrders();
    await sweepStaleCardOrders();

    expect(prismaMock.order.findMany).toHaveBeenCalledTimes(1);
  });

  it("never fails the page that called it", async () => {
    prismaMock.order.findMany.mockRejectedValue(new Error("db down"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(sweepStaleCardOrders()).resolves.toBeUndefined();
  });
});
