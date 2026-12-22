-- The language of the sales inbox alerts (lib/staff-alerts.ts).
ALTER TABLE "CommerceSettings" ADD COLUMN "salesAlertLocale" TEXT NOT NULL DEFAULT 'en';
