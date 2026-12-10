-- CreateEnum
CREATE TYPE "SocialReviewPlatform" AS ENUM ('FACEBOOK', 'INSTAGRAM', 'OTHER');

-- CreateTable
CREATE TABLE "SocialReview" (
    "id" TEXT NOT NULL,
    "market" TEXT NOT NULL DEFAULT 'intl',
    "platform" "SocialReviewPlatform" NOT NULL DEFAULT 'FACEBOOK',
    "authorName" TEXT NOT NULL,
    "authorHandle" TEXT,
    "body" TEXT NOT NULL,
    "rating" INTEGER,
    "postUrl" TEXT,
    "screenshotUrl" TEXT,
    "postedAt" TIMESTAMP(3),
    "gemstoneId" TEXT,
    "jewelryId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SocialReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SocialReview_market_active_sortOrder_idx" ON "SocialReview"("market", "active", "sortOrder");

-- CreateIndex
CREATE INDEX "SocialReview_gemstoneId_idx" ON "SocialReview"("gemstoneId");

-- CreateIndex
CREATE INDEX "SocialReview_jewelryId_idx" ON "SocialReview"("jewelryId");

-- AddForeignKey
ALTER TABLE "SocialReview" ADD CONSTRAINT "SocialReview_gemstoneId_fkey" FOREIGN KEY ("gemstoneId") REFERENCES "Gemstone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialReview" ADD CONSTRAINT "SocialReview_jewelryId_fkey" FOREIGN KEY ("jewelryId") REFERENCES "JewelryPiece"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Row-level security, like every other table (the app reaches the database
-- only through Prisma, which bypasses it).
ALTER TABLE "SocialReview" ENABLE ROW LEVEL SECURITY;
