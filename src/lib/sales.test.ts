import { describe, expect, it, vi, type Mock } from "vitest";
import bcrypt from "bcryptjs";
import { prismaMock } from "@/test/prisma-mock";

vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true, remaining: 4 })) }));
vi.mock("@/lib/payments", () => ({ settleIfFullyPaid: vi.fn(async () => undefined) }));

import { checkRateLimit } from "@/lib/rate-limit";
import { deleteSale, updateSale, verifyOwnPassword } from "./sales";

const item = (over: Record<string, unknown> = {}) => ({ id: "i1", gemstoneId: "g1", jewelryId: null, jewelryVariantId: null, label: "Blue Sapphire", unitPrice: 100, quantity: 1, lineTotal: 100, ...over });
function order(over: Record<string, unknown> = {}) {
  return { id: "o1", orderNumber: "ORD-2026-0001", userId: "u1", manualSale: true, subtotal: 100, total: 100, shipName: "", shipPhone: "", items: [item()], salesReferralCommission: null, ...over };
}

describe("verifyOwnPassword", () => {
  it("accepts the admin's own password and refuses a wrong one", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ passwordHash: await bcrypt.hash("right-one", 4) } as never);
    expect(await verifyOwnPassword("a1", "right-one")).toEqual({ ok: true });
    expect(await verifyOwnPassword("a1", "wrong")).toEqual({ ok: false, error: "That password isn't right." });
  });

  it("stops after too many tries", async () => {
    vi.mocked(checkRateLimit).mockResolvedValueOnce({ allowed: false, remaining: 0 });
    expect(await verifyOwnPassword("a1", "anything")).toMatchObject({ ok: false, error: expect.stringContaining("Too many") });
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
  });

  it("explains when the account has no password (Google sign-in)", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ passwordHash: null } as never);
    expect(await verifyOwnPassword("a1", "x")).toMatchObject({ ok: false, error: expect.stringContaining("no password") });
  });
});

describe("updateSale", () => {
  it("moves the sale to a walk-in buyer, taking back the points the old customer earned", async () => {
    prismaMock.order.findUnique.mockResolvedValue(order() as never);
    prismaMock.pointsTransaction.aggregate.mockResolvedValue({ _sum: { amount: 40 } } as never);

    const out = await updateSale("o1", { customer: { mode: "walk-in", name: " Nimal ", phone: "0771234567", email: "" } }, "a1");

    expect(out).toEqual({ ok: true, message: "Saved." });
    expect(prismaMock.user.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "u1" }, data: expect.objectContaining({ pointsBalance: { increment: -40 } }) }));
    expect(prismaMock.order.update).toHaveBeenCalledWith({ where: { id: "o1" }, data: expect.objectContaining({ userId: null, buyerEmail: null, shipName: "Nimal", shipPhone: "0771234567", total: 100 }) });
  });

  it("gives the points to the new customer when the account changes", async () => {
    prismaMock.order.findUnique.mockResolvedValue(order() as never);
    prismaMock.user.findUnique.mockResolvedValue({ id: "u2", name: "Kamal", phone: "077" } as never);
    prismaMock.pointsTransaction.aggregate.mockResolvedValue({ _sum: { amount: 40 } } as never);

    await updateSale("o1", { customer: { mode: "registered", userId: "u2" } }, "a1");

    expect(prismaMock.user.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "u2" }, data: expect.objectContaining({ pointsBalance: { increment: 40 } }) }));
    expect(prismaMock.order.update).toHaveBeenCalledWith({ where: { id: "o1" }, data: expect.objectContaining({ userId: "u2", shipName: "Kamal" }) });
  });

  it("re-prices an in-store sale and keeps its total in step", async () => {
    prismaMock.order.findUnique.mockResolvedValue(order({ userId: null, items: [item(), item({ id: "i2", unitPrice: 50, lineTotal: 50 })], subtotal: 150, total: 150 }) as never);

    await updateSale("o1", { customer: { mode: "walk-in" }, prices: { i1: 80, i2: 50 } }, "a1");

    expect(prismaMock.orderItem.update).toHaveBeenCalledTimes(1);
    expect(prismaMock.orderItem.update).toHaveBeenCalledWith({ where: { id: "i1" }, data: { unitPrice: 80, lineTotal: 80 } });
    expect(prismaMock.order.update).toHaveBeenCalledWith({ where: { id: "o1" }, data: expect.objectContaining({ subtotal: 130, total: 130 }) });
  });

  it("won't change what an online customer was charged", async () => {
    prismaMock.order.findUnique.mockResolvedValue(order({ manualSale: false }) as never);
    prismaMock.user.findUnique.mockResolvedValue({ id: "u1", name: null, phone: null } as never);
    const out = await updateSale("o1", { customer: { mode: "registered", userId: "u1" }, prices: { i1: 1 } }, "a1");
    expect(out.ok).toBe(false);
    expect(prismaMock.order.update).not.toHaveBeenCalled();
  });
});

describe("deleteSale", () => {
  it("puts the items back on sale, reverses points, and deletes the sale", async () => {
    prismaMock.order.findUnique.mockResolvedValue(order({ salesReferralCommission: { id: "c1", payoutRequestId: null } }) as never);
    (prismaMock.pointsTransaction.groupBy as unknown as Mock).mockResolvedValue([{ userId: "u1", _sum: { amount: 25 } }] as never);

    expect(await deleteSale("o1")).toEqual({ ok: true, message: "Sale ORD-2026-0001 deleted." });
    expect(prismaMock.gemstone.updateMany).toHaveBeenCalledWith({ where: { id: { in: ["g1"] }, stockStatus: { in: ["SOLD", "RESERVED"] } }, data: { stockStatus: "AVAILABLE" } });
    expect(prismaMock.user.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "u1" }, data: expect.objectContaining({ pointsBalance: { increment: -25 } }) }));
    expect(prismaMock.salesReferralCommission.delete).toHaveBeenCalledWith({ where: { id: "c1" } });
    expect(prismaMock.order.delete).toHaveBeenCalledWith({ where: { id: "o1" } });
  });

  it("refuses once a referral commission on it has been paid out", async () => {
    prismaMock.order.findUnique.mockResolvedValue(order({ salesReferralCommission: { id: "c1", payoutRequestId: "p1" } }) as never);
    expect((await deleteSale("o1")).ok).toBe(false);
    expect(prismaMock.order.delete).not.toHaveBeenCalled();
  });
});
