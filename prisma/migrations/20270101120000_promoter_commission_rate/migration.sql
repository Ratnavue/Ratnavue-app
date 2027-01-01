-- Each promoter's share of profit (percent), and the rate each commission was earned at.
-- Everything so far was earned at 50%, so both default to 50.
ALTER TABLE "SalesReferralPromoter" ADD COLUMN "commissionRate" DOUBLE PRECISION NOT NULL DEFAULT 50;
ALTER TABLE "SalesReferralCommission" ADD COLUMN "rate" DOUBLE PRECISION NOT NULL DEFAULT 50;
