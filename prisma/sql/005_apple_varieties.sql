-- 005: more apple varieties for shop products.
-- Apply BEFORE merging the code that offers them in the admin.
-- Additive only; safe with the old code running, and safe to run twice.

ALTER TYPE "AppleVariety" ADD VALUE IF NOT EXISTS 'CHINESE_GOLDEN';
ALTER TYPE "AppleVariety" ADD VALUE IF NOT EXISTS 'GALA';
ALTER TYPE "AppleVariety" ADD VALUE IF NOT EXISTS 'RED_CHIEF';
ALTER TYPE "AppleVariety" ADD VALUE IF NOT EXISTS 'SUPER_CHIEF';
ALTER TYPE "AppleVariety" ADD VALUE IF NOT EXISTS 'SCARLET_SPUR';
ALTER TYPE "AppleVariety" ADD VALUE IF NOT EXISTS 'OREGON_SPUR';
ALTER TYPE "AppleVariety" ADD VALUE IF NOT EXISTS 'JEROMINE';
