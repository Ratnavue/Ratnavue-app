import { describe, expect, it } from "vitest";
import { searchAdminNav, type NavEntry } from "./admin-nav-search";

const entries: NavEntry[] = [
  { href: "/admin/external-buyers", label: "Register a buyer's sourcing request", english: "Register a buyer's sourcing request", group: "Task" },
  { href: "/admin/orders", label: "Retail Orders", english: "Retail Orders" },
  { href: "/admin/sourcing", label: "Sourcing Requests", english: "Sourcing Requests" },
  { href: "/admin/external-buyers", label: "External Buyers", english: "External Buyers" },
  { href: "/admin/discount-codes", label: "Discount Codes", english: "Discount Codes" },
  { href: "/admin/master-data/cuts", label: "Schliffe", english: "Cuts", group: "Stammdaten" },
];

const hrefs = (q: string) => searchAdminNav(entries, q).map((e) => e.href);

describe("searchAdminNav", () => {
  it("finds nothing for an empty search", () => {
    expect(hrefs("  ")).toEqual([]);
  });

  it("puts labels that start with the words first", () => {
    expect(hrefs("sourcing")[0]).toBe("/admin/sourcing");
    expect(hrefs("sourcing")).toContain("/admin/external-buyers");
  });

  it("finds a page by a word people use for it", () => {
    expect(hrefs("coupon")).toEqual(["/admin/discount-codes"]);
  });

  it("needs every word to match, in any order", () => {
    expect(hrefs("request register")).toEqual(["/admin/external-buyers"]);
    expect(hrefs("register coupon")).toEqual([]);
  });

  it("matches the translated label, the English one and the section, ignoring case and accents", () => {
    expect(hrefs("SCHLIFFE")).toEqual(["/admin/master-data/cuts"]);
    expect(hrefs("cuts")).toEqual(["/admin/master-data/cuts"]);
    expect(hrefs("stammdaten")).toEqual(["/admin/master-data/cuts"]);
    expect(searchAdminNav([{ href: "/x", label: "Pédidos", english: "Orders" }], "pedidos")).toHaveLength(1);
  });

  it("lists each page once", () => {
    expect(hrefs("buyer").filter((h) => h === "/admin/external-buyers")).toHaveLength(1);
  });
});
