import { describe, it, expect, vi } from "vitest";
import { prismaMock } from "@/test/prisma-mock";
import { finalizePaidOrder, cancelPendingOrder, revertOrderToUnpaid } from "@/lib/orders";
import { balanceDue, isFullyPaid, sumPayments } from "@/lib/payment-ledger";
import { changeOrderStatus, movePayment, recordPayment, statusChangesFrom } from "@/lib/payments";

vi.mock("@/lib/orders", () => ({
  finalizePaidOrder: vi.fn(async () => ({ alreadyPaid: false })),
  cancelPendingOrder: vi.fn(async () => ({ cancelled: true })),
  revertOrderToUnpaid: vi.fn(async () => ({ ok: true })),
  recomputeJewelryAvailability: vi.fn(async () => undefined),
}));

const actor = { id: "admin-1", role: "ADMIN" as const };

function order(overrides: Record<string, unknown> = {}) {
  return {
    id: "o1",
    orderNumber: "ORD-2026-0001",
    total: 1000,
    currency: "LKR",
    status: "PENDING_PAYMENT",
    paymentMethod: "CASH",
    needsShippingDetails: false,
    paidAt: null,
    auctionId: null,
    payments: [] as { id: string; amount: number }[],
    items: [] as unknown[],
    ...overrides,
  };
}

describe("payment ledger arithmetic", () => {
  it("sums to the cent and never goes negative", () => {
    expect(sumPayments([{ amount: 0.1 }, { amount: 0.2 }])).toBe(0.3);
    expect(balanceDue(100, [{ amount: 60 }, { amount: 50 }])).toBe(0);
    expect(isFullyPaid(100, [{ amount: 99.996 }])).toBe(true);
    expect(isFullyPaid(100, [{ amount: 99.9 }])).toBe(false);
  });
});

describe("recordPayment", () => {
  it("records a part-payment and leaves the order open", async () => {
    prismaMock.order.findUnique.mockResolvedValueOnce(order() as never).mockResolvedValueOnce(order({ payments: [{ id: "p1", amount: 300 }] }) as never);

    const result = await recordPayment("o1", { amount: 300, method: "CASH" }, actor);

    expect(result).toEqual({ ok: true, message: "Recorded — Rs 700 still owed." });
    expect(prismaMock.orderPayment.create).toHaveBeenCalledWith({ data: expect.objectContaining({ orderId: "o1", amount: 300, method: "CASH", recordedById: "admin-1" }) });
    expect(finalizePaidOrder).not.toHaveBeenCalled();
  });

  it("marks the order paid once payments cover the total", async () => {
    prismaMock.order.findUnique
      .mockResolvedValueOnce(order({ payments: [{ id: "p1", amount: 300 }] }) as never)
      .mockResolvedValueOnce(order({ payments: [{ id: "p1", amount: 300 }, { id: "p2", amount: 700 }] }) as never);

    const result = await recordPayment("o1", { amount: 700, method: "WIRE_TRANSFER", reference: "BOC-1" }, actor);

    expect(result.ok).toBe(true);
    expect(finalizePaidOrder).toHaveBeenCalledWith("o1", { recordedById: "admin-1" });
  });

  it("refuses more than is owed, and payments on a cancelled order", async () => {
    prismaMock.order.findUnique.mockResolvedValueOnce(order({ payments: [{ id: "p1", amount: 900 }] }) as never);
    expect(await recordPayment("o1", { amount: 200, method: "CASH" }, actor)).toEqual({ ok: false, error: "That's more than the Rs 100 still owed." });

    prismaMock.order.findUnique.mockResolvedValueOnce(order({ status: "CANCELLED" }) as never);
    expect((await recordPayment("o1", { amount: 10, method: "CASH" }, actor)).ok).toBe(false);
    expect(prismaMock.orderPayment.create).not.toHaveBeenCalled();
  });

  it("puts a reverted order back to paid without re-running the paid pipeline", async () => {
    prismaMock.order.findUnique
      .mockResolvedValueOnce(order({ status: "PAYMENT_REVERSED", paidAt: new Date() }) as never)
      .mockResolvedValueOnce(order({ status: "PAYMENT_REVERSED", paidAt: new Date(), payments: [{ id: "p1", amount: 1000 }] }) as never);

    await recordPayment("o1", { amount: 1000, method: "CASH" }, actor);

    expect(prismaMock.order.update).toHaveBeenCalledWith({ where: { id: "o1" }, data: { status: "PAID" } });
    expect(finalizePaidOrder).not.toHaveBeenCalled();
  });
});

