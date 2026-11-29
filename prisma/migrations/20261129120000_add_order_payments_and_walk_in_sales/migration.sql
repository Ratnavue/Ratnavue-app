-- Payments ledger per order, and walk-in sales (no account).
--
-- Safe to apply before the code that uses it ships: the previous code keeps
-- creating orders with a userId (only the new code ever leaves it null) and
-- simply doesn't know about the payments table.

-- Walk-in sales: an order may have no account behind it.
ALTER TABLE "Order" ALTER COLUMN "userId" DROP NOT NULL;
ALTER TABLE "Order" ADD COLUMN "buyerEmail" TEXT;

-- Payments.
CREATE TABLE "OrderPayment" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "reference" TEXT,
    "note" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recordedById" TEXT,
    "movedFromOrderNumber" TEXT,
    "movedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OrderPayment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "OrderPayment_orderId_idx" ON "OrderPayment"("orderId");

ALTER TABLE "OrderPayment" ADD CONSTRAINT "OrderPayment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OrderPayment" ADD CONSTRAINT "OrderPayment_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill: every order already paid gets one payment for its full total,
-- so its ledger balances (paid = total).
INSERT INTO "OrderPayment" ("id", "orderId", "amount", "method", "reference", "note", "receivedAt", "createdAt")
SELECT
  'pay-' || o."id",
  o."id",
  o."total",
  o."paymentMethod",
  COALESCE(o."gatewayPaymentId", o."manualPaymentReference"),
  'Recorded before payment tracking was added.',
  COALESCE(o."paidAt", o."createdAt"),
  CURRENT_TIMESTAMP
FROM "Order" o
WHERE o."status" IN ('PAID', 'SHIPPED', 'DELIVERED');

-- ...and a COD order still awaiting its cash whose deposit was confirmed
-- gets that deposit as its first payment (paid by bank transfer).
INSERT INTO "OrderPayment" ("id", "orderId", "amount", "method", "note", "receivedAt", "createdAt")
SELECT
  'pay-dep-' || o."id",
  o."id",
  o."codDepositAmount",
  'WIRE_TRANSFER',
  'COD deposit — recorded before payment tracking was added.',
  o."codDepositPaidAt",
  CURRENT_TIMESTAMP
FROM "Order" o
WHERE o."status" = 'PENDING_PAYMENT' AND o."paymentMethod" = 'COD'
  AND o."codDepositPaidAt" IS NOT NULL AND o."codDepositAmount" IS NOT NULL AND o."codDepositAmount" > 0;
