-- CreateTable
CREATE TABLE "ExternalRequestShare" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "maxOpens" INTEGER,
    "opens" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3),
    "showSubmissions" BOOLEAN NOT NULL DEFAULT true,
    "showPrices" BOOLEAN NOT NULL DEFAULT true,
    "showRejected" BOOLEAN NOT NULL DEFAULT false,
    "lastOpenedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExternalRequestShare_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ExternalRequestShare_token_key" ON "ExternalRequestShare"("token");

-- CreateIndex
CREATE INDEX "ExternalRequestShare_requestId_idx" ON "ExternalRequestShare"("requestId");

-- AddForeignKey
ALTER TABLE "ExternalRequestShare" ADD CONSTRAINT "ExternalRequestShare_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ExternalRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "ExternalRequestShare" ENABLE ROW LEVEL SECURITY;
