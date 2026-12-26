// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from "vitest";
import { rememberFilters, withSavedFilters, isRememberedList } from "./admin-filter-memory";

describe("admin filter memory", () => {
  beforeEach(() => window.sessionStorage.clear());

  it("knows the menu's list pages, but not the dashboard or an item page", () => {
    expect(isRememberedList("/admin/orders")).toBe(true);
    expect(isRememberedList("/admin")).toBe(false);
    expect(isRememberedList("/admin/orders/abc")).toBe(false);
  });

  it("gives a bare list link back its last filters when coming from elsewhere", () => {
    rememberFilters("/admin/orders", "?status=PAID&page=2");
    expect(withSavedFilters("/admin/orders", "/admin/gems")).toBe("/admin/orders?status=PAID&page=2");
  });

  it("leaves the link alone on the list itself, so its sidebar link or All pill resets it", () => {
    rememberFilters("/admin/orders", "status=PAID");
    expect(withSavedFilters("/admin/orders", "/admin/orders")).toBe("/admin/orders");
  });

  it("forgets when the list is opened without filters", () => {
    rememberFilters("/admin/orders", "status=PAID");
    rememberFilters("/admin/orders", "");
    expect(withSavedFilters("/admin/orders", "/admin/gems")).toBe("/admin/orders");
  });

  it("never touches a link that has its own query, or a page that isn't a list", () => {
    rememberFilters("/admin/orders", "status=PAID");
    rememberFilters("/admin/orders/abc", "tab=x");
    expect(withSavedFilters("/admin/orders?status=SHIPPED", "/admin/gems")).toBe("/admin/orders?status=SHIPPED");
    expect(withSavedFilters("/admin/orders/abc", "/admin/gems")).toBe("/admin/orders/abc");
  });
});
