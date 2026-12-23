-- Apply BEFORE merging the cancel and refund PR. Additive only; safe with the old code running,
-- and safe to run twice. Until it is applied the site works, but a refund cannot be recorded.
-- Row level security is on with no policies, as in 002.

BEGIN;

CREATE TABLE IF NOT EXISTS "order_refunds" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "extraPayment" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_refunds_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "order_refunds_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "order_refunds_reference_key" ON "order_refunds"("reference");

CREATE INDEX IF NOT EXISTS "order_refunds_orderId_idx" ON "order_refunds"("orderId");

ALTER TABLE "order_refunds" ENABLE ROW LEVEL SECURITY;

COMMIT;

/* CHECK. Two rows with the same owner, and rowsecurity true for order_refunds.

SELECT tablename, tableowner, rowsecurity FROM pg_tables
WHERE schemaname = 'public' AND tablename IN ('orders', 'order_refunds');
*/

/* UNDO. This deletes every recorded refund. Orders and their statuses stay as they are.

DROP TABLE IF EXISTS "order_refunds";
*/
