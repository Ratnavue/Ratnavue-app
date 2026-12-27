-- Expenses paid in parts: a balance owed (to a maker, say) with dated payments,
-- like a lot bought on credit. Existing expenses stay paid in full.
ALTER TABLE "TradeExpense" ADD COLUMN "payInParts" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "TradeExpense" ADD COLUMN "dueOn" TIMESTAMP(3);

ALTER TABLE "TradePayment" ADD COLUMN "expenseId" TEXT;
CREATE INDEX "TradePayment_expenseId_idx" ON "TradePayment"("expenseId");
ALTER TABLE "TradePayment" ADD CONSTRAINT "TradePayment_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "TradeExpense"("id") ON DELETE CASCADE ON UPDATE CASCADE;
