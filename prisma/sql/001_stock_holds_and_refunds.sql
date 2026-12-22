-- Apply BEFORE merging the payments PR. Additive only; safe with the old code running.
ALTER TABLE "orders"
  ADD COLUMN IF NOT EXISTS "holdExpiresAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "refundRequired" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "refundReason" TEXT;

CREATE INDEX IF NOT EXISTS "order_items_productId_idx" ON "order_items" ("productId");
