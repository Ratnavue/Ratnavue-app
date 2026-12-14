-- AlterTable
ALTER TABLE "TradeExpense" ADD COLUMN     "artisanId" TEXT,
ADD COLUMN     "isMaking" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Artisan" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Artisan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseJewelryLink" (
    "id" TEXT NOT NULL,
    "expenseId" TEXT NOT NULL,
    "jewelryId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExpenseJewelryLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExpenseJewelryLink_jewelryId_idx" ON "ExpenseJewelryLink"("jewelryId");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseJewelryLink_expenseId_jewelryId_key" ON "ExpenseJewelryLink"("expenseId", "jewelryId");

-- CreateIndex
CREATE INDEX "TradeExpense_artisanId_idx" ON "TradeExpense"("artisanId");

-- AddForeignKey
ALTER TABLE "TradeExpense" ADD CONSTRAINT "TradeExpense_artisanId_fkey" FOREIGN KEY ("artisanId") REFERENCES "Artisan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseJewelryLink" ADD CONSTRAINT "ExpenseJewelryLink_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "TradeExpense"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseJewelryLink" ADD CONSTRAINT "ExpenseJewelryLink_jewelryId_fkey" FOREIGN KEY ("jewelryId") REFERENCES "JewelryPiece"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Row-level security, like every other table (the app reaches the database
-- only through Prisma, which bypasses it).
ALTER TABLE "Artisan" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ExpenseJewelryLink" ENABLE ROW LEVEL SECURITY;
