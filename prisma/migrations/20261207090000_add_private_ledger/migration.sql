-- Private ledger: manual customers, direct/commission sales, stock lots, expenses,
-- and per-listing cost breakdowns.
-- Additive only (new tables): safe to apply before the code that uses it ships.

-- CreateEnum
CREATE TYPE "TradeSaleKind" AS ENUM ('DIRECT', 'COMMISSION');

-- CreateTable
CREATE TABLE "ManualCustomer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "note" TEXT,
    "userId" TEXT,
    "linkedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ManualCustomer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockLot" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "note" TEXT,
    "amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'LKR',
    "quantity" INTEGER,
    "acquiredAt" TIMESTAMP(3) NOT NULL,
    "receivedFromSaleId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockLot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LotItem" (
    "id" TEXT NOT NULL,
    "lotId" TEXT NOT NULL,
    "gemstoneId" TEXT,
    "jewelryId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LotItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TradeSale" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "kind" "TradeSaleKind" NOT NULL DEFAULT 'DIRECT',
    "soldAt" TIMESTAMP(3) NOT NULL,
    "description" TEXT NOT NULL,
    "note" TEXT,
    "customerId" TEXT,
    "amount" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'LKR',
    "costAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "lotId" TEXT,
    "quantity" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TradeSale_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TradeExpense" (
    "id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'LKR',
    "spentAt" TIMESTAMP(3) NOT NULL,
    "note" TEXT,
    "saleId" TEXT,
    "lotId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TradeExpense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseType" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExpenseType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItemCostLine" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "gemstoneId" TEXT,
    "jewelryId" TEXT,

    CONSTRAINT "ItemCostLine_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ManualCustomer_userId_idx" ON "ManualCustomer"("userId");

-- CreateIndex
CREATE INDEX "ManualCustomer_email_idx" ON "ManualCustomer"("email");

-- CreateIndex
CREATE UNIQUE INDEX "StockLot_number_key" ON "StockLot"("number");

-- CreateIndex
CREATE INDEX "StockLot_receivedFromSaleId_idx" ON "StockLot"("receivedFromSaleId");

-- CreateIndex
CREATE UNIQUE INDEX "LotItem_gemstoneId_key" ON "LotItem"("gemstoneId");

-- CreateIndex
CREATE UNIQUE INDEX "LotItem_jewelryId_key" ON "LotItem"("jewelryId");

-- CreateIndex
CREATE INDEX "LotItem_lotId_idx" ON "LotItem"("lotId");

-- CreateIndex
CREATE UNIQUE INDEX "TradeSale_number_key" ON "TradeSale"("number");

-- CreateIndex
CREATE INDEX "TradeSale_customerId_idx" ON "TradeSale"("customerId");

-- CreateIndex
CREATE INDEX "TradeSale_lotId_idx" ON "TradeSale"("lotId");

-- CreateIndex
CREATE INDEX "TradeSale_soldAt_idx" ON "TradeSale"("soldAt");

-- CreateIndex
CREATE INDEX "TradeExpense_saleId_idx" ON "TradeExpense"("saleId");

-- CreateIndex
CREATE INDEX "TradeExpense_lotId_idx" ON "TradeExpense"("lotId");

-- CreateIndex
CREATE INDEX "TradeExpense_spentAt_idx" ON "TradeExpense"("spentAt");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseType_name_key" ON "ExpenseType"("name");

-- CreateIndex
CREATE INDEX "ItemCostLine_gemstoneId_idx" ON "ItemCostLine"("gemstoneId");

-- CreateIndex
CREATE INDEX "ItemCostLine_jewelryId_idx" ON "ItemCostLine"("jewelryId");

-- AddForeignKey
ALTER TABLE "ManualCustomer" ADD CONSTRAINT "ManualCustomer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockLot" ADD CONSTRAINT "StockLot_receivedFromSaleId_fkey" FOREIGN KEY ("receivedFromSaleId") REFERENCES "TradeSale"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LotItem" ADD CONSTRAINT "LotItem_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "StockLot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LotItem" ADD CONSTRAINT "LotItem_gemstoneId_fkey" FOREIGN KEY ("gemstoneId") REFERENCES "Gemstone"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LotItem" ADD CONSTRAINT "LotItem_jewelryId_fkey" FOREIGN KEY ("jewelryId") REFERENCES "JewelryPiece"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradeSale" ADD CONSTRAINT "TradeSale_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "ManualCustomer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradeSale" ADD CONSTRAINT "TradeSale_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "StockLot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradeExpense" ADD CONSTRAINT "TradeExpense_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "TradeSale"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradeExpense" ADD CONSTRAINT "TradeExpense_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "StockLot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemCostLine" ADD CONSTRAINT "ItemCostLine_gemstoneId_fkey" FOREIGN KEY ("gemstoneId") REFERENCES "Gemstone"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemCostLine" ADD CONSTRAINT "ItemCostLine_jewelryId_fkey" FOREIGN KEY ("jewelryId") REFERENCES "JewelryPiece"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Starting list of expense names (editable at /admin/expense-types).
INSERT INTO "ExpenseType" ("id", "name", "sortOrder") VALUES
  ('exptype-stone', 'Stone purchase', 0),
  ('exptype-travel', 'Travel', 1),
  ('exptype-commission', 'Commission paid', 2),
  ('exptype-marketing', 'Marketing', 3),
  ('exptype-cutting', 'Cutting & polishing', 4),
  ('exptype-cert', 'Certification', 5);

-- Closes these tables to Supabase's public data API; the app itself connects
-- as their owner, which bypasses this (see 20260904143304_enable_row_level_security).
ALTER TABLE "ManualCustomer" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StockLot" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LotItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TradeSale" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TradeExpense" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ExpenseType" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ItemCostLine" ENABLE ROW LEVEL SECURITY;
