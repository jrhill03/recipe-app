-- Nutrition facts for one portion, or null when nobody has added them:
-- { source: "printed" | "estimate" | "typed", outdated: boolean, values: { calories, protein, ... } }
alter table public.recipes
  add column nutrition jsonb check (nutrition is null or jsonb_typeof(nutrition) = 'object');