describe("movePayment", () => {
  const payment = { id: "p1", amount: 400, note: null, orderId: "o1", order: order({ payments: [{ id: "p1", amount: 400 }] }) };

  it("moves it to the right order, logs where it came from, and settles the target", async () => {
    prismaMock.orderPayment.findUnique.mockResolvedValue(payment as never);
    prismaMock.order.findUnique
      .mockResolvedValueOnce(order({ id: "o2", orderNumber: "ORD-2026-0002", total: 400 }) as never)
      .mockResolvedValueOnce(order({ id: "o2", orderNumber: "ORD-2026-0002", total: 400, payments: [{ id: "p1", amount: 400 }] }) as never);

    const result = await movePayment("p1", " ord-2026-0002 ", actor, "Paid against the wrong order");

    expect(prismaMock.order.findUnique).toHaveBeenCalledWith({ where: { orderNumber: "ORD-2026-0002" }, include: { payments: true } });
    expect(prismaMock.orderPayment.update).toHaveBeenCalledWith({
      where: { id: "p1" },
      data: { orderId: "o2", movedFromOrderNumber: "ORD-2026-0001", movedAt: expect.any(Date), note: "Moved: Paid against the wrong order" },
    });
    expect(finalizePaidOrder).toHaveBeenCalledWith("o2", { recordedById: "admin-1" });
    expect(result).toEqual({ ok: true, message: "Moved to ORD-2026-0002. Paid in full — the order is now marked paid. ORD-2026-0001 now has Rs 1,000 owing — change its status if needed." });
  });

  it("refuses a different currency, or more than the target owes", async () => {
    prismaMock.orderPayment.findUnique.mockResolvedValue(payment as never);
    prismaMock.order.findUnique.mockResolvedValueOnce(order({ id: "o2", orderNumber: "ORD-2026-0002", currency: "USD" }) as never);
    expect((await movePayment("p1", "ORD-2026-0002", actor)).ok).toBe(false);

    prismaMock.order.findUnique.mockResolvedValueOnce(order({ id: "o2", orderNumber: "ORD-2026-0002", total: 100 }) as never);
    expect((await movePayment("p1", "ORD-2026-0002", actor)).ok).toBe(false);
    expect(prismaMock.orderPayment.update).not.toHaveBeenCalled();
  });
});

describe("changeOrderStatus", () => {
  it("only offers the moves that make sense from each status", () => {
    expect(statusChangesFrom("PENDING_PAYMENT")).toEqual(["PAID", "CANCELLED"]);
    expect(statusChangesFrom("PAID")).toEqual(["PAYMENT_REVERSED"]);
    expect(statusChangesFrom("DELIVERED")).toEqual([]);
  });

  it("won't cancel an order that still holds money", async () => {
    prismaMock.order.findUnique.mockResolvedValue(order({ payments: [{ id: "p1", amount: 250 }] }) as never);

    const result = await changeOrderStatus("o1", "CANCELLED", actor);

    expect(result).toEqual({ ok: false, error: "It still has Rs 250 in payments — move or delete them first." });
    expect(cancelPendingOrder).not.toHaveBeenCalled();
  });

  it("needs a reason to revert to unpaid", async () => {
    prismaMock.order.findUnique.mockResolvedValue(order({ status: "PAID" }) as never);

    expect((await changeOrderStatus("o1", "PAYMENT_REVERSED", actor, "  ")).ok).toBe(false);
    await changeOrderStatus("o1", "PAYMENT_REVERSED", actor, "Transfer bounced");
    expect(revertOrderToUnpaid).toHaveBeenCalledWith("o1", { byUserId: "admin-1", byUserRole: "ADMIN", reason: "Transfer bounced" });
  });

  it("won't complete a failed order whose item has since been sold elsewhere", async () => {
    prismaMock.order.findUnique.mockResolvedValue(order({ status: "PAYMENT_FAILED", items: [{ label: "Blue Sapphire", gemstoneId: "g1", jewelryId: null, jewelryVariantId: null }] }) as never);
    prismaMock.gemstone.findUnique.mockResolvedValue({ stockStatus: "SOLD" } as never);

    expect(await changeOrderStatus("o1", "PAID", actor)).toEqual({ ok: false, error: "Blue Sapphire has since been sold elsewhere." });
    expect(finalizePaidOrder).not.toHaveBeenCalled();
  });
});
