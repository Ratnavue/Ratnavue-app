-- Several units per jewelry variant: on sale / held / sold counts, and which
-- unit each order line holds.
ALTER TABLE "JewelryVariant"
  ADD COLUMN "quantity" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "reservedCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "soldCount" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "OrderItem" ADD COLUMN "variantHold" TEXT;

-- Every existing variant is a single unit in its current state.
UPDATE "JewelryVariant" SET
  "quantity" = CASE WHEN "stockStatus" = 'AVAILABLE' THEN 1 ELSE 0 END,
  "reservedCount" = CASE WHEN "stockStatus" = 'RESERVED' THEN 1 ELSE 0 END,
  "soldCount" = CASE WHEN "stockStatus" = 'SOLD' THEN 1 ELSE 0 END;

-- A held or sold variant's unit belongs to its latest live order line.
UPDATE "OrderItem" oi SET "variantHold" = latest.hold
FROM (
  SELECT DISTINCT ON (i."jewelryVariantId") i.id, v."stockStatus"::text AS hold
  FROM "OrderItem" i
  JOIN "JewelryVariant" v ON v.id = i."jewelryVariantId"
  JOIN "Order" o ON o.id = i."orderId"
  WHERE v."stockStatus" IN ('RESERVED', 'SOLD') AND o.status <> 'CANCELLED'
  ORDER BY i."jewelryVariantId", o."createdAt" DESC
) latest
WHERE oi.id = latest.id;
