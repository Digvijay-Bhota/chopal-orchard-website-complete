-- Apply any time before setting FARM_STAY_OPEN=true. Until then the site works without it.
-- Additive only; safe with the old code running, and safe to run twice.
-- Row level security is on with no policies, as in 002.

BEGIN;

-- Postgres has no "CREATE TYPE IF NOT EXISTS".
DO $$ BEGIN
    CREATE TYPE "FarmStayType" AS ENUM ('ROOM', 'HALL');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "FarmStayStatus" AS ENUM ('REQUESTED', 'CONFIRMED', 'DECLINED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "farm_stay_requests" (
    "id" TEXT NOT NULL,
    "requestNumber" TEXT NOT NULL,
    "guestName" TEXT NOT NULL,
    "guestEmail" TEXT NOT NULL,
    "guestPhone" TEXT NOT NULL,
    "stayType" "FarmStayType" NOT NULL,
    "guestCount" INTEGER NOT NULL,
    "checkIn" TIMESTAMP(3) NOT NULL,
    "checkOut" TIMESTAMP(3) NOT NULL,
    "mealsWanted" BOOLEAN NOT NULL DEFAULT false,
    "specialRequests" TEXT,
    "status" "FarmStayStatus" NOT NULL DEFAULT 'REQUESTED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "farm_stay_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "farm_stay_requests_requestNumber_key" ON "farm_stay_requests"("requestNumber");

CREATE INDEX IF NOT EXISTS "farm_stay_requests_checkOut_checkIn_idx" ON "farm_stay_requests"("checkOut", "checkIn");

ALTER TABLE "farm_stay_requests" ENABLE ROW LEVEL SECURITY;

COMMIT;

/* CHECK. Two rows with the same owner, and rowsecurity true for farm_stay_requests.

SELECT tablename, tableowner, rowsecurity FROM pg_tables
WHERE schemaname = 'public' AND tablename IN ('orders', 'farm_stay_requests');
*/

/* UNDO. Set FARM_STAY_OPEN to false and redeploy first. This deletes every stay request.

BEGIN;
DROP TABLE IF EXISTS "farm_stay_requests";
DROP TYPE IF EXISTS "FarmStayType";
DROP TYPE IF EXISTS "FarmStayStatus";
COMMIT;
*/
