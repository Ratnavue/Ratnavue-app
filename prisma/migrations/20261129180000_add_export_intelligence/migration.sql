-- Export intelligence, phase 1 (see the export plan): destinations, duty/VAT
-- rates, exchange rates, Sri Lanka's export statistics, fares, reference
-- buying prices, saved profit checks, and a log of scheduled fetches.
-- Additive only: new tables, nothing existing changes.

CREATE TABLE "IngestRun" (
    "id" TEXT NOT NULL,
    "job" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "status" TEXT,
    "rowsWritten" INTEGER NOT NULL DEFAULT 0,
    "message" TEXT,
    "cursor" TEXT,

    CONSTRAINT "IngestRun_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ExportDestination" (
    "iso2" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "iso3" TEXT NOT NULL,
    "isoNumeric" TEXT NOT NULL,
    "hubIata" TEXT,
    "currency" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "dutyBase" TEXT NOT NULL DEFAULT 'CIF',
    "notes" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExportDestination_pkey" PRIMARY KEY ("iso2")
);

CREATE TABLE "TariffRate" (
    "id" TEXT NOT NULL,
    "destIso2" TEXT NOT NULL,
    "hsCode" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "ratePct" DOUBLE PRECISION NOT NULL,
    "note" TEXT,
    "source" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "year" INTEGER,
    "verifiedAt" TIMESTAMP(3),
    "enteredById" TEXT,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TariffRate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FxRate" (
    "id" TEXT NOT NULL,
    "base" TEXT NOT NULL,
    "quote" TEXT NOT NULL,
    "rate" DOUBLE PRECISION NOT NULL,
    "asOf" TIMESTAMP(3) NOT NULL,
    "source" TEXT NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FxRate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ExportStat" (
    "id" TEXT NOT NULL,
    "partnerIso3" TEXT NOT NULL,
    "partnerName" TEXT NOT NULL,
    "hsCode" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "freq" TEXT NOT NULL,
    "valueUsd" DOUBLE PRECISION NOT NULL,
    "netWeightKg" DOUBLE PRECISION,
    "isMirror" BOOLEAN NOT NULL DEFAULT false,
    "source" TEXT NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExportStat_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FareQuote" (
    "id" TEXT NOT NULL,
    "origin" TEXT NOT NULL DEFAULT 'CMB',
    "destination" TEXT NOT NULL,
    "departDate" TIMESTAMP(3) NOT NULL,
    "returnDate" TIMESTAMP(3),
    "priceUsd" DOUBLE PRECISION NOT NULL,
    "airline" TEXT,
    "stops" INTEGER,
    "source" TEXT NOT NULL,
    "link" TEXT,
    "enteredById" TEXT,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FareQuote_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MarketPrice" (
    "id" TEXT NOT NULL,
    "destIso2" TEXT,
    "stone" TEXT NOT NULL,
    "quality" TEXT,
    "caratFrom" DOUBLE PRECISION,
    "caratTo" DOUBLE PRECISION,
    "priceUsdPerCtLow" DOUBLE PRECISION NOT NULL,
    "priceUsdPerCtHigh" DOUBLE PRECISION NOT NULL,
    "basis" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "observedAt" TIMESTAMP(3) NOT NULL,
    "enteredById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketPrice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ExportCostSheet" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "destIso2" TEXT NOT NULL,
    "itemNumber" TEXT,
    "inputs" JSONB NOT NULL,
    "result" JSONB NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExportCostSheet_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "IngestRun_job_startedAt_idx" ON "IngestRun"("job", "startedAt");

CREATE UNIQUE INDEX "ExportDestination_iso3_key" ON "ExportDestination"("iso3");

CREATE INDEX "TariffRate_destIso2_hsCode_kind_idx" ON "TariffRate"("destIso2", "hsCode", "kind");

CREATE INDEX "FxRate_base_quote_asOf_idx" ON "FxRate"("base", "quote", "asOf");

CREATE UNIQUE INDEX "FxRate_base_quote_asOf_source_key" ON "FxRate"("base", "quote", "asOf", "source");

CREATE INDEX "ExportStat_hsCode_period_idx" ON "ExportStat"("hsCode", "period");

CREATE UNIQUE INDEX "ExportStat_source_partnerIso3_hsCode_period_isMirror_key" ON "ExportStat"("source", "partnerIso3", "hsCode", "period", "isMirror");

CREATE INDEX "FareQuote_destination_fetchedAt_idx" ON "FareQuote"("destination", "fetchedAt");

CREATE INDEX "MarketPrice_stone_destIso2_idx" ON "MarketPrice"("stone", "destIso2");

CREATE INDEX "ExportCostSheet_destIso2_idx" ON "ExportCostSheet"("destIso2");

CREATE INDEX "ExportCostSheet_createdAt_idx" ON "ExportCostSheet"("createdAt");

-- Destination countries to start with (more can be added in the admin).
-- Duty base: CIF for most; FOB for the US, Canada and Australia.
INSERT INTO "ExportDestination" ("iso2", "name", "iso3", "isoNumeric", "hubIata", "currency", "dutyBase", "updatedAt") VALUES
  ('US', 'United States', 'USA', '840', 'JFK', 'USD', 'FOB', CURRENT_TIMESTAMP),
  ('HK', 'Hong Kong', 'HKG', '344', 'HKG', 'HKD', 'CIF', CURRENT_TIMESTAMP),
  ('TH', 'Thailand', 'THA', '764', 'BKK', 'THB', 'CIF', CURRENT_TIMESTAMP),
  ('AE', 'United Arab Emirates', 'ARE', '784', 'DXB', 'AED', 'CIF', CURRENT_TIMESTAMP),
  ('JP', 'Japan', 'JPN', '392', 'NRT', 'JPY', 'CIF', CURRENT_TIMESTAMP),
  ('CH', 'Switzerland', 'CHE', '756', 'GVA', 'CHF', 'CIF', CURRENT_TIMESTAMP),
  ('IN', 'India', 'IND', '356', 'BOM', 'INR', 'CIF', CURRENT_TIMESTAMP),
  ('SG', 'Singapore', 'SGP', '702', 'SIN', 'SGD', 'CIF', CURRENT_TIMESTAMP),
  ('GB', 'United Kingdom', 'GBR', '826', 'LHR', 'GBP', 'CIF', CURRENT_TIMESTAMP),
  ('DE', 'Germany', 'DEU', '276', 'FRA', 'EUR', 'CIF', CURRENT_TIMESTAMP),
  ('FR', 'France', 'FRA', '250', 'CDG', 'EUR', 'CIF', CURRENT_TIMESTAMP),
  ('IT', 'Italy', 'ITA', '380', 'MXP', 'EUR', 'CIF', CURRENT_TIMESTAMP),
  ('AU', 'Australia', 'AUS', '036', 'SYD', 'AUD', 'FOB', CURRENT_TIMESTAMP),
  ('CN', 'China', 'CHN', '156', 'PVG', 'CNY', 'CIF', CURRENT_TIMESTAMP),
  ('CA', 'Canada', 'CAN', '124', 'YYZ', 'CAD', 'FOB', CURRENT_TIMESTAMP),
  ('SA', 'Saudi Arabia', 'SAU', '682', 'RUH', 'SAR', 'CIF', CURRENT_TIMESTAMP);

-- Duty and VAT from the plan's desk research (Nov 2026), marked unverified
-- (source "research", verifiedAt NULL) until staff confirm each one.
-- hsCode ALL = applies to every heading unless a heading has its own row.
INSERT INTO "TariffRate" ("id", "destIso2", "hsCode", "kind", "ratePct", "note", "source", "sourceUrl") VALUES
  ('seed-US-7103-DUTY', 'US', '7103', 'DUTY', 0, 'Base rate on loose coloured stones.', 'research', NULL),
  ('seed-US-7103-EXTRA', 'US', '7103', 'EXTRA_DUTY', 10, 'Extra tariff on Sri Lankan goods from Jul 2026; rules changing fast.', 'research', 'https://www.dailymirror.lk/business-main/US-sets-Sri-Lanka-tariff-at-10-as-forced-labour-import-ban-pays-off/245-346588'),
  ('seed-US-7113-DUTY', 'US', '7113', 'DUTY', 6, 'About 6% base on set jewellery; varies by line.', 'research', NULL),
  ('seed-US-7113-EXTRA', 'US', '7113', 'EXTRA_DUTY', 10, 'Extra tariff on Sri Lankan goods from Jul 2026.', 'research', NULL),
  ('seed-US-ALL-VAT', 'US', 'ALL', 'VAT', 0, 'No federal VAT; state sales tax may apply.', 'research', NULL),
  ('seed-HK-7103-DUTY', 'HK', '7103', 'DUTY', 0, 'Free port.', 'research', NULL),
  ('seed-HK-7113-DUTY', 'HK', '7113', 'DUTY', 0, 'Free port.', 'research', NULL),
  ('seed-HK-ALL-VAT', 'HK', 'ALL', 'VAT', 0, 'No VAT or GST.', 'research', NULL),
  ('seed-TH-7103-DUTY', 'TH', '7103', 'DUTY', 0, NULL, 'research', NULL),
  ('seed-TH-ALL-VAT', 'TH', 'ALL', 'VAT', 7, 'Exempt for qualifying registered gem traders.', 'research', NULL),
  ('seed-AE-7103-DUTY', 'AE', '7103', 'DUTY', 5, '5% of CIF; 0% inside the DMCC free zone.', 'research', NULL),
  ('seed-AE-7113-DUTY', 'AE', '7113', 'DUTY', 5, '5% of CIF; 0% inside the DMCC free zone.', 'research', NULL),
  ('seed-AE-ALL-VAT', 'AE', 'ALL', 'VAT', 5, 'Reverse charge between registered businesses.', 'research', NULL),
  ('seed-JP-7103-DUTY', 'JP', '7103', 'DUTY', 0, NULL, 'research', 'https://www.customs.go.jp/english/tariff/2024_04_01/data/e_71.htm'),
  ('seed-JP-7113-DUTY', 'JP', '7113', 'DUTY', 0, 'Free at the WTO rate.', 'research', 'https://www.customs.go.jp/english/tariff/2024_04_01/data/e_71.htm'),
  ('seed-JP-ALL-VAT', 'JP', 'ALL', 'VAT', 10, 'Consumption tax.', 'research', NULL),
  ('seed-CH-7103-DUTY', 'CH', '7103', 'DUTY', 0, 'Industrial tariffs abolished 1 Jan 2024.', 'research', 'https://www.bazg.admin.ch/en/abolition-industrial-tariffs-january-2024'),
  ('seed-CH-7113-DUTY', 'CH', '7113', 'DUTY', 0, 'Industrial tariffs abolished 1 Jan 2024.', 'research', 'https://www.bazg.admin.ch/en/abolition-industrial-tariffs-january-2024'),
  ('seed-CH-ALL-VAT', 'CH', 'ALL', 'VAT', 8.1, NULL, 'research', NULL),
  ('seed-IN-7103-DUTY', 'IN', '7103', 'DUTY', 5, 'Cut from 7.5% in Feb 2022.', 'research', NULL),
  ('seed-IN-7103-VAT', 'IN', '7103', 'VAT', 0.25, 'GST on cut stones.', 'research', NULL),
  ('seed-IN-7113-VAT', 'IN', '7113', 'VAT', 3, 'GST on jewellery.', 'research', NULL),
  ('seed-SG-7103-DUTY', 'SG', '7103', 'DUTY', 0, NULL, 'research', NULL),
  ('seed-SG-ALL-VAT', 'SG', 'ALL', 'VAT', 9, 'GST.', 'research', NULL),
  ('seed-GB-7103-DUTY', 'GB', '7103', 'DUTY', 0, NULL, 'research', NULL),
  ('seed-GB-7113-DUTY', 'GB', '7113', 'DUTY', 2.5, 'MFN; may be 0% under the UK developing-country scheme.', 'research', NULL),
  ('seed-GB-ALL-VAT', 'GB', 'ALL', 'VAT', 20, NULL, 'research', NULL),
  ('seed-DE-7103-DUTY', 'DE', '7103', 'DUTY', 0, NULL, 'research', NULL),
  ('seed-DE-7113-DUTY', 'DE', '7113', 'DUTY', 2.5, 'MFN; may be 0% under GSP+ (ends 2027).', 'research', NULL),
  ('seed-DE-ALL-VAT', 'DE', 'ALL', 'VAT', 19, NULL, 'research', NULL),
  ('seed-FR-7103-DUTY', 'FR', '7103', 'DUTY', 0, NULL, 'research', NULL),
  ('seed-FR-7113-DUTY', 'FR', '7113', 'DUTY', 2.5, 'MFN; may be 0% under GSP+ (ends 2027).', 'research', NULL),
  ('seed-FR-ALL-VAT', 'FR', 'ALL', 'VAT', 20, NULL, 'research', NULL),
  ('seed-IT-7103-DUTY', 'IT', '7103', 'DUTY', 0, NULL, 'research', NULL),
  ('seed-IT-7113-DUTY', 'IT', '7113', 'DUTY', 2.5, 'MFN; may be 0% under GSP+ (ends 2027).', 'research', NULL),
  ('seed-IT-ALL-VAT', 'IT', 'ALL', 'VAT', 22, NULL, 'research', NULL),
  ('seed-AU-ALL-VAT', 'AU', 'ALL', 'VAT', 10, 'GST.', 'research', NULL),
  ('seed-SA-ALL-VAT', 'SA', 'ALL', 'VAT', 15, NULL, 'research', NULL);
