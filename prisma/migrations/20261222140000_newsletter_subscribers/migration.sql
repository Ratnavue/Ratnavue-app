-- Guests signed up for the new-arrivals email from the footer.
CREATE TABLE "NewsletterSubscriber" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "market" TEXT NOT NULL DEFAULT 'intl',
    "gems" BOOLEAN NOT NULL DEFAULT true,
    "jewelry" BOOLEAN NOT NULL DEFAULT true,
    "frequency" TEXT NOT NULL DEFAULT 'weekly',
    "confirmedAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NewsletterSubscriber_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "NewsletterSubscriber_email_key" ON "NewsletterSubscriber"("email");

-- Not reachable through the Supabase data API (see 20260904143304_enable_row_level_security).
ALTER TABLE "NewsletterSubscriber" ENABLE ROW LEVEL SECURITY;
