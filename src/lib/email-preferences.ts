import { prisma } from "@/lib/prisma";
import type { EmailList } from "@/lib/email-unsubscribe";

/** Turns one optional email off for an account — from the unsubscribe
 * link (page or one-click) or the preferences page. */
export async function unsubscribeUser(userId: string, list: EmailList): Promise<boolean> {
  const data = list === "cart" ? { emailCartReminders: false } : { newArrivalsGems: false, newArrivalsJewelry: false };
  const result = await prisma.user.updateMany({ where: { id: userId }, data });
  return result.count > 0;
}

export const LIST_LABELS: Record<EmailList, string> = {
  cart: "cart reminders",
  arrivals: "new arrivals emails",
};
