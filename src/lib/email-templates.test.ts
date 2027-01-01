import { describe, it, expect, vi, beforeAll } from "vitest";

// No admin wording overrides: the shipped messages/*.json only.
vi.mock("@/lib/translations", () => ({ getTranslationOverrides: async () => ({}), applyOverrides: (m: unknown) => m }));

import { passwordResetEmail, orderConfirmationEmail, shipmentStatusEmail, cartReminderEmail, confirmSubscriptionEmail, emailCodeEmail, newArrivalsEmail, staffAccountCreatedEmail, staffAccessGrantedEmail, wholesaleAccountCreatedEmail, memoEmail } from "@/lib/email-templates";
import { parseEmailLocale } from "@/lib/language-names";
import deMessages from "../../messages/de.json";
import { emailTranslator, type EmailT } from "@/lib/email-i18n";

let t: EmailT;
let de: EmailT;
beforeAll(async () => {
  t = await emailTranslator("en");
  de = await emailTranslator("de");
});

describe("passwordResetEmail", () => {
  it("includes the reset link in both the html and text bodies", () => {
    const email = passwordResetEmail({ resetUrl: "https://ratnavue.com/account/reset-password?token=abc123", expiresInMinutes: 60 }, t);
    expect(email.html).toContain("https://ratnavue.com/account/reset-password?token=abc123");
    expect(email.text).toContain("https://ratnavue.com/account/reset-password?token=abc123");
    expect(email.text).toContain("60 minutes");
    expect(email.subject).toMatch(/reset/i);
  });
});

describe("orderConfirmationEmail", () => {
  const base = {
    orderNumber: "ORD-2026-0042",
    currency: "USD" as const,
    total: 220,
    items: [
      { label: "Blue Sapphire", quantity: 1, lineTotal: 200 },
      { label: "Setting Fee", quantity: 1, lineTotal: 20 },
    ],
    orderUrl: "https://ratnavue.com/account/orders/abc123",
  };

  it("includes the order number, every line item, and the total", () => {
    const email = orderConfirmationEmail(base, t);
    expect(email.subject).toContain("ORD-2026-0042");
    expect(email.html).toContain("Blue Sapphire");
    expect(email.html).toContain("Setting Fee");
    expect(email.html).toContain("$220");
    expect(email.text).toContain("Blue Sapphire");
    expect(email.text).toContain(base.orderUrl);
  });

  it("formats totals in LKR for a Sri Lanka order", () => {
    const email = orderConfirmationEmail({ ...base, currency: "LKR", total: 66000 }, t);
    expect(email.html).toContain("Rs 66,000");
  });
});

describe("shipmentStatusEmail", () => {
  it("includes carrier and tracking details for a SHIPPED order", () => {
    const email = shipmentStatusEmail({
      orderNumber: "ORD-2026-0042", status: "SHIPPED", carrier: "DHL", trackingNumber: "1234567890",
      orderUrl: "https://ratnavue.com/account/orders/abc123",
    }, t);
    expect(email.subject).toMatch(/shipped/i);
    expect(email.html).toContain("DHL");
    expect(email.html).toContain("1234567890");
  });

  it("omits tracking details entirely for a DELIVERED order", () => {
    const email = shipmentStatusEmail({ orderNumber: "ORD-2026-0042", status: "DELIVERED", orderUrl: "https://ratnavue.com/account/orders/abc123" }, t);
    expect(email.subject).toMatch(/delivered/i);
    expect(email.html).not.toContain("Tracking number");
  });
});

describe("emails in the customer's language", () => {
  it("writes the same email in German, keeping links and values", () => {
    const english = shipmentStatusEmail({ orderNumber: "ORD-1", status: "SHIPPED", carrier: "DHL", trackingNumber: "99", orderUrl: "https://x.test/o" }, t);
    const german = shipmentStatusEmail({ orderNumber: "ORD-1", status: "SHIPPED", carrier: "DHL", trackingNumber: "99", orderUrl: "https://x.test/o" }, de);
    expect(german.subject).not.toBe(english.subject);
    expect(german.subject).toContain("ORD-1");
    expect(german.html).toContain("https://x.test/o");
    expect(german.html).toContain("DHL");
  });

  it("falls back to English for a language with no messages of its own", async () => {
    const custom = await emailTranslator("xx");
    expect(passwordResetEmail({ resetUrl: "https://x.test/r", expiresInMinutes: 30 }, custom).subject).toBe(passwordResetEmail({ resetUrl: "https://x.test/r", expiresInMinutes: 30 }, t).subject);
  });

  it("translates a value given as a key (a status inside a sentence)", async () => {
    expect(t("notify.quoteStatus", { status: { t: "status.QUOTED" } })).toContain(t("status.QUOTED"));
    expect(de("notify.quoteStatus", { status: { t: "status.QUOTED" } })).toContain(de("status.QUOTED"));
  });

  it("fills in every customer template without leaving a raw key", () => {
    const item = { name: "Blue Sapphire", url: "https://x.test/g", imageUrl: null, price: null };
    for (const tr of [t, de]) {
      const emails = [
        cartReminderEmail({ firstName: "Ana", items: [item], moreCount: 2, cartUrl: "https://x.test/c", unsubscribeUrl: "https://x.test/u", preferencesUrl: "https://x.test/p" }, tr),
        newArrivalsEmail({ items: [item], totalCount: 3, browseUrl: "https://x.test/b", unsubscribeUrl: "https://x.test/u", preferencesUrl: "https://x.test/p" }, tr),
        confirmSubscriptionEmail({ confirmUrl: "https://x.test/k", gems: true, jewelry: false }, tr),
        emailCodeEmail({ code: "123456", purpose: "login", minutes: 10 }, tr),
        emailCodeEmail({ code: "123456", purpose: "signin", minutes: 10 }, tr),
        emailCodeEmail({ code: "123456", purpose: "secondary", minutes: 10 }, tr),
      ];
      for (const email of emails) {
        expect(email.html).not.toMatch(/emails\.|[a-z]+\.[a-z]+[A-Z]/);
        expect(email.text).not.toContain("{");
      }
    }
  });
});

