-- Seed Blook's onboarding catalogue idempotently so every environment has
-- service categories, professional categories, service templates and a plan.

INSERT INTO "Category" ("id", "name", "slug", "kind", "allowedCategorySlugs", "sortOrder", "isActive", "createdAt", "updatedAt") VALUES
  ('seed_cat_braids', 'Braids', 'braids', 'SERVICE', ARRAY[]::TEXT[], 0, true, NOW(), NOW()),
  ('seed_cat_locs', 'Locs', 'locs', 'SERVICE', ARRAY[]::TEXT[], 1, true, NOW(), NOW()),
  ('seed_cat_natural_hair', 'Natural Hair', 'natural-hair', 'SERVICE', ARRAY[]::TEXT[], 2, true, NOW(), NOW()),
  ('seed_cat_wigs', 'Wigs', 'wigs', 'SERVICE', ARRAY[]::TEXT[], 3, true, NOW(), NOW()),
  ('seed_cat_wig_installation', 'Wig Installation', 'wig-installation', 'SERVICE', ARRAY[]::TEXT[], 4, true, NOW(), NOW()),
  ('seed_cat_weaving', 'Weaving', 'weaving', 'SERVICE', ARRAY[]::TEXT[], 5, true, NOW(), NOW()),
  ('seed_cat_haircuts', 'Haircuts', 'haircuts', 'SERVICE', ARRAY[]::TEXT[], 6, true, NOW(), NOW()),
  ('seed_cat_barbing', 'Barbing', 'barbing', 'SERVICE', ARRAY[]::TEXT[], 7, true, NOW(), NOW()),
  ('seed_cat_nails', 'Nails', 'nails', 'SERVICE', ARRAY[]::TEXT[], 8, true, NOW(), NOW()),
  ('seed_cat_lashes', 'Lashes', 'lashes', 'SERVICE', ARRAY[]::TEXT[], 9, true, NOW(), NOW()),
  ('seed_cat_makeup', 'Makeup', 'makeup', 'SERVICE', ARRAY[]::TEXT[], 10, true, NOW(), NOW()),
  ('seed_cat_brows', 'Brows', 'brows', 'SERVICE', ARRAY[]::TEXT[], 11, true, NOW(), NOW()),
  ('seed_cat_skincare', 'Skincare', 'skincare', 'SERVICE', ARRAY[]::TEXT[], 12, true, NOW(), NOW()),
  ('seed_cat_hair_treatments', 'Hair Treatments', 'hair-treatments', 'SERVICE', ARRAY[]::TEXT[], 13, true, NOW(), NOW()),
  ('seed_cat_hair_colouring', 'Hair Colouring', 'hair-colouring', 'SERVICE', ARRAY[]::TEXT[], 14, true, NOW(), NOW()),
  ('seed_cat_other_beauty', 'Other Beauty Services', 'other-beauty-services', 'SERVICE', ARRAY[]::TEXT[], 15, true, NOW(), NOW()),
  ('seed_pro_hairstylist', 'Hairstylist', 'hairstylist', 'PROFESSIONAL', ARRAY['braids','locs','natural-hair','wigs','weaving','hair-treatments','hair-colouring'], 0, true, NOW(), NOW()),
  ('seed_pro_barber', 'Barber', 'barber', 'PROFESSIONAL', ARRAY['haircuts','barbing','hair-colouring'], 1, true, NOW(), NOW()),
  ('seed_pro_nail_tech', 'Nail technician', 'nail-technician', 'PROFESSIONAL', ARRAY['nails'], 2, true, NOW(), NOW()),
  ('seed_pro_lash_tech', 'Lash technician', 'lash-technician', 'PROFESSIONAL', ARRAY['lashes'], 3, true, NOW(), NOW()),
  ('seed_pro_makeup_artist', 'Makeup artist', 'makeup-artist', 'PROFESSIONAL', ARRAY['makeup'], 4, true, NOW(), NOW()),
  ('seed_pro_brow_artist', 'Brow artist', 'brow-artist', 'PROFESSIONAL', ARRAY['brows'], 5, true, NOW(), NOW()),
  ('seed_pro_wig_installer', 'Wig installer', 'wig-installer', 'PROFESSIONAL', ARRAY['wigs','wig-installation'], 6, true, NOW(), NOW()),
  ('seed_pro_other', 'Other', 'other-professional', 'PROFESSIONAL', ARRAY[]::TEXT[], 7, true, NOW(), NOW())
