-- The business's own registration, licences and other papers. Additive.
-- CreateTable
CREATE TABLE "BusinessDocument" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT,
    "holder" TEXT,
    "number" TEXT,
    "issuedBy" TEXT,
    "issuedOn" TIMESTAMP(3),
    "expiresOn" TIMESTAMP(3),
    "note" TEXT,
    "fileKey" TEXT,
    "fileName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BusinessDocument_fileKey_key" ON "BusinessDocument"("fileKey");

-- EnableRLS
ALTER TABLE "BusinessDocument" ENABLE ROW LEVEL SECURITY;
