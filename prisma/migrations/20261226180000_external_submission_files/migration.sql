-- The seller's asking price on a submission, and PDFs / certificates among its files.
ALTER TABLE "ExternalSubmission" ADD COLUMN "askingPrice" DECIMAL(14,2);
ALTER TABLE "ExternalMedia" ADD COLUMN "fileName" TEXT;
ALTER TABLE "ExternalMedia" ADD COLUMN "certificate" BOOLEAN NOT NULL DEFAULT false;
