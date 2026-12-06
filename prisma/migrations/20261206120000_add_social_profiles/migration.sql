-- Social media profiles per storefront, and links from gems/jewelry to their
-- posts, reels and marketplace listings.
--
-- Additive only: safe to apply before the code that uses it ships.

CREATE TYPE "SocialLinkKind" AS ENUM ('POST', 'REEL', 'VIDEO', 'LISTING', 'OTHER');

CREATE TABLE "SocialProfile" (
    "id" TEXT NOT NULL,
    "market" TEXT NOT NULL DEFAULT 'intl',
    "name" TEXT,
    "url" TEXT NOT NULL,
    "logoUrl" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SocialProfile_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SocialProfile_market_sortOrder_idx" ON "SocialProfile"("market", "sortOrder");

CREATE TABLE "SocialPostLink" (
    "id" TEXT NOT NULL,
    "kind" "SocialLinkKind" NOT NULL DEFAULT 'POST',
    "label" TEXT,
    "url" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "profileId" TEXT,
    "gemstoneId" TEXT,
    "jewelryId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SocialPostLink_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SocialPostLink_gemstoneId_idx" ON "SocialPostLink"("gemstoneId");
CREATE INDEX "SocialPostLink_jewelryId_idx" ON "SocialPostLink"("jewelryId");
CREATE INDEX "SocialPostLink_profileId_idx" ON "SocialPostLink"("profileId");

ALTER TABLE "SocialPostLink" ADD CONSTRAINT "SocialPostLink_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "SocialProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SocialPostLink" ADD CONSTRAINT "SocialPostLink_gemstoneId_fkey" FOREIGN KEY ("gemstoneId") REFERENCES "Gemstone"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SocialPostLink" ADD CONSTRAINT "SocialPostLink_jewelryId_fkey" FOREIGN KEY ("jewelryId") REFERENCES "JewelryPiece"("id") ON DELETE CASCADE ON UPDATE CASCADE;
