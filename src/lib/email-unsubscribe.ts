import { createHmac, timingSafeEqual } from "node:crypto";

// Signed one-click unsubscribe links for the optional emails, so a customer
// can opt out from the email itself without signing in. The signature ties
// the link to one account and one list; nothing else can be changed with it.
export const EMAIL_LISTS = ["cart", "arrivals"] as const;
export type EmailList = (typeof EMAIL_LISTS)[number];

function secret(): string {
  return process.env.AUTH_SECRET ?? "email-unsubscribe-dev-secret";
}

/** A guest subscriber (NewsletterSubscriber) goes through the same links
 * as an account, under this prefix on its id. */
export const SUBSCRIBER_PREFIX = "sub:";
export const subscriberKey = (subscriberId: string) => SUBSCRIBER_PREFIX + subscriberId;

/** The link in the "confirm your subscription" email. */
export function confirmToken(subscriberId: string): string {
  return createHmac("sha256", secret()).update(`confirm:${subscriberId}`).digest("base64url");
}

export function verifyConfirmToken(subscriberId: string, token: string): boolean {
  const expected = Buffer.from(confirmToken(subscriberId));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function unsubscribeToken(userId: string, list: EmailList): string {
  return createHmac("sha256", secret()).update(`unsubscribe:${userId}:${list}`).digest("base64url");
}

export function verifyUnsubscribeToken(userId: string, list: string, token: string): list is EmailList {
  if (!(EMAIL_LISTS as readonly string[]).includes(list)) return false;
  const expected = Buffer.from(unsubscribeToken(userId, list as EmailList));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** The page link (shown in the email) and the one-click URL mail apps use
 * (List-Unsubscribe-Post, RFC 8058). */
export function unsubscribeLinks(userId: string, list: EmailList): { pageUrl: string; headers: Record<string, string> } {
  const base = process.env.AUTH_URL ?? "http://localhost:3000";
  const query = `u=${encodeURIComponent(userId)}&l=${list}&t=${unsubscribeToken(userId, list)}`;
  return {
    pageUrl: `${base}/email/unsubscribe?${query}`,
    headers: {
      "List-Unsubscribe": `<${base}/api/email/unsubscribe?${query}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}
