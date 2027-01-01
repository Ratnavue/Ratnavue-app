-- Items out with a promoter can be one option of a jewelry piece.
ALTER TABLE "PromoterMemoItem" ADD COLUMN "jewelryVariantId" TEXT;
CREATE INDEX "PromoterMemoItem_jewelryVariantId_idx" ON "PromoterMemoItem"("jewelryVariantId");
ALTER TABLE "PromoterMemoItem" ADD CONSTRAINT "PromoterMemoItem_jewelryVariantId_fkey" FOREIGN KEY ("jewelryVariantId") REFERENCES "JewelryVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;
