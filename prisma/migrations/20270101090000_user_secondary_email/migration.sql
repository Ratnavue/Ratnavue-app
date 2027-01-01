-- A confirmed second address for account emails, and the one awaiting its code.
ALTER TABLE "User" ADD COLUMN "secondaryEmail" TEXT;
ALTER TABLE "User" ADD COLUMN "pendingSecondaryEmail" TEXT;
