import type { EmailValue } from "@/lib/email-i18n";

// Notifications saved before each one carried its message key
// (Notification.messageKey) hold only their English text. These patterns
// recognise that text, word for word as the code wrote it, so the bell can
// show those older ones in the customer's language too. Anything not
// recognised stays as it was.

const STATUS_BY_LABEL: Record<string, string> = {
  Submitted: "SUBMITTED",
  "Under Review": "UNDER_REVIEW",
  Quoted: "QUOTED",
  Accepted: "ACCEPTED",
  Declined: "DECLINED",
  Expired: "EXPIRED",
};

type Rule = [RegExp, (m: RegExpMatchArray) => { key: string; values?: Record<string, EmailValue> } | null];

const order = (key: string) => (m: RegExpMatchArray) => ({ key, values: { order: m[1] } });
const exact = (key: string) => () => ({ key });
const status = (key: string) => (m: RegExpMatchArray) => (STATUS_BY_LABEL[m[1]] ? { key, values: { status: { t: `status.${STATUS_BY_LABEL[m[1]]}` } } } : null);

const RULES: Rule[] = [
  [/^Your quote request is now (.+)\.$/, status("quoteStatus")],
  [/^Your sourcing request is now (.+)\.$/, status("sourcingStatus")],
  [/^You have a new reply on your quote request\.$/, exact("chatQuote")],
  [/^You have a new reply on your sourcing request\.$/, exact("chatSourcing")],
  [/^You have a new message about your order\.$/, exact("chatOrder")],
  [/^You have a new reply from support\.$/, exact("chatSupport")],
  [/^We've received order (\S+)\. Your items are held for you/, order("orderReceivedWire")],
  [/^We've received order (\S+), to be paid in cash on delivery\./, order("orderReceivedCod")],
  [/^Order (\S+) couldn't be charged\./, order("paymentFailed")],
  [/^You've earned a chance to dig for a bonus gem/, exact("gemDig")],
  [/^Your referral just placed their first order — you've earned (\d+) rewards points\.$/, (m) => ({ key: "referrerBonus", values: { points: Number(m[1]) } })],
  [/^You've earned (\d+) bonus rewards points for your first order\.$/, (m) => ({ key: "refereeBonus", values: { points: Number(m[1]) } })],
  [/^Payment received for order (\S+) — /, order("paymentReceived")],
  [/^Order (\S+) has been cancelled and its items released\.$/, order("orderCancelled")],
  [/^Order (\S+) has shipped via (.+)\.$/, (m) => ({ key: "orderShippedVia", values: { order: m[1], carrier: m[2] } })],
  [/^Order (\S+) has shipped\.$/, order("orderShipped")],
  [/^Order (\S+) has been delivered\.$/, order("orderDelivered")],
  [/^We've received your deposit for order (\S+) — /, order("depositReceived")],
  [/^Delivery details for order (\S+) are ready: (.+) will deliver it\./, (m) => ({ key: "deliveryDetailsAgent", values: { order: m[1], agent: m[2] } })],
  [/^Delivery details for order (\S+) are ready\./, order("deliveryDetails")],
  [/^Order (\S+) needs your attention/, order("needsAttention")],
  [/^Order (\S+) has been created for your accepted quote — /, order("orderForQuote")],
  [/^Order (\S+) has been created for your accepted sourcing request — /, order("orderForSourcing")],
  [/^You won the auction for (.+)! Order (\S+) is ready/, (m) => ({ key: "auctionWon", values: { item: m[1], order: m[2] } })],
  [/^Your refund request for order (\S+) has been approved — (.+) will be refunded\.$/, (m) => ({ key: "refundApproved", values: { order: m[1], amount: m[2] } })],
  [/^Your refund request for order (\S+) was not approved/, order("refundDenied")],
  [/^How was your purchase\? Leave a review from your order\.$/, exact("reviewRequest")],
  [/^Your wholesale account has been created — /, exact("wholesaleCreated")],
  [/^Your staff account has been created — /, exact("staffCreated")],
  [/^You've been given staff access\. Open the Admin Portal/, exact("staffAccessGranted")],
];

/** The message key (under emails.notify) and values an older English
 * notification would have been saved with, or null if it isn't one. */
export function legacyMessageKey(message: string): { key: string; values?: Record<string, EmailValue> } | null {
  for (const [pattern, toKey] of RULES) {
    const match = message.match(pattern);
    if (match) return toKey(match);
  }
  return null;
}
