import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import { legacyMessageKey } from "@/lib/notification-legacy";

// Each older message, word for word as the code wrote it.
const cases: [string, string, Record<string, unknown>?][] = [
  ["Your quote request is now Under Review.", "quoteStatus", { status: { t: "status.UNDER_REVIEW" } }],
  ["Your sourcing request is now Quoted.", "sourcingStatus", { status: { t: "status.QUOTED" } }],
  ["You have a new reply from support.", "chatSupport"],
  ["You have a new reply on your quote request.", "chatQuote"],
  ["Payment received for order ORD-2026-0005 — we're preparing it for delivery.", "paymentReceived", { order: "ORD-2026-0005" }],
  ["Order ORD-2026-0006 has been cancelled and its items released.", "orderCancelled", { order: "ORD-2026-0006" }],
  ["Order ORD-1 has shipped via DHL Express.", "orderShippedVia", { order: "ORD-1", carrier: "DHL Express" }],
  ["Order ORD-1 has shipped.", "orderShipped", { order: "ORD-1" }],
  ["Order ORD-1 has been delivered.", "orderDelivered", { order: "ORD-1" }],
  ["Delivery details for order ORD-1 are ready: Kamal will deliver it. Follow it from your order page.", "deliveryDetailsAgent", { order: "ORD-1", agent: "Kamal" }],
  ["Delivery details for order ORD-1 are ready. Follow it from your order page.", "deliveryDetails", { order: "ORD-1" }],
  ["Your referral just placed their first order — you've earned 500 rewards points.", "referrerBonus", { points: 500 }],
  ["You won the auction for 2.1 ct Blue Sapphire! Order ORD-9 is ready — pay by wire transfer within 24 hours to secure it.", "auctionWon", { item: "2.1 ct Blue Sapphire", order: "ORD-9" }],
  ["Your refund request for order ORD-2 has been approved — $1,200 will be refunded.", "refundApproved", { order: "ORD-2", amount: "$1,200" }],
  ["How was your purchase? Leave a review from your order.", "reviewRequest"],
  ["You've earned a chance to dig for a bonus gem — open your order to give it a try.", "gemDig"],
  ["You've been given staff access. Open the Admin Portal from your account menu.", "staffAccessGranted"],
  ["Your staff account has been created — please change your temporary password from the account menu.", "staffCreated"],
];

describe("legacyMessageKey", () => {
  it.each(cases)("recognises %s", (message, key, values) => {
    expect(legacyMessageKey(message)).toEqual(values ? { key, values } : { key });
  });

  it("names only keys the wording has", () => {
    for (const [message] of cases) expect(en.emails.notify).toHaveProperty(legacyMessageKey(message)!.key);
  });

  it("leaves anything else alone", () => {
    expect(legacyMessageKey("Something the site never wrote.")).toBeNull();
    expect(legacyMessageKey("Your quote request is now Something New.")).toBeNull();
  });
});
