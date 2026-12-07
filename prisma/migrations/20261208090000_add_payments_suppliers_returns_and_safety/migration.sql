-- Payments and balances, suppliers, returns, stones out, notes, price history,
-- recycle bin, activity log and the business profile. Additive.
-- AlterTable
ALTER TABLE "StockLot" ADD COLUMN     "dueOn" TIMESTAMP(3),
ADD COLUMN     "expectedOn" TIMESTAMP(3),
ADD COLUMN     "payInParts" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "shipmentStage" TEXT,
ADD COLUMN     "supplierId" TEXT,
ADD COLUMN     "trackingNo" TEXT;

-- AlterTable
ALTER TABLE "TradeSale" ADD COLUMN     "dueOn" TIMESTAMP(3),
ADD COLUMN     "payInParts" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "returnedAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "returnedCost" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "TradeExpense" ADD COLUMN     "fileKey" TEXT,
ADD COLUMN     "fileName" TEXT,
ADD COLUMN     "taxPeriod" TEXT;

-- CreateTable
CREATE TABLE "Supplier" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TradePayment" (
    "id" TEXT NOT NULL,
    "saleId" TEXT,
    "lotId" TEXT,
    "returnId" TEXT,
    "amount" DOUBLE PRECISION NOT NULL,
    "paidOn" TIMESTAMP(3) NOT NULL,
    "method" TEXT NOT NULL,
    "reference" TEXT,
    "note" TEXT,
    "fileKey" TEXT,
    "fileName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TradePayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TradeReturn" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "saleId" TEXT NOT NULL,
    "returnedOn" TIMESTAMP(3) NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "cost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "reason" TEXT,
    "stones" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TradeReturn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoneOut" (
    "id" TEXT NOT NULL,
    "itemId" TEXT,
    "gemstoneId" TEXT,
    "jewelryId" TEXT,
    "quantity" DOUBLE PRECISION,
    "purpose" TEXT NOT NULL,
    "holder" TEXT NOT NULL,
    "phone" TEXT,
    "sentOn" TIMESTAMP(3) NOT NULL,
    "dueOn" TIMESTAMP(3),
    "backOn" TIMESTAMP(3),
    "note" TEXT,
    "backNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoneOut_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItemNote" (
    "id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "byName" TEXT NOT NULL,
    "gemstoneId" TEXT,
    "jewelryId" TEXT,
    "lotId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ItemNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceChange" (
    "id" TEXT NOT NULL,
    "gemstoneId" TEXT,
    "jewelryId" TEXT,
    "label" TEXT NOT NULL,
    "oldAmount" DOUBLE PRECISION,
    "newAmount" DOUBLE PRECISION,
    "currency" TEXT NOT NULL,
    "byName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeletedRecord" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "fileKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "byName" TEXT NOT NULL,
    "deletedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeletedRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivityLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "byName" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "href" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivityLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessProfile" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "name" TEXT,
    "tagline" TEXT,
    "address" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "website" TEXT,
    "registrationNo" TEXT,
    "taxNo" TEXT,
    "footer" TEXT,
    "logoKey" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessProfile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TradePayment_saleId_idx" ON "TradePayment"("saleId");

-- CreateIndex
CREATE INDEX "TradePayment_lotId_idx" ON "TradePayment"("lotId");

-- CreateIndex
CREATE INDEX "TradePayment_returnId_idx" ON "TradePayment"("returnId");

-- CreateIndex
CREATE UNIQUE INDEX "TradeReturn_number_key" ON "TradeReturn"("number");

-- CreateIndex
CREATE INDEX "TradeReturn_saleId_idx" ON "TradeReturn"("saleId");

-- CreateIndex
CREATE INDEX "StoneOut_itemId_idx" ON "StoneOut"("itemId");

-- CreateIndex
CREATE INDEX "StoneOut_gemstoneId_idx" ON "StoneOut"("gemstoneId");

-- CreateIndex
CREATE INDEX "StoneOut_jewelryId_idx" ON "StoneOut"("jewelryId");

-- CreateIndex
CREATE INDEX "StoneOut_backOn_idx" ON "StoneOut"("backOn");

-- CreateIndex
CREATE INDEX "ItemNote_gemstoneId_idx" ON "ItemNote"("gemstoneId");

-- CreateIndex
CREATE INDEX "ItemNote_jewelryId_idx" ON "ItemNote"("jewelryId");

-- CreateIndex
CREATE INDEX "ItemNote_lotId_idx" ON "ItemNote"("lotId");

-- CreateIndex
CREATE INDEX "PriceChange_gemstoneId_idx" ON "PriceChange"("gemstoneId");

-- CreateIndex
CREATE INDEX "PriceChange_jewelryId_idx" ON "PriceChange"("jewelryId");

-- CreateIndex
CREATE INDEX "DeletedRecord_deletedAt_idx" ON "DeletedRecord"("deletedAt");

-- CreateIndex
CREATE INDEX "ActivityLog_createdAt_idx" ON "ActivityLog"("createdAt");

-- CreateIndex
CREATE INDEX "StockLot_supplierId_idx" ON "StockLot"("supplierId");

-- AddForeignKey
ALTER TABLE "StockLot" ADD CONSTRAINT "StockLot_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradePayment" ADD CONSTRAINT "TradePayment_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "TradeSale"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradePayment" ADD CONSTRAINT "TradePayment_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "StockLot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradePayment" ADD CONSTRAINT "TradePayment_returnId_fkey" FOREIGN KEY ("returnId") REFERENCES "TradeReturn"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradeReturn" ADD CONSTRAINT "TradeReturn_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "TradeSale"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoneOut" ADD CONSTRAINT "StoneOut_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "StockItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoneOut" ADD CONSTRAINT "StoneOut_gemstoneId_fkey" FOREIGN KEY ("gemstoneId") REFERENCES "Gemstone"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoneOut" ADD CONSTRAINT "StoneOut_jewelryId_fkey" FOREIGN KEY ("jewelryId") REFERENCES "JewelryPiece"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemNote" ADD CONSTRAINT "ItemNote_gemstoneId_fkey" FOREIGN KEY ("gemstoneId") REFERENCES "Gemstone"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemNote" ADD CONSTRAINT "ItemNote_jewelryId_fkey" FOREIGN KEY ("jewelryId") REFERENCES "JewelryPiece"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemNote" ADD CONSTRAINT "ItemNote_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "StockLot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceChange" ADD CONSTRAINT "PriceChange_gemstoneId_fkey" FOREIGN KEY ("gemstoneId") REFERENCES "Gemstone"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceChange" ADD CONSTRAINT "PriceChange_jewelryId_fkey" FOREIGN KEY ("jewelryId") REFERENCES "JewelryPiece"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- EnableRLS
ALTER TABLE "Supplier" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TradePayment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TradeReturn" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StoneOut" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ItemNote" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PriceChange" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DeletedRecord" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ActivityLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BusinessProfile" ENABLE ROW LEVEL SECURITY;
