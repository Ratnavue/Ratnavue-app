-- Items a sales promoter takes outside to show a buyer (listed or not), and what became of each.
CREATE TYPE "PromoterMemoItemStatus" AS ENUM ('OUT', 'RETURNED', 'SOLD');

CREATE TABLE "PromoterMemo" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "promoterId" TEXT NOT NULL,
    "market" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "customerEmail" TEXT,
    "customerPhone" TEXT,
    "customerLocale" TEXT,
    "note" TEXT,
    "dueBack" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PromoterMemo_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PromoterMemo_number_key" ON "PromoterMemo"("number");
CREATE INDEX "PromoterMemo_promoterId_idx" ON "PromoterMemo"("promoterId");
ALTER TABLE "PromoterMemo" ADD CONSTRAINT "PromoterMemo_promoterId_fkey" FOREIGN KEY ("promoterId") REFERENCES "SalesReferralPromoter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "PromoterMemoItem" (
    "id" TEXT NOT NULL,
    "memoId" TEXT NOT NULL,
    "gemstoneId" TEXT,
    "jewelryId" TEXT,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "value" DOUBLE PRECISION,
    "status" "PromoterMemoItemStatus" NOT NULL DEFAULT 'OUT',
    "resolvedAt" TIMESTAMP(3),
    "salePrice" DOUBLE PRECISION,
    "orderId" TEXT,
    CONSTRAINT "PromoterMemoItem_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PromoterMemoItem_memoId_idx" ON "PromoterMemoItem"("memoId");
CREATE INDEX "PromoterMemoItem_gemstoneId_idx" ON "PromoterMemoItem"("gemstoneId");
CREATE INDEX "PromoterMemoItem_jewelryId_idx" ON "PromoterMemoItem"("jewelryId");
ALTER TABLE "PromoterMemoItem" ADD CONSTRAINT "PromoterMemoItem_memoId_fkey" FOREIGN KEY ("memoId") REFERENCES "PromoterMemo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PromoterMemoItem" ADD CONSTRAINT "PromoterMemoItem_gemstoneId_fkey" FOREIGN KEY ("gemstoneId") REFERENCES "Gemstone"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PromoterMemoItem" ADD CONSTRAINT "PromoterMemoItem_jewelryId_fkey" FOREIGN KEY ("jewelryId") REFERENCES "JewelryPiece"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Only the app's server reads these, never the public API.
ALTER TABLE "PromoterMemo" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PromoterMemoItem" ENABLE ROW LEVEL SECURITY;
