-- Cost types get a cluster (shown as dropdown groups), the default types
-- are added, and the labels already in use are merged into them.
ALTER TABLE "ExpenseType" ADD COLUMN "groupName" TEXT NOT NULL DEFAULT 'Running the business';

-- The default types, in order. An existing type of the same name (any case)
-- keeps its row and gets its cluster.
UPDATE "ExpenseType" e SET "groupName" = d.g, "sortOrder" = d.o
FROM (VALUES
  ('ct_seed_00', 'Stone purchase', 'Stones & gem work', 0),
  ('ct_seed_01', 'Cutting & polishing', 'Stones & gem work', 1),
  ('ct_seed_02', 'Heat treatment', 'Stones & gem work', 2),
  ('ct_seed_03', 'Certification', 'Stones & gem work', 3),
  ('ct_seed_04', 'Making / labour', 'Making & materials', 4),
  ('ct_seed_05', 'CAD design', 'Making & materials', 5),
  ('ct_seed_06', 'Casting & polishing', 'Making & materials', 6),
  ('ct_seed_07', 'Stone setting', 'Making & materials', 7),
  ('ct_seed_08', 'Plating', 'Making & materials', 8),
  ('ct_seed_09', 'Metal (gold / silver)', 'Making & materials', 9),
  ('ct_seed_10', 'Chain & findings', 'Making & materials', 10),
  ('ct_seed_11', 'Engraving', 'Making & materials', 11),
  ('ct_seed_12', 'Repair', 'Making & materials', 12),
  ('ct_seed_13', 'Samples & prototypes', 'Making & materials', 13),
  ('ct_seed_14', 'Packaging', 'Packaging & delivery', 14),
  ('ct_seed_15', 'Shipping & courier', 'Packaging & delivery', 15),
  ('ct_seed_16', 'Marketing', 'Selling & marketing', 16),
  ('ct_seed_17', 'Photography', 'Selling & marketing', 17),
  ('ct_seed_18', 'Commission paid', 'Selling & marketing', 18),
  ('ct_seed_19', 'Platform & payment fees', 'Selling & marketing', 19),
  ('ct_seed_20', 'Travel', 'Running the business', 20),
  ('ct_seed_21', 'Rent', 'Running the business', 21),
  ('ct_seed_22', 'Utilities', 'Running the business', 22),
  ('ct_seed_23', 'Salaries & wages', 'Running the business', 23),
  ('ct_seed_24', 'Software & subscriptions', 'Running the business', 24),
  ('ct_seed_25', 'Bank charges', 'Running the business', 25),
  ('ct_seed_26', 'Other', 'Running the business', 26)
) AS d(id, n, g, o)
WHERE lower(e."name") = lower(d.n);

INSERT INTO "ExpenseType" ("id", "name", "groupName", "sortOrder", "createdAt")
SELECT d.id, d.n, d.g, d.o, NOW()
FROM (VALUES
  ('ct_seed_00', 'Stone purchase', 'Stones & gem work', 0),
  ('ct_seed_01', 'Cutting & polishing', 'Stones & gem work', 1),
  ('ct_seed_02', 'Heat treatment', 'Stones & gem work', 2),
  ('ct_seed_03', 'Certification', 'Stones & gem work', 3),
  ('ct_seed_04', 'Making / labour', 'Making & materials', 4),
  ('ct_seed_05', 'CAD design', 'Making & materials', 5),
  ('ct_seed_06', 'Casting & polishing', 'Making & materials', 6),
  ('ct_seed_07', 'Stone setting', 'Making & materials', 7),
  ('ct_seed_08', 'Plating', 'Making & materials', 8),
  ('ct_seed_09', 'Metal (gold / silver)', 'Making & materials', 9),
  ('ct_seed_10', 'Chain & findings', 'Making & materials', 10),
  ('ct_seed_11', 'Engraving', 'Making & materials', 11),
  ('ct_seed_12', 'Repair', 'Making & materials', 12),
  ('ct_seed_13', 'Samples & prototypes', 'Making & materials', 13),
  ('ct_seed_14', 'Packaging', 'Packaging & delivery', 14),
  ('ct_seed_15', 'Shipping & courier', 'Packaging & delivery', 15),
  ('ct_seed_16', 'Marketing', 'Selling & marketing', 16),
  ('ct_seed_17', 'Photography', 'Selling & marketing', 17),
  ('ct_seed_18', 'Commission paid', 'Selling & marketing', 18),
  ('ct_seed_19', 'Platform & payment fees', 'Selling & marketing', 19),
  ('ct_seed_20', 'Travel', 'Running the business', 20),
  ('ct_seed_21', 'Rent', 'Running the business', 21),
  ('ct_seed_22', 'Utilities', 'Running the business', 22),
  ('ct_seed_23', 'Salaries & wages', 'Running the business', 23),
  ('ct_seed_24', 'Software & subscriptions', 'Running the business', 24),
  ('ct_seed_25', 'Bank charges', 'Running the business', 25),
  ('ct_seed_26', 'Other', 'Running the business', 26)
) AS d(id, n, g, o)
WHERE NOT EXISTS (SELECT 1 FROM "ExpenseType" e WHERE lower(e."name") = lower(d.n));

-- Listing cost lines: old free-text labels onto the types.
UPDATE "ItemCostLine" SET "label" = 'Making / labour' WHERE lower("label") = lower('Making');
UPDATE "ItemCostLine" SET "label" = 'Casting & polishing' WHERE lower("label") = lower('Casting and Polishing');
UPDATE "ItemCostLine" SET "label" = 'Packaging' WHERE lower("label") = lower('Packing box');
UPDATE "ItemCostLine" SET "label" = 'Chain & findings' WHERE lower("label") = lower('Necklace');
-- Same name in another case: the type's own spelling.
UPDATE "ItemCostLine" l SET "label" = e."name" FROM "ExpenseType" e WHERE lower(l."label") = lower(e."name") AND l."label" <> e."name";

-- Expenses: the old wording is kept in the note.
UPDATE "TradeExpense" SET "note" = COALESCE(NULLIF("note", '') || ' · ', '') || "category", "category" = 'Samples & prototypes' WHERE lower("category") = lower('Silver set sample');
UPDATE "TradeExpense" x SET "category" = e."name" FROM "ExpenseType" e WHERE lower(x."category") = lower(e."name") AND x."category" <> e."name" AND x."taxPeriod" IS NULL;

-- Anything else still in use becomes a type of its own, so every recorded
-- label is in the dropdown. Tax payments have their own list (taxes page).
INSERT INTO "ExpenseType" ("id", "name", "groupName", "sortOrder", "createdAt")
SELECT 'ct_used_' || md5(u.n), u.n, 'Running the business', 1000, NOW()
FROM (
  SELECT DISTINCT "label" AS n FROM "ItemCostLine"
  UNION
  SELECT DISTINCT "category" FROM "TradeExpense" WHERE "taxPeriod" IS NULL
) u
WHERE u.n <> '' AND NOT EXISTS (SELECT 1 FROM "ExpenseType" e WHERE lower(e."name") = lower(u.n));
