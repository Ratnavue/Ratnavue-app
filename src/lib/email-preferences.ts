import { prisma } from "@/lib/prisma";
import { SUBSCRIBER_PREFIX, type EmailList } from "@/lib/email-unsubscribe";

/** Turns one optional email off for an account — from the unsubscribe
 * link (page or one-click) or the preferences page. */
export async function unsubscribeUser(userId: string, list: EmailList): Promise<boolean> {
  // A guest from the footer sign-up: forget them entirely.
  if (userId.startsWith(SUBSCRIBER_PREFIX)) {
    const result = await prisma.newsletterSubscriber.deleteMany({ where: { id: userId.slice(SUBSCRIBER_PREFIX.length) } });
    return result.count > 0;
  }
  const data = list === "cart" ? { emailCartReminders: false } : { newArrivalsGems: false, newArrivalsJewelry: false };
  const result = await prisma.user.updateMany({ where: { id: userId }, data });
  return result.count > 0;
}

export const LIST_LABELS: Record<EmailList, string> = {
  cart: "cart reminders",
  arrivals: "new arrivals emails",
};
