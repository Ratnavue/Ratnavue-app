-- A gem listing can be a lot of stones sold together. Additive, and every
-- existing gem stays a single stone: safe to apply before the code ships.
ALTER TABLE "Gemstone" ADD COLUMN "isLot" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Gemstone" ADD COLUMN "stoneCount" INTEGER;
ALTER TABLE "Gemstone" ADD COLUMN "pricePerCarat" DOUBLE PRECISION;
