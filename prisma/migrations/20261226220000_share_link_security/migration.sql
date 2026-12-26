-- Share links: pause, lock after wrong codes, and a log of codes typed.
ALTER TABLE "ExternalRequestShare" ADD COLUMN "pausedAt" TIMESTAMP(3);
ALTER TABLE "ExternalRequestShare" ADD COLUMN "failedTries" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ExternalRequestShare" ADD COLUMN "lockedAt" TIMESTAMP(3);

CREATE TABLE "ExternalShareVisit" (
    "id" TEXT NOT NULL,
    "shareId" TEXT NOT NULL,
    "ok" BOOLEAN NOT NULL,
    "ip" TEXT,
    "country" TEXT,
    "city" TEXT,
    "device" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExternalShareVisit_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ExternalShareVisit_shareId_at_idx" ON "ExternalShareVisit"("shareId", "at");
ALTER TABLE "ExternalShareVisit" ADD CONSTRAINT "ExternalShareVisit_shareId_fkey" FOREIGN KEY ("shareId") REFERENCES "ExternalRequestShare"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Only the app's server reads this, never the public API.
ALTER TABLE "ExternalShareVisit" ENABLE ROW LEVEL SECURITY;