ON CONFLICT ("slug") DO UPDATE SET
  "name" = EXCLUDED."name",
  "kind" = EXCLUDED."kind",
  "allowedCategorySlugs" = EXCLUDED."allowedCategorySlugs",
  "sortOrder" = EXCLUDED."sortOrder",
  "isActive" = true,
  "updatedAt" = NOW();

INSERT INTO "ServiceTemplate" ("id", "categoryId", "name", "sortOrder", "isActive", "createdAt", "updatedAt")
SELECT md5(v.slug || ':' || v.name), c."id", v.name, v.sort_order, true, NOW(), NOW()
FROM (VALUES
  ('braids', 'Knotless braids', 0), ('braids', 'Box braids', 1), ('braids', 'Cornrows', 2), ('braids', 'Boho braids', 3), ('braids', 'Passion braids', 4), ('braids', 'Other', 5),
  ('locs', 'Loc retwist', 0), ('locs', 'Starter locs', 1), ('locs', 'Faux locs', 2), ('locs', 'Loc styling', 3), ('locs', 'Other', 4),
  ('natural-hair', 'Natural hair styling', 0), ('natural-hair', 'Twist out', 1), ('natural-hair', 'Silk press', 2), ('natural-hair', 'Other', 3),
  ('wigs', 'Wig installation', 0), ('wigs', 'Wig revamping', 1), ('wigs', 'Wig customisation', 2), ('wigs', 'Wig styling', 3), ('wigs', 'Other', 4),
  ('wig-installation', 'Wig installation', 0), ('wig-installation', 'Wig revamping', 1), ('wig-installation', 'Wig customisation', 2), ('wig-installation', 'Wig styling', 3), ('wig-installation', 'Other', 4),
  ('weaving', 'Sew-in weave', 0), ('weaving', 'Closure sew-in', 1), ('weaving', 'Weave styling', 2), ('weaving', 'Other', 3),
  ('haircuts', 'Haircut', 0), ('haircuts', 'Fade', 1), ('haircuts', 'Taper', 2), ('haircuts', 'Haircut and beard grooming', 3), ('haircuts', 'Other', 4),
  ('barbing', 'Beard trimming', 0), ('barbing', 'Beard grooming', 1), ('barbing', 'Hairline touch-up', 2), ('barbing', 'Hair colouring', 3), ('barbing', 'Other', 4),
  ('nails', 'Acrylic nails', 0), ('nails', 'Gel extensions', 1), ('nails', 'BIAB', 2), ('nails', 'Nail art', 3), ('nails', 'Manicure', 4), ('nails', 'Pedicure', 5), ('nails', 'Nail repairs', 6), ('nails', 'Other', 7),
  ('lashes', 'Classic lashes', 0), ('lashes', 'Hybrid lashes', 1), ('lashes', 'Volume lashes', 2), ('lashes', 'Mega volume lashes', 3), ('lashes', 'Lash refill', 4), ('lashes', 'Lash removal', 5), ('lashes', 'Other', 6),
  ('makeup', 'Bridal makeup', 0), ('makeup', 'Birthday makeup', 1), ('makeup', 'Event makeup', 2), ('makeup', 'Natural makeup', 3), ('makeup', 'Photoshoot makeup', 4), ('makeup', 'Other', 5),
  ('brows', 'Brow shaping', 0), ('brows', 'Brow tinting', 1), ('brows', 'Brow lamination', 2), ('brows', 'Brow grooming', 3), ('brows', 'Other', 4),
  ('skincare', 'Facial', 0), ('skincare', 'Skin consultation', 1), ('skincare', 'Acne treatment', 2), ('skincare', 'Body treatment', 3), ('skincare', 'Other', 4),
  ('hair-treatments', 'Hair washing', 0), ('hair-treatments', 'Hair treatment', 1), ('hair-treatments', 'Deep conditioning', 2), ('hair-treatments', 'Scalp treatment', 3), ('hair-treatments', 'Hair steaming', 4), ('hair-treatments', 'Other', 5),
  ('hair-colouring', 'Colour and highlights', 0), ('hair-colouring', 'Root touch-up', 1), ('hair-colouring', 'Blonde service', 2), ('hair-colouring', 'Other', 3),
  ('other-beauty-services', 'Other', 0)
) AS v(slug, name, sort_order)
JOIN "Category" c ON c."slug" = v.slug
ON CONFLICT ("categoryId", "name") DO NOTHING;

INSERT INTO "SubscriptionPlan" ("id", "slug", "name", "description", "isActive", "createdAt", "updatedAt")
VALUES ('seed_plan_free', 'free', 'Free launch plan', 'Blook launch access with no limits while subscriptions are not enabled.', true, NOW(), NOW())
ON CONFLICT ("slug") DO NOTHING;
