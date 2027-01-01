import { describe, it, expect, vi } from "vitest";
import { requireStaffArea, hasStaffArea, marketFilterFor, requireMarketAccess, canAccessOrder, orderScopeFor } from "@/lib/rbac";
import { auth } from "@/lib/auth";
import { prismaMock } from "@/test/prisma-mock";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

describe("requireStaffArea", () => {
  it("throws when there is no session", async () => {
    vi.mocked(auth).mockResolvedValue(null as never);
    await expect(requireStaffArea("orders")).rejects.toThrow("UNAUTHENTICATED");
  });

  it("throws for a plain CUSTOMER", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "u1", role: "CUSTOMER", staffPermissions: [] } } as never);
    await expect(requireStaffArea("orders")).rejects.toThrow("FORBIDDEN");
  });

  it("allows ADMIN for every area", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "u1", role: "ADMIN", staffPermissions: [] } } as never);
    await expect(requireStaffArea("catalog")).resolves.toMatchObject({ id: "u1" });
  });

  it("allows STAFF only for an area switched on for them", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "u1", role: "STAFF", staffMarketScope: "intl", staffPermissions: ["orders"] } } as never);
    await expect(requireStaffArea("orders")).resolves.toMatchObject({ id: "u1" });
    await expect(requireStaffArea("catalog")).rejects.toThrow("FORBIDDEN");
    await expect(requireStaffArea("reviews")).rejects.toThrow("FORBIDDEN");
  });

  it("gives a STAFF with no permissions no access at all", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "u1", role: "STAFF", staffMarketScope: "both", staffPermissions: [] } } as never);
    await expect(requireStaffArea("orders")).rejects.toThrow("FORBIDDEN");
  });
});

describe("a disabled account", () => {
  it("is refused by every guard even with a valid session", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "u1", role: "STAFF", staffMarketScope: "intl", staffPermissions: ["orders"] } } as never);
    prismaMock.user.findUnique.mockResolvedValue({ disabledAt: new Date(), disabledUntil: null } as never);
    await expect(requireStaffArea("orders")).rejects.toThrow("ACCOUNT_DISABLED");
  });

  it("is allowed again once a temporary disable has ended", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "u1", role: "STAFF", staffMarketScope: "intl", staffPermissions: ["orders"] } } as never);
    prismaMock.user.findUnique.mockResolvedValue({ disabledAt: new Date(Date.now() - 2 * 86400000), disabledUntil: new Date(Date.now() - 86400000) } as never);
    await expect(requireStaffArea("orders")).resolves.toMatchObject({ id: "u1" });
  });
});

describe("hasStaffArea / marketFilterFor", () => {
  it("hasStaffArea mirrors the guard without throwing", () => {
    expect(hasStaffArea({ role: "ADMIN" }, "reviews")).toBe(true);
    expect(hasStaffArea({ role: "STAFF", staffPermissions: ["reviews"] }, "reviews")).toBe(true);
    expect(hasStaffArea({ role: "STAFF", staffPermissions: ["reviews"] }, "orders")).toBe(false);
    expect(hasStaffArea({ role: "CUSTOMER", staffPermissions: ["orders"] }, "orders")).toBe(false);
    expect(hasStaffArea(null, "orders")).toBe(false);
  });

  it("marketFilterFor restricts a single-market STAFF only", () => {
    expect(marketFilterFor({ role: "ADMIN", staffMarketScope: null })).toBeUndefined();
    expect(marketFilterFor({ role: "STAFF", staffMarketScope: "both" })).toBeUndefined();
    expect(marketFilterFor({ role: "STAFF", staffMarketScope: "lk" })).toBe("lk");
    expect(marketFilterFor({ role: "STAFF", staffMarketScope: "intl" })).toBe("intl");
  });
});

describe("requireMarketAccess", () => {
  it("always allows ADMIN, regardless of market", async () => {
    await expect(requireMarketAccess({ role: "ADMIN", staffMarketScope: null }, "lk")).resolves.toBeUndefined();
    await expect(requireMarketAccess({ role: "ADMIN", staffMarketScope: null }, "intl")).resolves.toBeUndefined();
  });

  it("allows STAFF scoped to 'both' on any market", async () => {
    await expect(requireMarketAccess({ role: "STAFF", staffMarketScope: "both" }, "lk")).resolves.toBeUndefined();
    await expect(requireMarketAccess({ role: "STAFF", staffMarketScope: "both" }, "intl")).resolves.toBeUndefined();
  });

  it("allows STAFF scoped to exactly the order's own market", async () => {
    await expect(requireMarketAccess({ role: "STAFF", staffMarketScope: "intl" }, "intl")).resolves.toBeUndefined();
  });

  it("rejects STAFF scoped to a different market", async () => {
    await expect(requireMarketAccess({ role: "STAFF", staffMarketScope: "intl" }, "lk")).rejects.toThrow("FORBIDDEN");
  });

  it("rejects a plain CUSTOMER outright", async () => {
    await expect(requireMarketAccess({ role: "CUSTOMER", staffMarketScope: null }, "intl")).rejects.toThrow("FORBIDDEN");
  });
});

describe("own promoter orders", () => {
  const promoterStaff = { id: "u-ishan", role: "STAFF", staffMarketScope: "lk", staffPermissions: ["promoterOrders"] };

  it("limits the order list to their own promoter sales, in their store", async () => {
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue({ id: "p1" } as never);
    expect(await orderScopeFor(promoterStaff)).toEqual({ market: "lk", referredByPromoterId: "p1" });
    expect(await orderScopeFor({ ...promoterStaff, staffPermissions: ["orders", "promoterOrders"] })).toEqual({ market: "lk" });
    expect(await orderScopeFor({ ...promoterStaff, staffPermissions: ["messages"] })).toBeNull();
    expect(await orderScopeFor({ id: "a", role: "ADMIN", staffMarketScope: null })).toEqual({});
  });

  it("shows nothing to someone who isn't a promoter", async () => {
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue(null);
    expect(await orderScopeFor(promoterStaff)).toEqual({ market: "lk", referredByPromoterId: "__none__" });
  });

  it("opens only an order credited to them", async () => {
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue({ id: "p1" } as never);
    expect(await canAccessOrder(promoterStaff, { market: "lk", referredByPromoterId: "p1" })).toBe(true);
    expect(await canAccessOrder(promoterStaff, { market: "lk", referredByPromoterId: "p2" })).toBe(false);
    expect(await canAccessOrder(promoterStaff, { market: "lk", referredByPromoterId: null })).toBe(false);
    expect(await canAccessOrder(promoterStaff, { market: "intl", referredByPromoterId: "p1" })).toBe(false);
  });

  it("looks an order up by id when only that is known", async () => {
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue({ id: "p1" } as never);
    prismaMock.order.findUnique.mockResolvedValue({ market: "lk", referredByPromoterId: "p1" } as never);
    expect(await canAccessOrder(promoterStaff, "o1")).toBe(true);
    prismaMock.order.findUnique.mockResolvedValue(null);
    expect(await canAccessOrder(promoterStaff, "missing")).toBe(false);
  });
});
