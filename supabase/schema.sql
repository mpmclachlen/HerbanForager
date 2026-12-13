-- Herban Forager: Supabase PostgreSQL Schema, User Accounts & Row Level Security
-- Safe to run both on a fresh project and as an upgrade on an existing database.
-- Run this in your Supabase Dashboard -> SQL Editor.

create extension if not exists pgcrypto;

-- 1. User Profiles (automatically populated when users sign up via Supabase Auth)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Public read profiles" on public.profiles;
create policy "Public read profiles"
  on public.profiles
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile"
  on public.profiles
  for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data->>'display_name'), ''),
      split_part(coalesce(new.email, 'Forager'), '@', 1)
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. Global Plant Tags Table
create table if not exists public.plants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  plant_type text not null check (char_length(trim(plant_type)) between 1 and 80),
  title text not null check (char_length(trim(title)) between 1 and 120),
  scientific_name text not null default '' check (char_length(scientific_name) <= 120),
  category text not null check (category in ('herb', 'fruit_tree', 'bush', 'flower')),
  access_type text not null check (access_type in ('public_row', 'homeowner_shared')),
  status text not null default 'abundant' check (status in ('abundant', 'moderate', 'dormant')),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  address_hint text not null check (char_length(trim(address_hint)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 1000),
  harvest_tips text not null default '' check (char_length(harvest_tips) <= 500),
  owner_name text not null default '' check (char_length(owner_name) <= 80),
  owner_rule text not null default '' check (char_length(owner_rule) <= 240),
  season text not null default 'Seasonal' check (char_length(season) <= 80),
  verified_count integer not null default 1 check (verified_count >= 0),
  last_verified_at timestamptz not null default now(),
  added_by text not null default 'Community Forager' check (char_length(added_by) <= 80),
  is_approved boolean not null default true,
  is_paused boolean not null default false,
  created_at timestamptz not null default now()
);

-- Upgrade existing installations cleanly without losing data
alter table public.plants add column if not exists user_id uuid references auth.users(id) on delete set null;
alter table public.plants add column if not exists is_paused boolean not null default false;

create index if not exists idx_plants_coords on public.plants (lat, lng);
create index if not exists idx_plants_created_at on public.plants (created_at desc);
create index if not exists idx_plants_user_id on public.plants (user_id);

-- 3. Row Level Security on Plants
alter table public.plants enable row level security;

-- Everyone can view active approved plants; owners can also view their own paused spots
drop policy if exists "Public read approved plants" on public.plants;
create policy "Public read approved plants"
  on public.plants
  for select
  to anon, authenticated
  using (
    is_approved = true
    and (is_paused = false or auth.uid() = user_id)
  );

-- Signed-in users can tag new plants (linked to their user_id)
drop policy if exists "Public insert plant tags" on public.plants;
drop policy if exists "Authenticated insert plant tags" on public.plants;
create policy "Authenticated insert plant tags"
  on public.plants
  for insert
  to authenticated
  with check (
    is_approved = true
    and verified_count = 1
    and user_id = auth.uid()
  );

-- Owners can pause/resume or edit their own plant tags
drop policy if exists "Owners update own plant tags" on public.plants;
create policy "Owners update own plant tags"
  on public.plants
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Owners can delete their own plant tags
drop policy if exists "Owners delete own plant tags" on public.plants;
create policy "Owners delete own plant tags"
  on public.plants
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- 4. Community Check-in RPC (allows anyone to confirm a spot is still abundant)
create or replace function public.verify_plant_spot(target_plant_id uuid)
returns public.plants
language plpgsql
security definer
set search_path = public
as $$
declare
  updated_row public.plants;
begin
  update public.plants
  set
    verified_count = verified_count + 1,
    last_verified_at = now(),
    status = 'abundant'
  where id = target_plant_id
    and is_approved = true
    and is_paused = false
  returning * into updated_row;

  if not found then
    raise exception 'Plant spot not found';
  end if;

  return updated_row;
end;
$$;

revoke all on function public.verify_plant_spot(uuid) from public;
grant execute on function public.verify_plant_spot(uuid) to anon, authenticated;
