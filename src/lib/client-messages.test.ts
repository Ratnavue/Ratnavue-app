import { describe, it, expect } from "vitest";
import { clientMessages } from "@/lib/client-messages";

const all = { nav: { gems: "Gems" }, emails: { a: "x" }, admin: { nav: { orders: "Orders" } }, externalBuyers: { title: "External Buyers" } };

describe("clientMessages", () => {
  it("keeps the back office's words and the emails out of storefront pages", () => {
    expect(Object.keys(clientMessages(all, { admin: false }))).toEqual(["nav"]);
  });

  it("gives admin pages their own words, still without the emails", () => {
    expect(Object.keys(clientMessages(all, { admin: true }))).toEqual(["nav", "admin", "externalBuyers"]);
  });
});
