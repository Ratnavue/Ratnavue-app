-- Items-out lists planned for a later day (lib/promoter-memos.ts).
ALTER TABLE "PromoterMemo" ADD COLUMN "goesOutOn" DATE;
ALTER TABLE "PromoterMemo" ADD COLUMN "wentOutAt" TIMESTAMP(3);
ALTER TABLE "PromoterMemo" ADD COLUMN "cancelledAt" TIMESTAMP(3);
-- Every list so far went out when it was recorded.
UPDATE "PromoterMemo" SET "wentOutAt" = "createdAt";
