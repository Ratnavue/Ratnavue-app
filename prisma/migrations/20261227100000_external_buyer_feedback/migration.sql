-- The buyer's thumbs up or down on an offer, comments both ways, and an email to reach them.
CREATE TYPE "ExternalBuyerResponse" AS ENUM ('INTERESTED', 'NOT_FOR_ME');

ALTER TABLE "ExternalSubmission" ADD COLUMN "buyerResponse" "ExternalBuyerResponse";
ALTER TABLE "ExternalSubmission" ADD COLUMN "buyerRespondedAt" TIMESTAMP(3);

ALTER TABLE "ExternalRequestShare" ADD COLUMN "buyerEmail" TEXT;
ALTER TABLE "ExternalRequestShare" ADD COLUMN "buyerLocale" TEXT;

CREATE TABLE "ExternalComment" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "submissionId" TEXT,
    "shareId" TEXT,
    "fromBuyer" BOOLEAN NOT NULL,
    "authorName" TEXT,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExternalComment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ExternalComment_requestId_createdAt_idx" ON "ExternalComment"("requestId", "createdAt");
CREATE INDEX "ExternalComment_submissionId_idx" ON "ExternalComment"("submissionId");
ALTER TABLE "ExternalComment" ADD CONSTRAINT "ExternalComment_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ExternalRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExternalComment" ADD CONSTRAINT "ExternalComment_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "ExternalSubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExternalComment" ADD CONSTRAINT "ExternalComment_shareId_fkey" FOREIGN KEY ("shareId") REFERENCES "ExternalRequestShare"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Only the app's server reads this, never the public API.
ALTER TABLE "ExternalComment" ENABLE ROW LEVEL SECURITY;