describe("code emails", () => {
  it("doesn't warn about a leaked password for a code-only sign-in", () => {
    const login = emailCodeEmail({ code: "123456", purpose: "login", minutes: 10 }, t);
    const signin = emailCodeEmail({ code: "123456", purpose: "signin", minutes: 10 }, t);
    expect(login.text).toContain("someone has your password");
    expect(signin.text).not.toContain("password:");
    expect(signin.subject).toBe("123456 is your Ratnavue sign-in code");
  });

  it("asks a second address to confirm itself", () => {
    const email = emailCodeEmail({ code: "654321", purpose: "secondary", minutes: 10 }, t);
    expect(email.subject).toBe("654321 confirms your second email for Ratnavue");
    expect(email.text).toContain("654321");
  });
});

describe("staff and wholesale account emails", () => {
  const login = { email: "new@example.com", temporaryPassword: "Temp-pass-1", changePasswordUrl: "https://x.test/change" };

  it("writes a new staff account email in its chosen language, with the login and areas", () => {
    const email = staffAccountCreatedEmail({ ...login, marketScope: "lk", areasLabel: "Orders, Gems" }, de);
    expect(email.subject).toBe(deMessages.emails.staffAccount.subject);
    expect(email.text).toContain(deMessages.emails.scope.lk);
    expect(email.text).toContain("Orders, Gems");
    expect(email.html).toContain("Temp-pass-1");
    expect(email.html).toContain("https://x.test/change");
  });

  it("writes the staff access and wholesale emails, in English by default", () => {
    expect(staffAccessGrantedEmail({ marketScope: "both", areasLabel: "Orders", adminUrl: "https://x.test/admin" }, t).text).toContain("both stores");
    const wholesale = wholesaleAccountCreatedEmail(login, t);
    expect(wholesale.subject).toBe("Your Ratnavue wholesale account is ready");
    expect(wholesale.text).toContain("new@example.com");
  });

  it("escapes the temporary password in the HTML", () => {
    expect(wholesaleAccountCreatedEmail({ ...login, temporaryPassword: "a<b>&c" }, t).html).toContain("a&lt;b&gt;&amp;c");
  });

  it("takes only a built-in language from the form", () => {
    expect(parseEmailLocale("si")).toBe("si");
    expect(parseEmailLocale("xx")).toBe("en");
    expect(parseEmailLocale("constructor")).toBe("en");
    expect(parseEmailLocale(null)).toBe("en");
  });
});

describe("memoEmail", () => {
  const base = { ref: "OUT-2027-0001", promoterName: "Ishan", customerName: "Nimal <b>", currency: "LKR" as const, items: [{ label: "Blue Sapphire", description: null, value: 250000 }, { label: "Gold ring", description: "18k", value: null }] };

  it("lists the items, the due date and the reference, escaped", () => {
    const email = memoEmail({ ...base, kind: "buyer", dueBack: "10 January 2027" }, t);
    expect(email.subject).toContain("OUT-2027-0001");
    for (const part of ["Blue Sapphire", "Gold ring", "18k", "10 January 2027", "OUT-2027-0001"]) {
      expect(email.html).toContain(part);
      expect(email.text).toContain(part);
    }
    expect(email.html).not.toContain("Nimal <b>");
    expect(email.text).not.toMatch(/\{\w+\}/);
  });

  it("writes the promoter's copy and the returned note in their language", () => {
    const copy = memoEmail({ ...base, kind: "promoter" }, de);
    expect(copy.subject).not.toBe(memoEmail({ ...base, kind: "promoter" }, t).subject);
    const back = memoEmail({ ...base, kind: "returned", dueBack: "ignored" }, t);
    expect(back.text).not.toContain("ignored");
    expect(back.text).toContain("Blue Sapphire");
  });

  it("reminds the promoter of items past due, naming the date once", () => {
    const email = memoEmail({ ...base, kind: "overdue", dueBack: "10 January 2027" }, t);
    expect(email.subject).toMatch(/OUT-2027-0001/);
    expect(email.text.split("10 January 2027")).toHaveLength(2);
    expect(email.text).toContain("Blue Sapphire");
  });
});
