-- That day's exchange rate on lots bought in a foreign currency. Additive.
-- AlterTable
ALTER TABLE "StockLot" ADD COLUMN "foreignAmount" DOUBLE PRECISION,
ADD COLUMN "foreignCurrency" TEXT,
ADD COLUMN "exchangeRate" DOUBLE PRECISION;
