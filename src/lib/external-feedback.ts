import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { sharedReplyEmail, staffAlertEmail } from "@/lib/email-templates";
import { emailTranslator } from "@/lib/email-i18n";
import { getCommerceSettings } from "@/lib/commerce-settings";
import { shareState } from "@/lib/external-share";
import { salesInbox } from "@/lib/staff-alerts";
import { SITE_URL } from "@/lib/seo";

// The buyer's side of a shared request (/shared/<token>): thumbs up or
// down on an offer, comments, and an email to hear back on. Everything
// here needs the link's pass (the code was typed), and the link working.

const base = () => process.env.AUTH_URL ?? "http://localhost:3000";

/** Tells the shop what the buyer did, at once: the buyer-alert addresses (or the sales inbox). Best-effort: never throws. */
export async function alertBuyerFeedback(input: { requestId: string; offer: string | null; what: "interested" | "notForMe" | "comment"; comment?: string; buyerEmail?: string | null }): Promise<void> {
  try {
    const request = await prisma.externalRequest.findUnique({ where: { id: input.requestId }, select: { title: true, buyer: { select: { name: true } } } });
    if (!request) return;
    let locale = "en";
    let recipients = [salesInbox()];
    try {
      const settings = await getCommerceSettings();
      locale = settings.salesAlertLocale;
      if (settings.buyerAlertEmails.length) recipients = settings.buyerAlertEmails;
    } catch {
      // English, to the sales inbox, then.
    }
    const t = await emailTranslator(locale);
    const heading = t(`salesAlert.buyer${input.what === "interested" ? "Interested" : input.what === "notForMe" ? "NotForMe" : "Commented"}`, { buyer: request.buyer.name });
    const content = staffAlertEmail({
      subject: heading,
      heading,
      rows: [
        [t("salesAlert.buyerRequest"), request.title ?? ""],
        [t("salesAlert.buyerOffer"), input.offer ?? ""],
        [t("salesAlert.buyerComment"), input.comment ? (input.comment.length > 600 ? `${input.comment.slice(0, 600)}…` : input.comment) : ""],
      ].filter((row): row is [string, string] => !!row[1]),
      actionUrl: `${base()}/admin/external-buyers/requests/${input.requestId}`,
      actionLabel: t("salesAlert.openRequest"),
    }, t);
    // Each address gets its own copy, so one bad address can't stop the rest.
    const results = await Promise.all(recipients.map((to) => sendEmail({ to, ...content, ...(input.buyerEmail ? { replyTo: input.buyerEmail } : {}) })));
    results.forEach((result, i) => {
      if (!result.ok) console.warn(`Buyer feedback alert not sent to recipient ${i + 1} for request ${input.requestId}: ${result.error}`);
    });
  } catch (error) {
    console.warn(`Buyer feedback alert failed for request ${input.requestId}:`, error);
  }
}

/** Emails each buyer who left an address on a working link of this request that the shop replied. Best-effort. */
export async function emailBuyersOfReply(requestId: string, reply: string): Promise<number> {
  let sent = 0;
  try {
    const [request, shares] = await Promise.all([
      prisma.externalRequest.findUnique({ where: { id: requestId }, select: { title: true } }),
      prisma.externalRequestShare.findMany({ where: { requestId, buyerEmail: { not: null } }, select: { token: true, buyerEmail: true, buyerLocale: true, maxOpens: true, opens: true, expiresAt: true, pausedAt: true, lockedAt: true } }),
    ]);
    const seen = new Set<string>();
    for (const share of shares) {
      const email = share.buyerEmail!.toLowerCase();
      const state = shareState(share);
      if (seen.has(email) || state === "paused" || state === "expired") continue;
      seen.add(email);
      const t = await emailTranslator(share.buyerLocale);
      const content = sharedReplyEmail({ title: request?.title || t("sharedReply.yourRequest"), reply, url: `${SITE_URL}/shared/${share.token}` }, t);
      const result = await sendEmail({ to: share.buyerEmail!, ...content });
      if (result.ok) sent++;
      else console.warn(`Reply email not sent for request ${requestId}: ${result.error}`);
    }
  } catch (error) {
    console.warn(`Reply emails failed for request ${requestId}:`, error);
  }
  return sent;
}

/** A sample buyer alert to each address, to check they arrive. The result for each, in order. */
export async function sendBuyerAlertTest(recipients: string[]): Promise<{ to: string; ok: boolean; error?: string }[]> {
  let locale = "en";
  try {
    locale = (await getCommerceSettings()).salesAlertLocale;
  } catch {
    // English, then.
  }
  const t = await emailTranslator(locale);
  const heading = t("salesAlert.buyerTest");
  const content = staffAlertEmail({ subject: heading, heading, rows: [], actionUrl: `${base()}/admin/external-buyers`, actionLabel: t("salesAlert.openRequest") }, t);
  return Promise.all(
    recipients.map(async (to) => {
      const result = await sendEmail({ to, ...content });
      return result.ok ? { to, ok: true } : { to, ok: false, error: result.error };
    }),
  );
}
