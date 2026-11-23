-- AlterTable
ALTER TABLE "Bill" ADD COLUMN     "counterparty" TEXT;

-- CreateIndex
CREATE INDEX "Bill_userId_kind_counterparty_idx" ON "Bill"("userId", "kind", "counterparty");

