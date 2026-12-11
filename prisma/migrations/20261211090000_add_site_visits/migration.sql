-- CreateTable
CREATE TABLE "SiteVisit" (
    "id" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "visitorId" TEXT NOT NULL,
    "market" TEXT NOT NULL DEFAULT 'intl',
    "path" TEXT NOT NULL,
    "gemstoneId" TEXT,
    "jewelryId" TEXT,
    "views" INTEGER NOT NULL DEFAULT 1,
    "firstAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SiteVisit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SiteVisit_day_visitorId_path_market_key" ON "SiteVisit"("day", "visitorId", "path", "market");

-- CreateIndex
CREATE INDEX "SiteVisit_day_market_idx" ON "SiteVisit"("day", "market");

-- CreateIndex
CREATE INDEX "SiteVisit_gemstoneId_day_idx" ON "SiteVisit"("gemstoneId", "day");

-- CreateIndex
CREATE INDEX "SiteVisit_jewelryId_day_idx" ON "SiteVisit"("jewelryId", "day");

-- Not readable through Supabase's public API; the app reaches it as the table owner.
ALTER TABLE "SiteVisit" ENABLE ROW LEVEL SECURITY;
