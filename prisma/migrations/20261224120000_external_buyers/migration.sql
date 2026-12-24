-- CreateEnum
CREATE TYPE "ExternalRequestStatus" AS ENUM ('OPEN', 'FULFILLED', 'CLOSED');

-- CreateEnum
CREATE TYPE "ExternalAmountUnit" AS ENUM ('PCS', 'CT');

-- CreateEnum
CREATE TYPE "ExternalSubmissionStatus" AS ENUM ('PENDING', 'ON_HOLD', 'ACCEPTED', 'REJECTED');

-- CreateTable
CREATE TABLE "ExternalBuyer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "company" TEXT,
    "country" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExternalBuyer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExternalRequest" (
    "id" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "title" TEXT,
    "openedOn" DATE NOT NULL,
    "status" "ExternalRequestStatus" NOT NULL DEFAULT 'OPEN',
    "budget" DECIMAL(14,2),
    "budgetCurrency" TEXT NOT NULL DEFAULT 'USD',
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExternalRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExternalRequestItem" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "variety" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "unit" "ExternalAmountUnit" NOT NULL,
    "shape" TEXT,
    "clarity" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ExternalRequestItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExternalSubmission" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "submittedOn" DATE NOT NULL,
    "status" "ExternalSubmissionStatus" NOT NULL DEFAULT 'PENDING',
    "description" TEXT,
    "price" DECIMAL(14,2),
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExternalSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExternalMedia" (
    "id" TEXT NOT NULL,
    "requestId" TEXT,
    "submissionId" TEXT,
    "url" TEXT NOT NULL,
    "type" "MediaType" NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExternalMedia_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExternalRequest_buyerId_idx" ON "ExternalRequest"("buyerId");

-- CreateIndex
CREATE INDEX "ExternalRequest_status_idx" ON "ExternalRequest"("status");

-- CreateIndex
CREATE INDEX "ExternalRequestItem_requestId_idx" ON "ExternalRequestItem"("requestId");

-- CreateIndex
CREATE INDEX "ExternalSubmission_requestId_idx" ON "ExternalSubmission"("requestId");

-- CreateIndex
CREATE INDEX "ExternalMedia_requestId_idx" ON "ExternalMedia"("requestId");

-- CreateIndex
CREATE INDEX "ExternalMedia_submissionId_idx" ON "ExternalMedia"("submissionId");

-- AddForeignKey
ALTER TABLE "ExternalRequest" ADD CONSTRAINT "ExternalRequest_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "ExternalBuyer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExternalRequestItem" ADD CONSTRAINT "ExternalRequestItem_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ExternalRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExternalSubmission" ADD CONSTRAINT "ExternalSubmission_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ExternalRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExternalMedia" ADD CONSTRAINT "ExternalMedia_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ExternalRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExternalMedia" ADD CONSTRAINT "ExternalMedia_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "ExternalSubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Back-office only: no Supabase client may read these.
ALTER TABLE "ExternalBuyer" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ExternalRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ExternalRequestItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ExternalSubmission" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ExternalMedia" ENABLE ROW LEVEL SECURITY;
