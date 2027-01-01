-- When the promoter was last reminded about items past their due date.
ALTER TABLE "PromoterMemo" ADD COLUMN "lastReminderAt" TIMESTAMP(3);
