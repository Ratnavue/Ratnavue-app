-- Email preferences and the abandoned-cart reminder (lib/marketing-emails.ts).
ALTER TABLE "User" ADD COLUMN "emailCartReminders" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "User" ADD COLUMN "newArrivalsGems" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "newArrivalsJewelry" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "newArrivalsFrequency" TEXT NOT NULL DEFAULT 'weekly';
ALTER TABLE "User" ADD COLUMN "newArrivalsMarket" TEXT NOT NULL DEFAULT 'intl';
ALTER TABLE "User" ADD COLUMN "newArrivalsSentAt" TIMESTAMP(3);

ALTER TABLE "RetailCart" ADD COLUMN "reminderSentAt" TIMESTAMP(3);
