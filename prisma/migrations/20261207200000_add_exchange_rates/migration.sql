-- That day's exchange rate on sales paid in a foreign currency. Additive.
-- AlterTable
ALTER TABLE "TradeSale" ADD COLUMN "foreignAmount" DOUBLE PRECISION,
ADD COLUMN "foreignCurrency" TEXT,
ADD COLUMN "exchangeRate" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN "exchangeRate" DOUBLE PRECISION;
