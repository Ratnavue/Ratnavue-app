-- What a supplier deals in, as tags.
ALTER TABLE "Supplier" ADD COLUMN "specialties" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
