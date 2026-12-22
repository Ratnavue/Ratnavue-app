// Pure rules for the two optional emails — the abandoned-cart reminder and
// the new-arrivals email (lib/marketing-emails.ts sends them; this decides
// when). Kept free of the database so they can be tested on their own.

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** A cart is reminded about once its newest item has sat for a day, once
 * per batch of additions (adding something new makes it due again later),
 * and never for a cart left untouched for more than a week. */
export const CART_REMINDER_AFTER = DAY;
export const CART_REMINDER_STALE_AFTER = 7 * DAY;

export function cartReminderDue(cart: { lastAddedAt: Date; reminderSentAt: Date | null }, now: Date): boolean {
  const idle = now.getTime() - cart.lastAddedAt.getTime();
  if (idle < CART_REMINDER_AFTER || idle > CART_REMINDER_STALE_AFTER) return false;
  return !cart.reminderSentAt || cart.reminderSentAt < cart.lastAddedAt;
}

export const NEW_ARRIVALS_FREQUENCIES = ["daily", "weekly"] as const;
export type NewArrivalsFrequency = (typeof NEW_ARRIVALS_FREQUENCIES)[number];

export function parseFrequency(value: unknown): NewArrivalsFrequency {
  return value === "daily" ? "daily" : "weekly";
}

/** Whether a subscriber's next new-arrivals email is due. A little short of
 * a full day/week, as the daily job doesn't run at exactly the same minute. */
export function newArrivalsDue(user: { newArrivalsFrequency: string; newArrivalsSentAt: Date | null }, now: Date): boolean {
  if (!user.newArrivalsSentAt) return true;
  const wait = parseFrequency(user.newArrivalsFrequency) === "daily" ? 20 * HOUR : 6.5 * DAY;
  return now.getTime() - user.newArrivalsSentAt.getTime() >= wait;
}

/** The newest addition to a cart. */
export function lastAddedAt(items: { createdAt: Date }[]): Date | null {
  return items.reduce<Date | null>((latest, item) => (!latest || item.createdAt > latest ? item.createdAt : latest), null);
}
