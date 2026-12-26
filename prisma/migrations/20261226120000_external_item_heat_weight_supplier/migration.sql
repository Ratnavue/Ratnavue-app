-- CreateEnum
CREATE TYPE "ExternalHeat" AS ENUM ('HEATED', 'UNHEATED');

-- AlterTable
ALTER TABLE "ExternalRequestItem" ADD COLUMN     "heat" "ExternalHeat",
ADD COLUMN     "pieceWeight" DECIMAL(10,2);

-- AlterTable
ALTER TABLE "ExternalSubmission" ADD COLUMN     "supplierId" TEXT;

-- CreateIndex
CREATE INDEX "ExternalSubmission_supplierId_idx" ON "ExternalSubmission"("supplierId");

-- AddForeignKey
ALTER TABLE "ExternalSubmission" ADD CONSTRAINT "ExternalSubmission_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

