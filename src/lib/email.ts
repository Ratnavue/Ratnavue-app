import { Resend } from "resend";
import nodemailer, { type Transporter } from "nodemailer";

// A thin dispatch layer alongside (not replacing) the in-app Notification
// row lib/notifications.ts already writes for every customer-facing event
// — this is the new, separate channel for the handful of things that
// genuinely need to reach someone who isn't currently logged in and
// checking the bell: order confirmation and password reset.
//
// Deliberately never throws. Every call site treats email as a best-effort
// side channel, same as createNotification already is: a misconfigured or
// down email provider should never block registration, checkout, or a
// password-reset request from otherwise succeeding. Returns a result
// instead so a caller that specifically needs to know (password reset,
// which has nothing else to fall back on) can react — see
// lib/password-reset.ts's dev-mode console fallback.
export interface SendEmailResult {
  ok: boolean;
  error?: string;
}

// Real, monitored mailboxes — distinct from EMAIL_FROM (a no-reply sending
// address), so a customer hitting "reply" on an order/account email lands
// somewhere a human actually reads, instead of bouncing.
export const SUPPORT_EMAIL = "support@ratnavue.com";
export const SALES_EMAIL = "sales@ratnavue.com";

// Two ways to send, picked by which settings are present:
// - SMTP (Spacemail, or any mailbox host): SMTP_USER + SMTP_PASSWORD, with
//   SMTP_HOST/SMTP_PORT defaulting to Spacemail's mail.spacemail.com:465
//   (SSL). Checked first, so filling these in switches sending over.
// - Resend: RESEND_API_KEY, as before.
// EMAIL_FROM is the sender; over SMTP it falls back to the mailbox itself,
// since a mailbox host only sends as that address (or its aliases).
export type EmailProvider = "smtp" | "resend";

interface SmtpSettings {
  host: string;
  port: number;
  user: string;
  pass: string;
}

function smtpSettings(): SmtpSettings | null {
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASSWORD;
  if (!user || !pass) return null;
  const port = Number(process.env.SMTP_PORT) || 465;
  return { host: process.env.SMTP_HOST?.trim() || "mail.spacemail.com", port, user, pass };
}

/** Which way email goes out right now, or null when it isn't set up. */
export function emailProvider(): EmailProvider | null {
  if (smtpSettings()) return "smtp";
  if (process.env.RESEND_API_KEY) return "resend";
  return null;
}

function fromAddress(): string | null {
  const from = process.env.EMAIL_FROM?.trim();
  if (from) return from;
  const smtp = smtpSettings();
  return smtp ? `Ratnavue <${smtp.user}>` : null;
}

let resendClient: Resend | null | undefined;
let smtpTransport: Transporter | null | undefined;

function getResend(): Resend | null {
  if (resendClient !== undefined) return resendClient;
  const apiKey = process.env.RESEND_API_KEY;
  resendClient = apiKey ? new Resend(apiKey) : null;
  return resendClient;
}

function getSmtp(): Transporter | null {
  if (smtpTransport !== undefined) return smtpTransport;
  const smtp = smtpSettings();
  smtpTransport = smtp
    ? nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        // 465 is SSL from the start; 587 upgrades with STARTTLS.
        secure: smtp.port === 465,
        requireTLS: smtp.port !== 465,
        auth: { user: smtp.user, pass: smtp.pass },
        // Short limits: a request (checkout, a reply) waits on this, and a
        // mail server that doesn't answer shouldn't hold it for minutes.
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
      })
    : null;
  return smtpTransport;
}

/** Where an account's own emails go: its address, plus its confirmed
 * second address if it has one (User.secondaryEmail). Sign-in codes and
 * password resets don't use this: they go to the main address only. */
export function accountRecipients(user: { email: string; secondaryEmail?: string | null }): string[] {
  const second = user.secondaryEmail?.trim();
  return second && second.toLowerCase() !== user.email.toLowerCase() ? [user.email, second] : [user.email];
}

/** `to` may list several addresses of the same person (see accountRecipients). */
export async function sendEmail(input: { to: string | string[]; subject: string; html: string; text: string; replyTo?: string; headers?: Record<string, string> }): Promise<SendEmailResult> {
  const provider = emailProvider();
  const from = fromAddress();
  if (!provider || !from) {
    return { ok: false, error: "Email isn't configured (set SMTP_USER/SMTP_PASSWORD, or RESEND_API_KEY and EMAIL_FROM)." };
  }

  try {
    if (provider === "smtp") {
      await getSmtp()!.sendMail({ from, to: input.to, subject: input.subject, html: input.html, text: input.text, replyTo: input.replyTo, ...(input.headers ? { headers: input.headers } : {}) });
      return { ok: true };
    }
    const result = await getResend()!.emails.send({ from, to: input.to, subject: input.subject, html: input.html, text: input.text, replyTo: input.replyTo, ...(input.headers ? { headers: input.headers } : {}) });
    if (result.error) return { ok: false, error: result.error.message };
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not send the email." };
  }
}
