import { describe, it, expect } from "vitest";
import { staffAreaForPath, staffCanAccessPath, firstStaffPath, parseStaffPermissions, staffNavLinks } from "@/lib/staff-permissions";

describe("staffAreaForPath", () => {
  it("maps each area's pages, including nested ones", () => {
    expect(staffAreaForPath("/admin/orders")).toBe("orders");
    expect(staffAreaForPath("/admin/orders/abc")).toBe("orders");
    expect(staffAreaForPath("/admin/gems/new")).toBe("catalog");
    expect(staffAreaForPath("/admin/jewelry/abc")).toBe("catalog");
    expect(staffAreaForPath("/admin/collection-order")).toBe("catalog");
    // Managing collections themselves stays admin-only.
    expect(staffAreaForPath("/admin/alt-collections")).toBeNull();
    expect(staffAreaForPath("/admin/quotes/abc")).toBe("requests");
    expect(staffAreaForPath("/admin/design-studio")).toBe("requests");
    expect(staffAreaForPath("/admin/support/user-1")).toBe("requests");
    expect(staffAreaForPath("/admin/reviews")).toBe("reviews");
    expect(staffAreaForPath("/admin/content/home")).toBe("content");
    expect(staffAreaForPath("/admin/content/about")).toBe("content");
  });

  it("never maps an admin-only page", () => {
    for (const p of ["/admin/customers", "/admin/discount-codes", "/admin/staff", "/admin/media", "/admin/commerce-settings", "/admin/promotions", "/admin/alt-collections", "/admin/loyalty-settings"]) {
      expect(staffAreaForPath(p)).toBeNull();
    }
  });

  it("maps the dashboard (bare /admin, exactly) and analytics to the dashboard area, without swallowing other admin pages", () => {
    expect(staffAreaForPath("/admin")).toBe("dashboard");
    expect(staffAreaForPath("/admin/analytics")).toBe("dashboard");
    expect(staffAreaForPath("/admin/administrators")).toBeNull();
    expect(staffAreaForPath("/admin/staff")).toBeNull();
  });

  it("keeps the manual-sale and build-order sub-pages admin-only", () => {
    expect(staffAreaForPath("/admin/orders/manual/new")).toBeNull();
    expect(staffAreaForPath("/admin/sourcing/abc/build-order")).toBeNull();
  });

  it("doesn't confuse look-alike prefixes", () => {
    expect(staffAreaForPath("/admin/gemstones-extra")).toBeNull();
    expect(staffAreaForPath("/admin/ordersx")).toBeNull();
  });
});

describe("staffCanAccessPath / firstStaffPath / nav", () => {
  it("only allows paths of enabled areas", () => {
    expect(staffCanAccessPath(["catalog"], "/admin/gems")).toBe(true);
    expect(staffCanAccessPath(["catalog"], "/admin/orders")).toBe(false);
    expect(staffCanAccessPath([], "/admin/orders")).toBe(false);
  });

  it("lands a dashboard member on /admin and lists Dashboard + Analytics first", () => {
    expect(firstStaffPath(["orders", "dashboard"])).toBe("/admin");
    expect(staffCanAccessPath(["dashboard"], "/admin")).toBe(true);
    expect(staffCanAccessPath(["orders"], "/admin")).toBe(false);
    expect(staffNavLinks(["dashboard", "orders"]).map((l) => l.href)).toEqual(["/admin", "/admin/analytics", "/admin/orders"]);
    expect(staffNavLinks(["dashboard"])[0].exact).toBe(true);
  });

  it("picks the first enabled area's landing page", () => {
    expect(firstStaffPath(["reviews", "catalog"])).toBe("/admin/gems");
    expect(firstStaffPath(["orders"])).toBe("/admin/orders");
    expect(firstStaffPath([])).toBeNull();
  });

  it("builds nav links only for enabled areas", () => {
    expect(staffNavLinks(["reviews"]).map((l) => l.href)).toEqual(["/admin/reviews"]);
    expect(staffNavLinks(["catalog", "requests"]).map((l) => l.href)).toEqual([
      "/admin/gems",
      "/admin/jewelry",
      "/admin/collection-order",
      "/admin/messages",
      "/admin/quotes",
      "/admin/sourcing",
      "/admin/external-buyers",
      "/admin/design-studio",
    ]);
  });

  it("parseStaffPermissions drops unknown values", () => {
    expect(parseStaffPermissions(["orders", "everything", "catalog"])).toEqual(["orders", "catalog"]);
    expect(parseStaffPermissions(null)).toEqual([]);
  });
});

describe("promoter orders, price list and messages areas", () => {
  it("opens the Orders page for own promoter orders, but not the manual sale", () => {
    expect(staffCanAccessPath(["promoterOrders"], "/admin/orders")).toBe(true);
    expect(staffCanAccessPath(["promoterOrders"], "/admin/orders/abc")).toBe(true);
    expect(staffCanAccessPath(["promoterOrders"], "/admin/orders/manual/new")).toBe(false);
    expect(staffNavLinks(["promoterOrders"]).map((l) => l.href)).toEqual(["/admin/orders"]);
  });

  it("opens the read-only price list and nothing of the catalog", () => {
    expect(staffCanAccessPath(["priceList"], "/admin/price-list")).toBe(true);
    expect(staffCanAccessPath(["priceList"], "/admin/gems")).toBe(false);
    expect(staffCanAccessPath(["priceList"], "/admin/gems/abc")).toBe(false);
  });

  it("opens the messages inbox and support chats, not the request pages", () => {
    expect(staffCanAccessPath(["messages"], "/admin/messages")).toBe(true);
    expect(staffCanAccessPath(["messages"], "/admin/support/u1")).toBe(true);
    expect(staffCanAccessPath(["messages"], "/admin/quotes")).toBe(false);
    expect(staffCanAccessPath(["messages"], "/admin/external-buyers")).toBe(false);
    expect(firstStaffPath(["messages"])).toBe("/admin/messages");
  });

  it("keeps the new areas when saved", () => {
    expect(parseStaffPermissions(["promoterOrders", "priceList", "messages", "nope"])).toEqual(["promoterOrders", "priceList", "messages"]);
  });
});
