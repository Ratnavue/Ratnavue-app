-- The language a walk-in buyer's order emails are written in (null = English).
ALTER TABLE "Order" ADD COLUMN "buyerLocale" TEXT;
