-- Herban Forager: Supabase PostgreSQL Schema & Row Level Security
-- Run this once in your Supabase Dashboard -> SQL Editor.

create extension if not exists pgcrypto;

create table if not exists public.plants (
  id uuid primary key default gen_random_uuid(),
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
  created_at timestamptz not null default now()
);

create index if not exists idx_plants_coords on public.plants (lat, lng);
create index if not exists idx_plants_created_at on public.plants (created_at desc);

-- Enable Row Level Security
alter table public.plants enable row level security;

-- 1. Anyone can view approved plant tags
drop policy if exists "Public read approved plants" on public.plants;
create policy "Public read approved plants"
  on public.plants
  for select
  to anon, authenticated
  using (is_approved = true);

-- 2. Anyone can tag a new plant location (with safe initial values)
drop policy if exists "Public insert plant tags" on public.plants;
create policy "Public insert plant tags"
  on public.plants
  for insert
  to anon, authenticated
  with check (
    is_approved = true
    and verified_count = 1
  );

-- Note: Direct UPDATE and DELETE are intentionally NOT granted to anon users
-- so visitors cannot edit or erase someone else's plant tag.
-- Instead, check-ins go through the narrow RPC function below.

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
  returning * into updated_row;

  if not found then
    raise exception 'Plant spot not found';
  end if;

  return updated_row;
end;
$$;

revoke all on function public.verify_plant_spot(uuid) from public;
grant execute on function public.verify_plant_spot(uuid) to anon, authenticated;
