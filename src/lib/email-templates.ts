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
// staff and wholesale account emails and the shop's own alerts are English.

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

export function wholesaleAccountCreatedEmail(input: { email: string; temporaryPassword: string; changePasswordUrl: string }): EmailContent {
  const subject = "Your Ratnavue wholesale account is ready";
  const html = emailLayout(`
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:normal;color:#2b2b28;">Your wholesale account is ready</h1>
    <p style="margin:0 0 20px;">An account has been created for you on Ratnavue's wholesale program. Sign in with the temporary password below, then change it right away.</p>
    <p style="margin:0 0 8px;"><strong>Email:</strong> ${input.email}</p>
    <p style="margin:0 0 24px;"><strong>Temporary password:</strong> ${input.temporaryPassword}</p>
    <p style="margin:0 0 24px;">
      <a href="${input.changePasswordUrl}" style="display:inline-block;background-color:#2b2b28;color:#ffffff;text-decoration:none;padding:12px 28px;border-radius:4px;font-family:Arial,sans-serif;font-size:14px;">Change Password</a>
    </p>
    <p style="margin:0;font-size:13px;color:#6b6b66;">For your security, please change this password the first time you sign in.</p>
  `);
  const text = `Your Ratnavue wholesale account is ready\n\nEmail: ${input.email}\nTemporary password: ${input.temporaryPassword}\n\nSign in and change your password right away: ${input.changePasswordUrl}`;
  return { subject, html, text };
}

export function staffAccountCreatedEmail(input: { email: string; temporaryPassword: string; changePasswordUrl: string; marketScopeLabel: string; areasLabel?: string }): EmailContent {
  const subject = "Your Ratnavue staff account is ready";
  const html = emailLayout(`
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:normal;color:#2b2b28;">Your staff account is ready</h1>
    <p style="margin:0 0 20px;">An account has been created for you on Ratnavue's admin back office, covering <strong>${input.marketScopeLabel}</strong>${input.areasLabel ? `, with access to: <strong>${input.areasLabel}</strong>` : ""}. Sign in with the temporary password below, then change it right away.</p>
    <p style="margin:0 0 8px;"><strong>Email:</strong> ${input.email}</p>
    <p style="margin:0 0 24px;"><strong>Temporary password:</strong> ${input.temporaryPassword}</p>
    <p style="margin:0 0 24px;">
      <a href="${input.changePasswordUrl}" style="display:inline-block;background-color:#2b2b28;color:#ffffff;text-decoration:none;padding:12px 28px;border-radius:4px;font-family:Arial,sans-serif;font-size:14px;">Change Password</a>
    </p>
    <p style="margin:0;font-size:13px;color:#6b6b66;">For your security, please change this password the first time you sign in.</p>
  `);
  const text = `Your Ratnavue staff account is ready\n\nScope: ${input.marketScopeLabel}${input.areasLabel ? `\nAccess: ${input.areasLabel}` : ""}\nEmail: ${input.email}\nTemporary password: ${input.temporaryPassword}\n\nSign in and change your password right away: ${input.changePasswordUrl}`;
  return { subject, html, text };
}

export function staffAccessGrantedEmail(input: { marketScopeLabel: string; areasLabel: string; adminUrl: string }): EmailContent {
  const subject = "You now have staff access on Ratnavue";
  const html = emailLayout(`
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:normal;color:#2b2b28;">You now have staff access</h1>
    <p style="margin:0 0 20px;">Your existing Ratnavue account has been given access to the admin back office, covering <strong>${input.marketScopeLabel}</strong>. You can manage: <strong>${input.areasLabel}</strong>.</p>
    <p style="margin:0 0 24px;">Sign in with your usual email and password, then open the Admin Portal from your account menu.</p>
    <p style="margin:0 0 24px;">
      <a href="${input.adminUrl}" style="display:inline-block;background-color:#2b2b28;color:#ffffff;text-decoration:none;padding:12px 28px;border-radius:4px;font-family:Arial,sans-serif;font-size:14px;">Open Admin Portal</a>
    </p>
  `);
  const text = `You now have staff access on Ratnavue\n\nCovers: ${input.marketScopeLabel}\nYou can manage: ${input.areasLabel}\n\nOpen the Admin Portal: ${input.adminUrl}`;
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

/** The one-time code for verifying a new account or signing in with
 * two-step sign-in on — lib/email-codes.ts. */
export function emailCodeEmail(input: { code: string; purpose: "verify" | "login"; minutes: number }, t: EmailT): EmailContent {
  const verify = input.purpose === "verify";
  const subject = t(verify ? "code.subjectVerify" : "code.subjectLogin", { code: input.code });
  const heading = t(verify ? "code.headingVerify" : "code.headingLogin");
  const body = t(verify ? "code.bodyVerify" : "code.bodyLogin");
  const after = `${t("code.expires", { minutes: input.minutes })} ${t(verify ? "code.ignoreVerify" : "code.ignoreLogin")}`;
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
export function staffAlertEmail(input: { subject: string; heading: string; rows: [string, string][]; items?: string[]; actionUrl: string; actionLabel: string }): EmailContent {
  const rows = input.rows
    .map(([label, value]) => `<tr><td style="padding:6px 16px 6px 0;color:#6b6b66;font-size:13px;font-family:Arial,sans-serif;white-space:nowrap;vertical-align:top;">${escapeHtml(label)}</td><td style="padding:6px 0;">${escapeHtml(value)}</td></tr>`)
    .join("");
  const items = input.items?.length
    ? `<p style="margin:16px 0 6px;font-size:13px;color:#6b6b66;font-family:Arial,sans-serif;">Items</p><ul style="margin:0;padding-left:20px;">${input.items.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>`
    : "";
  const html = emailLayout(`
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:normal;color:#2b2b28;">${escapeHtml(input.heading)}</h1>
    <table role="presentation" cellpadding="0" cellspacing="0" style="font-size:15px;">${rows}</table>
    ${items}
    ${button(input.actionUrl, input.actionLabel)}
  `);
  const text = `${input.heading}\n\n${input.rows.map(([l, v]) => `${l}: ${v}`).join("\n")}${input.items?.length ? `\n\nItems:\n${input.items.map((i) => `- ${i}`).join("\n")}` : ""}\n\n${input.actionLabel}: ${input.actionUrl}`;
  return { subject: input.subject, html, text };
}
