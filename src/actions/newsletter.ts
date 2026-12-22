"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getMarket } from "@/lib/market";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { sendEmail, SUPPORT_EMAIL } from "@/lib/email";
import { confirmSubscriptionEmail } from "@/lib/email-templates";
import { emailTranslator, requestLocale } from "@/lib/email-i18n";
import { confirmToken, verifyConfirmToken } from "@/lib/email-unsubscribe";
import { parseFrequency } from "@/lib/marketing-emails-shared";

// The footer's new-arrivals sign-up for guests (components/layout/
// NewsletterSignup.tsx). Double opt-in: nothing is sent until the address
// confirms. The answer is the same whether or not the address was already
// signed up, so the form can't be used to find out who is.

export type NewsletterResult = { ok: true } | { ok: false; error: "invalidEmail" | "pickOne" | "tooMany" | "failed" };

const schema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  gems: z.boolean(),
  jewelry: z.boolean(),
  frequency: z.enum(["daily", "weekly"]),
  // Left empty by people; filled in by bots.
  website: z.string().max(0).optional(),
});

export async function subscribeToNewArrivals(input: z.input<typeof schema>): Promise<NewsletterResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues.some((i) => i.path[0] === "website") ? "failed" : "invalidEmail" };
  const { email, gems, jewelry, frequency } = parsed.data;
  if (!gems && !jewelry) return { ok: false, error: "pickOne" };

  const ip = await getClientIp();
  const [byIp, byEmail] = await Promise.all([
    checkRateLimit(`newsletter-ip:${ip}`, { limit: 5, windowSeconds: 60 * 60 }),
    checkRateLimit(`newsletter-email:${email}`, { limit: 3, windowSeconds: 24 * 60 * 60 }),
  ]);
  if (!byIp.allowed || !byEmail.allowed) return { ok: false, error: "tooMany" };

  const market = await getMarket();
  // Their emails come in the language they signed up in.
  const locale = await requestLocale();
  const prefs = { gems, jewelry, frequency: parseFrequency(frequency), market, locale };
  const existing = await prisma.newsletterSubscriber.findUnique({ where: { email } });
  if (existing?.confirmedAt) {
    // Already confirmed: just take the new choices.
    await prisma.newsletterSubscriber.update({ where: { id: existing.id }, data: prefs });
    return { ok: true };
  }
  const subscriber = existing
    ? await prisma.newsletterSubscriber.update({ where: { id: existing.id }, data: prefs })
    : await prisma.newsletterSubscriber.create({ data: { email, ...prefs } });

  const base = process.env.AUTH_URL ?? "http://localhost:3000";
  const confirmUrl = `${base}/email/confirm?s=${encodeURIComponent(subscriber.id)}&t=${confirmToken(subscriber.id)}`;
  const t = await emailTranslator(locale);
  const result = await sendEmail({ to: email, ...confirmSubscriptionEmail({ confirmUrl, gems, jewelry }, t), replyTo: SUPPORT_EMAIL });
  if (!result.ok) {
    console.warn(`Newsletter confirmation not sent: ${result.error}`);
    return { ok: false, error: "failed" };
  }
  return { ok: true };
}

/** The confirm page's button (app/email/confirm). New arrivals start from
 * the moment they confirm. */
export async function confirmNewArrivals(formData: FormData): Promise<{ ok: boolean }> {
  const id = String(formData.get("s") ?? "");
  const token = String(formData.get("t") ?? "");
  if (!verifyConfirmToken(id, token)) return { ok: false };
  const now = new Date();
  const result = await prisma.newsletterSubscriber.updateMany({ where: { id, confirmedAt: null }, data: { confirmedAt: now, sentAt: now } });
  if (result.count === 0) {
    // Already confirmed (a second click) is still a success.
    const exists = await prisma.newsletterSubscriber.count({ where: { id } });
    return { ok: exists > 0 };
  }
  return { ok: true };
}
