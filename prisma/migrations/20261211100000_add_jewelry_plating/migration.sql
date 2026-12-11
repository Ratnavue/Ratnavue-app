-- CreateEnum
CREATE TYPE "Plating" AS ENUM ('RHODIUM', 'BLACK_RHODIUM', 'YELLOW_GOLD', 'ROSE_GOLD');

-- AlterTable
ALTER TABLE "JewelryPiece" ADD COLUMN "plating" "Plating";

-- The rings already listed are rhodium plated (asked for when plating was added).
UPDATE "JewelryPiece" SET "plating" = 'RHODIUM' WHERE "pieceType" = 'RING';
