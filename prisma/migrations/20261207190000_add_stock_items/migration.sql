-- What each lot contains, and where its stones went.
-- Additive: safe to apply before the code that uses it ships.

-- CreateEnum
CREATE TYPE "StockUnit" AS ENUM ('PCS', 'CT');

-- CreateTable
CREATE TABLE "StockItem" (
    "id" TEXT NOT NULL,
    "lotId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" "StockUnit" NOT NULL DEFAULT 'PCS',
    "quantity" DOUBLE PRECISION NOT NULL,
    "cost" DOUBLE PRECISION,
    "estimatedValue" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockUse" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL,
    "gemstoneId" TEXT,
    "jewelryId" TEXT,
    "saleId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockUse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StockItem_lotId_idx" ON "StockItem"("lotId");

-- CreateIndex
CREATE INDEX "StockUse_itemId_idx" ON "StockUse"("itemId");

-- CreateIndex
CREATE INDEX "StockUse_gemstoneId_idx" ON "StockUse"("gemstoneId");

-- CreateIndex
CREATE INDEX "StockUse_jewelryId_idx" ON "StockUse"("jewelryId");

-- CreateIndex
CREATE INDEX "StockUse_saleId_idx" ON "StockUse"("saleId");

-- AddForeignKey
ALTER TABLE "StockItem" ADD CONSTRAINT "StockItem_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "StockLot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockUse" ADD CONSTRAINT "StockUse_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "StockItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockUse" ADD CONSTRAINT "StockUse_gemstoneId_fkey" FOREIGN KEY ("gemstoneId") REFERENCES "Gemstone"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockUse" ADD CONSTRAINT "StockUse_jewelryId_fkey" FOREIGN KEY ("jewelryId") REFERENCES "JewelryPiece"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockUse" ADD CONSTRAINT "StockUse_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "TradeSale"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "StockItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StockUse" ENABLE ROW LEVEL SECURITY;

-- A lot that already had a number of pieces becomes a lot with one item.
INSERT INTO "StockItem" ("id", "lotId", "name", "unit", "quantity")
SELECT 'item-' || "id", "id", "name", 'PCS', "quantity" FROM "StockLot" WHERE "quantity" IS NOT NULL;
