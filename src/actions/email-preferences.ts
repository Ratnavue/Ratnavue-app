"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/rbac";
import { getMarket } from "@/lib/market";
import { parseFrequency } from "@/lib/marketing-emails-shared";
import { verifyUnsubscribeToken } from "@/lib/email-unsubscribe";
import { unsubscribeUser } from "@/lib/email-preferences";
import type { ActionResult } from "./auth";

const preferencesSchema = z.object({
  cartReminders: z.boolean(),
  newArrivalsGems: z.boolean(),
  newArrivalsJewelry: z.boolean(),
  frequency: z.enum(["daily", "weekly"]),
});

/** /account/email-preferences. Signing up for new arrivals starts from now
 * (only pieces listed after this), and from the storefront they're on. */
export async function updateEmailPreferences(input: z.infer<typeof preferencesSchema>): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = preferencesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please check your choices." };
  const { cartReminders, newArrivalsGems, newArrivalsJewelry, frequency } = parsed.data;

  const current = await prisma.user.findUnique({ where: { id: user.id }, select: { newArrivalsGems: true, newArrivalsJewelry: true } });
  const wasSubscribed = !!current && (current.newArrivalsGems || current.newArrivalsJewelry);
  const subscribing = (newArrivalsGems || newArrivalsJewelry) && !wasSubscribed;

  await prisma.user.update({
    where: { id: user.id },
    data: {
      emailCartReminders: cartReminders,
      newArrivalsGems,
      newArrivalsJewelry,
      newArrivalsFrequency: parseFrequency(frequency),
      ...(newArrivalsGems || newArrivalsJewelry ? { newArrivalsMarket: await getMarket() } : {}),
      ...(subscribing ? { newArrivalsSentAt: new Date() } : {}),
    },
  });
  revalidatePath("/account/email-preferences");
  return { ok: true };
}

/** The unsubscribe page's button (app/email/unsubscribe). Works signed out:
 * the signed link is the permission. */
export async function unsubscribeByLink(formData: FormData): Promise<ActionResult> {
  const userId = String(formData.get("u") ?? "");
  const list = String(formData.get("l") ?? "");
  const token = String(formData.get("t") ?? "");
  if (!verifyUnsubscribeToken(userId, list, token)) return { ok: false, error: "This unsubscribe link isn't valid." };
  await unsubscribeUser(userId, list);
  return { ok: true };
}
