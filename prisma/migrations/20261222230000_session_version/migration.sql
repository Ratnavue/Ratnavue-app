-- Raised when the password is reset or changed, to sign out older sessions (lib/session-token.ts).
ALTER TABLE "User" ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0;
