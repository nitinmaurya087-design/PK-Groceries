ALTER TABLE "Order"
ADD COLUMN "idempotencyScope" TEXT,
ADD COLUMN "idempotencyKey" TEXT,
ADD COLUMN "idempotencyHash" TEXT;

CREATE UNIQUE INDEX "Order_idempotencyScope_idempotencyKey_key"
ON "Order"("idempotencyScope", "idempotencyKey");
