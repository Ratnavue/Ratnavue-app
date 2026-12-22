-- The bell's message as a translation key and its values (actions/notifications.ts).
ALTER TABLE "Notification" ADD COLUMN "messageKey" TEXT;
ALTER TABLE "Notification" ADD COLUMN "messageValues" JSONB;
