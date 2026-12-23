-- Turns on row level security for every table, with no policies, so only the table owner
-- (and roles that bypass row level security) can read or write rows.
-- The site connects as the table owner through Prisma, so it is not affected.
-- Not applied automatically: run the BEFORE check, then this file, then the AFTER check.
-- A table added later must turn it on in its own SQL file. Safe to run twice.

/* BEFORE. The site's role is the user name in DATABASE_URL, without anything after a "."
   (on the Supabase pooler, "postgres.abcd" is the role postgres). Put it in place of
   'postgres' below. The SQL editor's current_user may be a different role.

SELECT t.tablename, t.tableowner, r.rolname AS site_role, r.rolbypassrls,
       r.rolname = t.tableowner OR r.rolbypassrls OR r.rolsuper AS unaffected,
       t.rowsecurity AS already_on
FROM pg_tables t
LEFT JOIN pg_roles r ON r.rolname = 'postgres'
WHERE t.schemaname = 'public'
ORDER BY t.tablename;

   Go on only if "unaffected" is true on every row. If it is false or empty, stop: the site
   would see no rows and could not add any.
*/

BEGIN;

ALTER TABLE IF EXISTS "public"."users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "public"."products" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "public"."batch_traceability" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "public"."orders" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "public"."order_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "public"."b2b_inquiries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "public"."tour_bookings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "public"."reviews" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "public"."notification_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "public"."weather_cache" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "public"."_prisma_migrations" ENABLE ROW LEVEL SECURITY;

COMMIT;

/* AFTER. Both queries should return no rows.

SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity;

SELECT tablename, policyname FROM pg_policies WHERE schemaname = 'public';
*/

/* UNDO. Select these lines and run them. This turns it off on every table listed,
   including any that had it on before.

BEGIN;
ALTER TABLE IF EXISTS "public"."users" DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "public"."products" DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "public"."batch_traceability" DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "public"."orders" DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "public"."order_items" DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "public"."b2b_inquiries" DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "public"."tour_bookings" DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "public"."reviews" DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "public"."notification_logs" DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "public"."weather_cache" DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "public"."_prisma_migrations" DISABLE ROW LEVEL SECURITY;
COMMIT;
*/
