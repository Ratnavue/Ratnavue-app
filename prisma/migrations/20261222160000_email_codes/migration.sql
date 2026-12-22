-- Email verification at sign-up and optional two-step sign-in by email
-- (lib/email-codes.ts).
ALTER TABLE "User" ADD COLUMN "twoFactorEmail" BOOLEAN NOT NULL DEFAULT false;

-- Every account that exists today keeps signing in as before: verification
-- is asked of new sign-ups only.
UPDATE "User" SET "emailVerified" = "createdAt" WHERE "emailVerified" IS NULL;

CREATE TABLE "EmailCode" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailCode_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "EmailCode_userId_purpose_idx" ON "EmailCode"("userId", "purpose");

ALTER TABLE "EmailCode" ADD CONSTRAINT "EmailCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Not reachable through the Supabase data API (see 20260904143304_enable_row_level_security).
ALTER TABLE "EmailCode" ENABLE ROW LEVEL SECURITY;
