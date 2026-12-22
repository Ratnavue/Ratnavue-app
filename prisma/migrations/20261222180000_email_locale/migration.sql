-- The language each customer's emails are written in (lib/email-i18n.ts).
ALTER TABLE "User" ADD COLUMN "locale" TEXT;
ALTER TABLE "NewsletterSubscriber" ADD COLUMN "locale" TEXT;
