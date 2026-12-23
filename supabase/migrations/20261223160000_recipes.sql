-- Who may use the app. Rows are added by hand in the Supabase dashboard
-- (Table Editor > members). The app itself can neither read nor change this list.
create table public.members (
  email text primary key,
  added_at timestamptz not null default now()
);
alter table public.members enable row level security;
revoke all on public.members from anon, authenticated;

create function public.is_member() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    join public.members m on lower(trim(m.email)) = lower(u.email)
    where u.id = (select auth.uid()) and u.email_confirmed_at is not null
  );
$$;
revoke execute on function public.is_member() from public, anon;
grant execute on function public.is_member() to authenticated;

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 200),
  food_types text[] not null default '{}',
  meal_tags text[] not null default '{}',
  portions integer not null check (portions between 1 and 999),
  -- [{ amount, amountMax, unit, item, note }], in the order shown.
  ingredients jsonb not null check (jsonb_typeof(ingredients) = 'array' and jsonb_array_length(ingredients) > 0),
  steps text[] not null check (cardinality(steps) > 0),
  source text not null default '',
  photo_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.recipes enable row level security;
revoke all on public.recipes from anon, authenticated;
grant select, insert, update, delete on public.recipes to authenticated;

create policy "members read recipes" on public.recipes
  for select to authenticated using ((select public.is_member()));
create policy "members add recipes" on public.recipes
  for insert to authenticated with check ((select public.is_member()));
create policy "members change recipes" on public.recipes
  for update to authenticated using ((select public.is_member())) with check ((select public.is_member()));
create policy "members remove recipes" on public.recipes
  for delete to authenticated using ((select public.is_member()));

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;
create trigger recipes_touch before update on public.recipes
  for each row execute function public.touch_updated_at();

-- One private bucket for photos of finished dishes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipe-photos', 'recipe-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

create policy "members read recipe photos" on storage.objects
  for select to authenticated using (bucket_id = 'recipe-photos' and (select public.is_member()));
create policy "members add recipe photos" on storage.objects
  for insert to authenticated with check (bucket_id = 'recipe-photos' and (select public.is_member()));
create policy "members remove recipe photos" on storage.objects
  for delete to authenticated using (bucket_id = 'recipe-photos' and (select public.is_member()));

-- Called by the daily keep-awake job. It reads the database but reveals nothing.
create function public.ping() returns timestamptz
language sql stable security definer set search_path = ''
as $$
  select now() from (select count(*) from public.recipes) c;
$$;
revoke execute on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;
