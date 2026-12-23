-- Demo shop listings for every variety. Prices (Rs 250 per kg) and stock (100 kg) are
-- placeholders: set real ones, or set stock to 0, before taking real orders.
-- Run this AFTER 005_apple_varieties.sql AND after the matching site code is live.
-- Older code cannot read the new varieties, and the shop would stop loading.
-- Safe to run twice.

INSERT INTO products
  (id, slug, name, variety, tagline, description, "shortDesc", "pricePerKg", "stockKg",
   "isAvailable", images, certifications, "updatedAt")
SELECT
  gen_random_uuid()::text, v.slug, v.name, v.variety::"AppleVariety",
  'Demo listing',
  v.name || ' apples from our orchard in Chopal. Demo listing: price and stock are not final.',
  v.name || ' apples from Chopal.',
  250, 100, true, '{}', '{}', now()
FROM (VALUES
    ('chinese-golden', 'Chinese Golden', 'CHINESE_GOLDEN'),
    ('gala', 'Gala', 'GALA'),
    ('red-chief', 'Red Chief', 'RED_CHIEF'),
    ('super-chief', 'Super Chief', 'SUPER_CHIEF'),
    ('scarlet-spur', 'Scarlet Spur', 'SCARLET_SPUR'),
    ('oregon-spur', 'Oregon Spur', 'OREGON_SPUR'),
    ('jeromine', 'Jeromine', 'JEROMINE'),
    ('fuji', 'Fuji', 'FUJI'),
    ('granny-smith', 'Granny Smith', 'GRANNY_SMITH')
) AS v(slug, name, variety)
ON CONFLICT (slug) DO NOTHING;

-- The two earlier test listings: make them orderable, and remove the stock photo so the shop
-- shows the same variety photo (with its credit) as the variety cards.
UPDATE products
SET "isAvailable" = true, "stockKg" = 100, images = '{}', "updatedAt" = now()
WHERE slug IN ('royal-delicious-test', 'golden-delicious-demo');
