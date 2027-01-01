import { formatPrice } from "@/lib/utils";
import type { EmailT } from "@/lib/email-i18n";

// Hand-rolled HTML (no email templating library, matching this codebase's
// general preference for inline SVG/CSS over dependencies elsewhere) —
// deliberately plain: a centered block, system-font stack (custom
// @font-face is unreliable across email clients), and the site's
// charcoal/gold palette approximated with inline styles only, since email
// clients strip <style> blocks and don't support most modern CSS.
function emailLayout(bodyHtml: string): string {
  return `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background-color:#f7f5f1;font-family:Georgia,'Times New Roman',serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f7f5f1;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" style="max-width:520px;background-color:#ffffff;border:1px solid #e5e0d8;border-radius:8px;overflow:hidden;">
            <tr>
              <td style="padding:28px 32px 8px;">
                <p style="margin:0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#b8925a;font-family:Arial,sans-serif;">Ratnavue</p>
              </td>
            </tr>
            <tr>
              <td style="padding:8px 32px 32px;color:#2b2b28;font-size:15px;line-height:1.6;">
                ${bodyHtml}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

// Customer emails take `t`, a translator for the recipient's language
// (lib/email-i18n.ts; wording in messages/*.json under "emails"). The
// sales inbox alerts (staffAlertEmail) use the shop's chosen alert language.

const escapeHtml = (value: string) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const button = (url: string, label: string) =>
  `<p style="margin:24px 0 0;"><a href="${escapeHtml(url)}" style="display:inline-block;background-color:#2b2b28;color:#ffffff;text-decoration:none;padding:12px 28px;border-radius:4px;font-family:Arial,sans-serif;font-size:14px;">${escapeHtml(label)}</a></p>`;

const muted = (html: string) => `<p style="margin:24px 0 0;font-size:13px;color:#6b6b66;">${html}</p>`;

export function passwordResetEmail(input: { resetUrl: string; expiresInMinutes: number }, t: EmailT): EmailContent {
  const subject = t("passwordReset.subject");
  const body = t("passwordReset.body", { minutes: input.expiresInMinutes });
  const html = emailLayout(`
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:normal;color:#2b2b28;">${escapeHtml(t("passwordReset.heading"))}</h1>
    <p style="margin:0;">${escapeHtml(body)}</p>
    ${button(input.resetUrl, t("passwordReset.button"))}
    ${muted(escapeHtml(t("passwordReset.ignore")))}
  `);
  const text = `${subject}\n\n${body}\n${input.resetUrl}\n\n${t("passwordReset.ignore")}`;
  return { subject, html, text };
}

/** The email of a new account an admin set up with a temporary password
 * (staff or wholesale): who it is for, the login, and a button to change it. */
function temporaryLoginEmail(input: { subject: string; heading: string; body: string[]; email: string; temporaryPassword: string; changePasswordUrl: string }, t: EmailT): EmailContent {
  const html = emailLayout(`
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:normal;color:#2b2b28;">${escapeHtml(input.heading)}</h1>
    ${input.body.map((line) => `<p style="margin:0 0 20px;">${escapeHtml(line)}</p>`).join("")}
    <p style="margin:0 0 8px;"><strong>${escapeHtml(t("account.email"))}:</strong> ${escapeHtml(input.email)}</p>
    <p style="margin:0 0 4px;"><strong>${escapeHtml(t("account.temporaryPassword"))}:</strong> ${escapeHtml(input.temporaryPassword)}</p>
    ${button(input.changePasswordUrl, t("account.button"))}
    ${muted(escapeHtml(t("account.security")))}
  `);
  const text = `${input.heading}\n\n${input.body.join("\n")}\n\n${t("account.email")}: ${input.email}\n${t("account.temporaryPassword")}: ${input.temporaryPassword}\n\n${t("account.signInNow")}: ${input.changePasswordUrl}`;
  return { subject: input.subject, html, text };
}

export function wholesaleAccountCreatedEmail(input: { email: string; temporaryPassword: string; changePasswordUrl: string }, t: EmailT): EmailContent {
  return temporaryLoginEmail({ ...input, subject: t("wholesaleAccount.subject"), heading: t("wholesaleAccount.heading"), body: [t("wholesaleAccount.body")] }, t);
}

export type StaffScope = "intl" | "lk" | "both";

/** A new staff account. The areas are named as the Admin Portal names them,
 * which is in English. */
export function staffAccountCreatedEmail(
  input: { email: string; temporaryPassword: string; changePasswordUrl: string; marketScope: StaffScope; areasLabel?: string },
  t: EmailT,
): EmailContent {
  const intro = t("staffAccount.body", { scope: { t: `scope.${input.marketScope}` } });
  const body = [input.areasLabel ? `${intro} ${t("staffAccount.areas", { areas: input.areasLabel })}` : intro, t("staffAccount.signIn")];
  return temporaryLoginEmail({ ...input, subject: t("staffAccount.subject"), heading: t("staffAccount.heading"), body }, t);
}

export function staffAccessGrantedEmail(input: { marketScope: StaffScope; areasLabel: string; adminUrl: string }, t: EmailT): EmailContent {
  const subject = t("staffAccess.subject");
  const body = `${t("staffAccess.body", { scope: { t: `scope.${input.marketScope}` } })} ${t("staffAccount.areas", { areas: input.areasLabel })}`;
  const html = emailLayout(`
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:normal;color:#2b2b28;">${escapeHtml(t("staffAccess.heading"))}</h1>
    <p style="margin:0 0 20px;">${escapeHtml(body)}</p>
    <p style="margin:0;">${escapeHtml(t("staffAccess.signIn"))}</p>
    ${button(input.adminUrl, t("staffAccess.button"))}
  `);
  const text = `${t("staffAccess.heading")}\n\n${body}\n${t("staffAccess.signIn")}\n\n${t("staffAccess.button")}: ${input.adminUrl}`;
  return { subject, html, text };
}

export function orderConfirmationEmail(
  input: { orderNumber: string; currency: "USD" | "LKR"; total: number; items: { label: string; quantity: number; lineTotal: number }[]; orderUrl: string },
  t: EmailT,
): EmailContent {
  const subject = t("orderConfirmation.subject", { order: input.orderNumber });
  const body = t("orderConfirmation.body", { order: input.orderNumber });
  const rows = input.items
    .map(
      (item) =>
        `<tr><td style="padding:8px 0;border-bottom:1px solid #ece7dd;">${escapeHtml(item.label)} × ${item.quantity}</td><td style="padding:8px 0;border-bottom:1px solid #ece7dd;text-align:right;">${formatPrice(item.lineTotal, input.currency)}</td></tr>`,
    )
    .join("");
  const html = emailLayout(`
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:normal;color:#2b2b28;">${escapeHtml(t("orderConfirmation.heading"))}</h1>
    <p style="margin:0 0 20px;">${escapeHtml(body)}</p>
    <table role="presentation" width="100%" style="font-size:14px;margin:0 0 16px;">
      ${rows}
      <tr><td style="padding:12px 0 0;font-weight:bold;">${escapeHtml(t("orderConfirmation.total"))}</td><td style="padding:12px 0 0;text-align:right;font-weight:bold;">${formatPrice(input.total, input.currency)}</td></tr>
    </table>
    ${button(input.orderUrl, t("orderConfirmation.button"))}
  `);
  const itemLines = input.items.map((item) => `- ${item.label} × ${item.quantity}: ${formatPrice(item.lineTotal, input.currency)}`).join("\n");
  const text = `${body}\n\n${itemLines}\n\n${t("orderConfirmation.total")}: ${formatPrice(input.total, input.currency)}\n\n${t("orderConfirmation.button")}: ${input.orderUrl}`;
  return { subject, html, text };
}

export function shipmentStatusEmail(input: { orderNumber: string; status: "SHIPPED" | "DELIVERED"; carrier?: string; trackingNumber?: string; orderUrl: string }, t: EmailT): EmailContent {
  const shipped = input.status === "SHIPPED";
  const order = { order: input.orderNumber };
  const subject = t(shipped ? "shipment.subjectShipped" : "shipment.subjectDelivered", order);
  const heading = t(shipped ? "shipment.headingShipped" : "shipment.headingDelivered");
  const body = t(shipped ? "shipment.bodyShipped" : "shipment.bodyDelivered", order);
  const tracking = shipped && input.carrier && input.trackingNumber;
  const html = emailLayout(`
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:normal;color:#2b2b28;">${escapeHtml(heading)}</h1>
    <p style="margin:0 0 16px;">${escapeHtml(body)}</p>
    ${tracking ? `<p style="margin:0 0 4px;">${escapeHtml(t("shipment.carrier"))}: <strong>${escapeHtml(input.carrier!)}</strong><br/>${escapeHtml(t("shipment.trackingNumber"))}: <strong>${escapeHtml(input.trackingNumber!)}</strong></p>` : ""}
    ${button(input.orderUrl, t("shipment.button"))}
  `);
  const text = `${heading}\n\n${body}${tracking ? `\n${t("shipment.carrier")}: ${input.carrier}\n${t("shipment.trackingNumber")}: ${input.trackingNumber}` : ""}\n\n${t("shipment.button")}: ${input.orderUrl}`;
  return { subject, html, text };
}

/** The email copy of an in-app (bell) notification — see createNotification
 * in lib/notifications.ts. Subject, message and button arrive already in
 * the recipient's language. */
export function notificationEmail(input: { subject: string; message: string; actionUrl: string; actionLabel: string }, t: EmailT): EmailContent {
  const html = emailLayout(`
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:normal;color:#2b2b28;">${escapeHtml(input.subject)}</h1>
    <p style="margin:0;">${escapeHtml(input.message)}</p>
    ${button(input.actionUrl, input.actionLabel)}
    ${muted(escapeHtml(t("common.accountActivity")))}
  `);
  const text = `${input.subject}\n\n${input.message}\n\n${input.actionLabel}: ${input.actionUrl}`;
  return { subject: input.subject, html, text };
}

export interface EmailItem {
  name: string;
  url: string;
  imageUrl: string | null;
  /** Already formatted ("$1,200", "Rs 45,000"), or null when quote only. */
  price: string | null;
}

function itemRowsHtml(items: EmailItem[], t: EmailT): string {
  return items
    .map(
      (item) => `<tr>
        <td width="72" style="padding:10px 12px 10px 0;border-bottom:1px solid #ece7dd;vertical-align:middle;">
          ${item.imageUrl ? `<a href="${escapeHtml(item.url)}"><img src="${escapeHtml(item.imageUrl)}" width="64" height="64" alt="" style="display:block;width:64px;height:64px;object-fit:cover;border-radius:6px;border:0;" /></a>` : ""}
        </td>
        <td style="padding:10px 0;border-bottom:1px solid #ece7dd;vertical-align:middle;">
          <a href="${escapeHtml(item.url)}" style="color:#2b2b28;text-decoration:none;">${escapeHtml(item.name)}</a>
          <br /><span style="font-size:13px;color:#8a7350;font-family:Arial,sans-serif;">${escapeHtml(item.price ?? t("common.priceOnRequest"))}</span>
        </td>
      </tr>`,
    )
    .join("");
}

const itemLinesText = (items: EmailItem[], t: EmailT) => items.map((item) => `- ${item.name} (${item.price ?? t("common.priceOnRequest")}): ${item.url}`).join("\n");

function optionalEmailFooter(unsubscribeUrl: string, preferencesUrl: string, why: string, t: EmailT): string {
  return `<p style="margin:24px 0 0;font-size:12px;color:#8b8b86;font-family:Arial,sans-serif;">${escapeHtml(why)}
    <a href="${escapeHtml(unsubscribeUrl)}" style="color:#8b8b86;">${escapeHtml(t("common.unsubscribe"))}</a> ·
    <a href="${escapeHtml(preferencesUrl)}" style="color:#8b8b86;">${escapeHtml(t("common.preferences"))}</a></p>`;
}

/** "You left something in your cart" — lib/marketing-emails.ts. */
export function cartReminderEmail(input: { firstName: string | null; items: EmailItem[]; moreCount: number; cartUrl: string; unsubscribeUrl: string; preferencesUrl: string }, t: EmailT): EmailContent {
  const subject = input.items.length === 1 && input.moreCount === 0 ? t("cartReminder.subjectOne", { item: input.items[0].name }) : t("cartReminder.subjectMany");
  const greeting = input.firstName ? t("cartReminder.greetingName", { name: input.firstName }) : t("cartReminder.greeting");
  const more = input.moreCount > 0 ? `<p style="margin:12px 0 0;font-size:14px;color:#6b6b66;">${escapeHtml(t("cartReminder.more", { count: input.moreCount }))}</p>` : "";
  const html = emailLayout(`
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:normal;color:#2b2b28;">${escapeHtml(t("cartReminder.heading"))}</h1>
    <p style="margin:0 0 16px;">${escapeHtml(greeting)} ${escapeHtml(t("cartReminder.body"))}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px;">${itemRowsHtml(input.items, t)}</table>
    ${more}
    ${button(input.cartUrl, t("cartReminder.button"))}
    ${optionalEmailFooter(input.unsubscribeUrl, input.preferencesUrl, t("cartReminder.why"), t)}
  `);
  const text = `${greeting} ${t("cartReminder.body")}\n\n${itemLinesText(input.items, t)}${input.moreCount > 0 ? `\n${t("cartReminder.more", { count: input.moreCount })}` : ""}\n\n${t("cartReminder.button")}: ${input.cartUrl}\n\n${t("common.unsubscribe")}: ${input.unsubscribeUrl}`;
  return { subject, html, text };
}

/** The new-arrivals email — lib/marketing-emails.ts. */
export function newArrivalsEmail(input: { items: EmailItem[]; totalCount: number; browseUrl: string; unsubscribeUrl: string; preferencesUrl: string }, t: EmailT): EmailContent {
  const one = input.totalCount === 1;
  const subject = one ? t("newArrivals.subjectOne", { item: input.items[0].name }) : t("newArrivals.subjectMany", { count: input.totalCount });
  const intro = one ? t("newArrivals.introOne") : t("newArrivals.introMany", { count: input.totalCount });
  const action = input.totalCount > input.items.length ? t("newArrivals.seeAll", { count: input.totalCount }) : t("newArrivals.browse");
  const html = emailLayout(`
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:normal;color:#2b2b28;">${escapeHtml(t("newArrivals.heading"))}</h1>
    <p style="margin:0 0 16px;">${escapeHtml(intro)}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px;">${itemRowsHtml(input.items, t)}</table>
    ${button(input.browseUrl, action)}
    ${optionalEmailFooter(input.unsubscribeUrl, input.preferencesUrl, t("newArrivals.why"), t)}
  `);
  const text = `${t("newArrivals.heading")}\n\n${itemLinesText(input.items, t)}\n\n${action}: ${input.browseUrl}\n\n${t("common.unsubscribe")}: ${input.unsubscribeUrl}`;
  return { subject, html, text };
}

/** The footer sign-up's double opt-in — actions/newsletter.ts. */
export function confirmSubscriptionEmail(input: { confirmUrl: string; gems: boolean; jewelry: boolean }, t: EmailT): EmailContent {
  const subject = t("confirmSubscription.subject");
  const body = t(input.gems && input.jewelry ? "confirmSubscription.bodyBoth" : input.gems ? "confirmSubscription.bodyGems" : "confirmSubscription.bodyJewelry");
  const html = emailLayout(`
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:normal;color:#2b2b28;">${escapeHtml(t("confirmSubscription.heading"))}</h1>
    <p style="margin:0;">${escapeHtml(body)}</p>
    ${button(input.confirmUrl, t("confirmSubscription.button"))}
    ${muted(escapeHtml(t("confirmSubscription.ignore")))}
  `);
  const text = `${body}\n${input.confirmUrl}\n\n${t("confirmSubscription.ignore")}`;
  return { subject, html, text };
}

// emails.code keys for each kind of code (lib/email-codes.ts).
const CODE_KEYS = {
  verify: { subject: "subjectVerify", heading: "headingVerify", body: "bodyVerify", ignore: "ignoreVerify" },
  login: { subject: "subjectLogin", heading: "headingLogin", body: "bodyLogin", ignore: "ignoreLogin" },
  signin: { subject: "subjectLogin", heading: "headingLogin", body: "bodySignin", ignore: "ignoreSignin" },
  secondary: { subject: "subjectSecondary", heading: "headingSecondary", body: "bodySecondary", ignore: "ignoreSecondary" },
} as const;

/** A one-time code: verifying a new account, two-step sign-in, signing in
 * without a password, or confirming a second address — lib/email-codes.ts. */
export function emailCodeEmail(input: { code: string; purpose: keyof typeof CODE_KEYS; minutes: number }, t: EmailT): EmailContent {
  const keys = CODE_KEYS[input.purpose];
  const subject = t(`code.${keys.subject}`, { code: input.code });
  const heading = t(`code.${keys.heading}`);
  const body = t(`code.${keys.body}`);
  const after = `${t("code.expires", { minutes: input.minutes })} ${t(`code.${keys.ignore}`)}`;
  const html = emailLayout(`
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:normal;color:#2b2b28;">${escapeHtml(heading)}</h1>
    <p style="margin:0 0 20px;">${escapeHtml(body)}</p>
    <p style="margin:0 0 20px;font-size:32px;letter-spacing:8px;font-family:'Courier New',monospace;color:#2b2b28;"><strong>${input.code}</strong></p>
    <p style="margin:0;font-size:13px;color:#6b6b66;">${escapeHtml(after)}</p>
  `);
  const text = `${heading}: ${input.code}\n\n${body}\n${after}`;
  return { subject, html, text };
}

/** An alert to the shop's own sales inbox — lib/staff-alerts.ts. */
export function staffAlertEmail(input: { subject: string; heading: string; rows: [string, string][]; items?: string[]; actionUrl: string; actionLabel: string }, t: EmailT): EmailContent {
  const itemsLabel = t("salesAlert.items");
  const rows = input.rows
    .map(([label, value]) => `<tr><td style="padding:6px 16px 6px 0;color:#6b6b66;font-size:13px;font-family:Arial,sans-serif;white-space:nowrap;vertical-align:top;">${escapeHtml(label)}</td><td style="padding:6px 0;">${escapeHtml(value)}</td></tr>`)
    .join("");
  const items = input.items?.length
    ? `<p style="margin:16px 0 6px;font-size:13px;color:#6b6b66;font-family:Arial,sans-serif;">${escapeHtml(itemsLabel)}</p><ul style="margin:0;padding-left:20px;">${input.items.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>`
    : "";
  const html = emailLayout(`
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:normal;color:#2b2b28;">${escapeHtml(input.heading)}</h1>
    <table role="presentation" cellpadding="0" cellspacing="0" style="font-size:15px;">${rows}</table>
    ${items}
    ${button(input.actionUrl, input.actionLabel)}
  `);
  const text = `${input.heading}\n\n${input.rows.map(([l, v]) => `${l}: ${v}`).join("\n")}${input.items?.length ? `\n\n${itemsLabel}:\n${input.items.map((i) => `- ${i}`).join("\n")}` : ""}\n\n${input.actionLabel}: ${input.actionUrl}`;
  return { subject: input.subject, html, text };
}

/** To a buyer who left their email on a shared request: the shop replied. No code in it, only the link. */
export function sharedReplyEmail(input: { title: string; reply: string; url: string }, t: EmailT): EmailContent {
  const subject = t("sharedReply.subject", { title: input.title });
  const html = emailLayout(`
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:normal;color:#2b2b28;">${escapeHtml(t("sharedReply.heading"))}</h1>
    <p style="margin:0 0 12px;">${escapeHtml(t("sharedReply.intro", { title: input.title }))}</p>
    <blockquote style="margin:0;padding:12px 16px;border-left:3px solid #c9a96e;background:#faf7f0;white-space:pre-line;">${escapeHtml(input.reply)}</blockquote>
    ${button(input.url, t("sharedReply.open"))}
    ${muted(escapeHtml(t("sharedReply.codeNote")))}
  `);
  const text = `${t("sharedReply.heading")}\n\n${t("sharedReply.intro", { title: input.title })}\n\n${input.reply}\n\n${t("sharedReply.open")}: ${input.url}\n\n${t("sharedReply.codeNote")}`;
  return { subject, html, text };
}

export interface MemoEmailItem {
  label: string;
  description?: string | null;
  value?: number | null;
}

function memoItemsHtml(items: MemoEmailItem[], currency: "USD" | "LKR", t: EmailT): string {
  const rows = items
    .map(
      (item) =>
        `<tr><td style="padding:8px 0;border-bottom:1px solid #ece7dd;">${escapeHtml(item.label)}${item.description ? `<br/><span style="font-size:13px;color:#6b6b66;">${escapeHtml(item.description)}</span>` : ""}</td><td style="padding:8px 0;border-bottom:1px solid #ece7dd;text-align:right;white-space:nowrap;">${item.value != null ? formatPrice(item.value, currency) : escapeHtml(t("common.priceOnRequest"))}</td></tr>`,
    )
    .join("");
  return `<table role="presentation" width="100%" style="font-size:14px;margin:0 0 16px;">${rows}</table>`;
}

const memoItemsText = (items: MemoEmailItem[], currency: "USD" | "LKR", t: EmailT) =>
  items.map((item) => `- ${item.label}${item.description ? ` (${item.description})` : ""}: ${item.value != null ? formatPrice(item.value, currency) : t("common.priceOnRequest")}`).join("\n");

/** Items a promoter takes outside — lib/promoter-memos.ts. "buyer": the
 * person they're shown to; "promoter": their own record of what they hold;
 * "returned": the promoter's note that items came back; "overdue": a
 * reminder to the promoter that items are past due. `dueBack` arrives
 * already formatted in the recipient's language. */
export function memoEmail(
  input: { kind: "buyer" | "promoter" | "returned" | "overdue"; ref: string; promoterName: string; customerName: string; items: MemoEmailItem[]; currency: "USD" | "LKR"; dueBack?: string | null },
  t: EmailT,
): EmailContent {
  const values = { ref: input.ref, promoter: input.promoterName, customer: input.customerName, count: input.items.length, date: input.dueBack ?? "" };
  const subject = t(`memo.${input.kind}Subject`, values);
  const heading = t(`memo.${input.kind}Heading`);
  const body = t(`memo.${input.kind}Body`, values);
  // An overdue reminder already names the date in its body.
  const due = (input.kind === "buyer" || input.kind === "promoter") && input.dueBack ? t("memo.dueBack", { date: input.dueBack }) : null;
  const after = input.kind === "buyer" ? t("memo.buyerAfter", values) : input.kind === "promoter" ? t("memo.promoterAfter", values) : input.kind === "overdue" ? t("memo.overdueAfter", values) : null;
  const html = emailLayout(`
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:normal;color:#2b2b28;">${escapeHtml(heading)}</h1>
    <p style="margin:0 0 20px;">${escapeHtml(body)}</p>
    ${memoItemsHtml(input.items, input.currency, t)}
    ${due ? `<p style="margin:0 0 12px;"><strong>${escapeHtml(due)}</strong></p>` : ""}
    <p style="margin:0 0 4px;font-size:13px;color:#6b6b66;">${escapeHtml(t("memo.reference", { ref: input.ref }))}</p>
    ${after ? muted(escapeHtml(after)) : ""}
  `);
  const text = [heading, "", body, "", memoItemsText(input.items, input.currency, t), due ? `\n${due}` : "", "", t("memo.reference", { ref: input.ref }), after ? `\n${after}` : ""].join("\n");
  return { subject, html, text };
}

/** A promoter's commission payout has been sent (lib/sales-referrals.ts). */
export function payoutPaidEmail(input: { amount: string; reference?: string | null }, t: EmailT): EmailContent {
  const subject = t("payout.subject", { amount: input.amount });
  const html = emailLayout(`
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:normal;color:#2b2b28;">${escapeHtml(t("payout.heading"))}</h1>
    <p style="margin:0 0 16px;">${escapeHtml(t("payout.body", { amount: input.amount }))}</p>
    ${input.reference ? `<p style="margin:0 0 16px;">${escapeHtml(t("payout.reference", { ref: input.reference }))}</p>` : ""}
    ${muted(escapeHtml(t("payout.after")))}
  `);
  const text = [t("payout.heading"), "", t("payout.body", { amount: input.amount }), input.reference ? t("payout.reference", { ref: input.reference }) : "", "", t("payout.after")].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");
  return { subject, html, text };
}

/** To the account: sign-in with an authenticator app was turned on or off
 * (actions/authenticator.ts), by them or by the shop. A security notice:
 * someone else doing it shows up here. */
export function authenticatorChangedEmail(input: { on: boolean; byShop?: boolean; securityUrl: string }, t: EmailT): EmailContent {
  const state = input.on ? "on" : "off";
  const subject = t(`authenticator.${state}.subject`);
  const heading = t(`authenticator.${state}.heading`);
  const body = input.byShop ? t("authenticator.off.byShop") : t(`authenticator.${state}.body`);
  const html = emailLayout(`
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:normal;color:#2b2b28;">${escapeHtml(heading)}</h1>
    <p style="margin:0 0 16px;">${escapeHtml(body)}</p>
    ${button(input.securityUrl, t("authenticator.open"))}
    ${muted(escapeHtml(t("authenticator.notYou")))}
  `);
  const text = `${heading}\n\n${body}\n\n${t("authenticator.open")}: ${input.securityUrl}\n\n${t("authenticator.notYou")}`;
  return { subject, html, text };
}

/** To the account: a backup code was just used to sign in and only a few
 * are left (lib/authenticator.ts). Sent once per set of codes. */
export function backupCodesLowEmail(input: { remaining: number; securityUrl: string }, t: EmailT): EmailContent {
  const subject = t("authenticator.low.subject");
  const heading = t("authenticator.low.heading");
  const body = t("authenticator.low.body", { count: input.remaining });
  const html = emailLayout(`
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:normal;color:#2b2b28;">${escapeHtml(heading)}</h1>
    <p style="margin:0 0 16px;">${escapeHtml(body)}</p>
    ${button(input.securityUrl, t("authenticator.open"))}
    ${muted(escapeHtml(t("authenticator.low.notYou")))}
  `);
  const text = `${heading}\n\n${body}\n\n${t("authenticator.open")}: ${input.securityUrl}\n\n${t("authenticator.low.notYou")}`;
  return { subject, html, text };
}
