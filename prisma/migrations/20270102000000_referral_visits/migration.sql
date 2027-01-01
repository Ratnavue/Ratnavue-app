-- How many people opened each promoter's referral link, per day. Counts only.
CREATE TABLE "SalesReferralVisitDay" (
    "promoterId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "visits" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "SalesReferralVisitDay_pkey" PRIMARY KEY ("promoterId","day")
);
ALTER TABLE "SalesReferralVisitDay" ADD CONSTRAINT "SalesReferralVisitDay_promoterId_fkey" FOREIGN KEY ("promoterId") REFERENCES "SalesReferralPromoter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Only the app's server reads it, never the public API.
ALTER TABLE "SalesReferralVisitDay" ENABLE ROW LEVEL SECURITY;
