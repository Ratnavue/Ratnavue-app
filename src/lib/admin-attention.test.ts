import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/rbac", () => ({ hasStaffArea: vi.fn(), marketFilterFor: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
import { navCounts, type Attention } from "@/lib/admin-attention";

describe("the sidebar's counts", () => {
  it("adds up what waits on each page and marks it pressing if any part is", () => {
    const items: Attention[] = [
      { key: "toShip", count: 2, href: "/admin/orders?status=PAID", page: "/admin/orders", urgent: true },
      { key: "awaitingPayment", count: 3, href: "/admin/orders?status=PENDING_PAYMENT", page: "/admin/orders", urgent: false },
      { key: "quotes", count: 1, href: "/admin/quotes?status=SUBMITTED", page: "/admin/quotes", urgent: false },
    ];
    expect(navCounts(items)).toEqual({ "/admin/orders": { count: 5, urgent: true }, "/admin/quotes": { count: 1, urgent: false } });
  });
});
