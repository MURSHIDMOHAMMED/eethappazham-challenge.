-- =============================================================================
-- Eethappazham Challenge Management System
-- Organisation: ഊരകം പഞ്ചായത്ത് ജിദ്ദ കെഎംസിസി & പാലിയേറ്റീവ് കെയർ
-- File: supabase/schema.sql
-- Purpose: Core schema, helper functions, triggers, and RPC functions
-- Run this file FIRST in the Supabase SQL Editor, then run policies.sql.
-- =============================================================================

-- Required extension for gen_random_bytes() (installed in `extensions` schema on Supabase)
create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- 1. Phone Normalization Helper (IMMUTABLE)
-- -----------------------------------------------------------------------------
-- Normalizes Indian and international mobile numbers for reliable duplicate
-- protection. E.g. "+91 98765-43210", "09876543210", "00919876543210"
-- all normalize to "9876543210". GCC numbers like "+966 501234567" and
-- "00966501234567" normalize to "966501234567".
create or replace function public.normalize_phone(p_phone text)
returns text
language plpgsql
immutable
as $$
declare
  v_digits text;
begin
  v_digits := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');

  -- Strip international "00" prefix
  if left(v_digits, 2) = '00' then
    v_digits := substr(v_digits, 3);
  end if;

  -- Strip India country code (+91) when followed by a 10-digit mobile number
  if length(v_digits) = 12 and left(v_digits, 2) = '91' then
    v_digits := substr(v_digits, 3);
  end if;

  -- Strip single leading trunk 0 on 11-digit Indian numbers (09876543210 -> 9876543210)
  if length(v_digits) = 11 and left(v_digits, 1) = '0' then
    v_digits := substr(v_digits, 2);
  end if;

  return v_digits;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. Admins Table (Server-Side Role Management)
-- -----------------------------------------------------------------------------
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null default 'Administrator',
  role text not null default 'admin' check (role in ('admin', 'super_admin')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

comment on table public.admins is
  'Authorized administrators allowed to access contributor records and settings.';

-- -----------------------------------------------------------------------------
-- 3. Campaign Settings Table (Singleton Row id = 1)
-- -----------------------------------------------------------------------------
create table if not exists public.campaign_settings (
  id integer primary key default 1 check (id = 1),
  campaign_title_ml text not null default 'ഈത്തപ്പഴം ചലഞ്ച്',
  campaign_title_en text not null default 'Eethappazham Challenge',
  org_name_ml text not null default 'ഊരകം പഞ്ചായത്ത് ജിദ്ദ കെഎംസിസി & പാലിയേറ്റീവ് കെയർ',
  org_name_en text not null default 'Oorakam Panchayath Jeddah KMCC & Palliative Care',
  target_boxes integer not null default 1000 check (target_boxes >= 1 and target_boxes <= 1000000),
  is_open boolean not null default true,
  allow_duplicate_phone boolean not null default false,
  updated_at timestamptz not null default now()
);

-- Seed singleton campaign settings row if not present
insert into public.campaign_settings (id)
values (1)
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 4. Contributors Table
-- -----------------------------------------------------------------------------
create table if not exists public.contributors (
  id uuid primary key default gen_random_uuid(),
  participation_id text not null unique,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  phone text not null check (char_length(btrim(phone)) between 8 and 20),
  phone_normalized text generated always as (public.normalize_phone(phone)) stored,
  boxes integer not null check (boxes >= 1 and boxes <= 10000),
  payment_status text not null default 'unpaid' check (payment_status in ('paid', 'unpaid')),
  collector_phone text not null default '' check (char_length(collector_phone) <= 20),
  delivery_address text not null default '' check (char_length(delivery_address) <= 400),
  delivery_lat double precision check (delivery_lat is null or (delivery_lat >= -90 and delivery_lat <= 90)),
  delivery_lng double precision check (delivery_lng is null or (delivery_lng >= -180 and delivery_lng <= 180)),
  notes text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.contributors is
  'Private contributor records. Never exposed directly to public/anon users.';

-- Helpful indexes for admin search, filter, sorting, and duplicate protection
create index if not exists idx_contributors_phone_normalized
  on public.contributors (phone_normalized);

create index if not exists idx_contributors_payment_status
  on public.contributors (payment_status);

create index if not exists idx_contributors_created_at
  on public.contributors (created_at desc);

create index if not exists idx_contributors_name_lower
  on public.contributors (lower(name));

-- -----------------------------------------------------------------------------
-- 5. Unpredictable Unique Participation ID Generator
-- -----------------------------------------------------------------------------
-- Format: EPZ-YYYY-XXXXXX (uppercase hex/alnum, unpredictable so outsiders
-- cannot enumerate other contributors' IDs).
create or replace function public.generate_participation_id()
returns text
language plpgsql
volatile
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_bytes bytea;
  v_code text;
  v_year text := to_char(now() at time zone 'Asia/Kolkata', 'YYYY');
  v_candidate text;
  v_i integer;
  v_idx integer;
  v_tries integer := 0;
begin
  loop
    v_tries := v_tries + 1;
    if v_tries > 25 then
      raise exception 'Could not generate unique participation ID' using errcode = '55000';
    end if;

    v_bytes := gen_random_bytes(6);
    v_code := '';
    for v_i in 0..5 loop
      v_idx := (get_byte(v_bytes, v_i) % length(v_alphabet)) + 1;
      v_code := v_code || substr(v_alphabet, v_idx, 1);
    end loop;

    v_candidate := 'EPZ-' || v_year || '-' || v_code;

    if not exists (
      select 1 from public.contributors where participation_id = v_candidate
    ) then
      return v_candidate;
    end if;
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Admin Authorization Check Helper
-- -----------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.admins a
    where a.user_id = auth.uid()
      and a.is_active = true
  );
$$;

-- -----------------------------------------------------------------------------
-- 7. Validation & Integrity Trigger on contributors
-- -----------------------------------------------------------------------------
create or replace function public.handle_contributor_before_write()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_is_admin boolean := public.is_admin();
  v_settings public.campaign_settings%rowtype;
  v_norm_phone text;
  v_exists boolean;
begin
  select * into v_settings
  from public.campaign_settings
  where id = 1;

  -- Clean whitespace
  new.name := btrim(regexp_replace(coalesce(new.name, ''), '\s+', ' ', 'g'));
  new.phone := btrim(coalesce(new.phone, ''));
  new.collector_phone := btrim(coalesce(new.collector_phone, ''));
  new.delivery_address := btrim(regexp_replace(coalesce(new.delivery_address, ''), '\s+', ' ', 'g'));
  new.notes := btrim(coalesce(new.notes, ''));

  -- Validate optional collecting person mobile number if provided
  if new.collector_phone <> '' then
    if length(public.normalize_phone(new.collector_phone)) < 8
       or length(public.normalize_phone(new.collector_phone)) > 15 then
      raise exception 'INVALID_COLLECTOR_PHONE: Please enter a valid collecting person mobile number.'
        using errcode = '22023';
    end if;
  end if;

  -- Validate optional delivery address & coordinates
  if char_length(new.delivery_address) > 400 then
    raise exception 'INVALID_ADDRESS: Delivery address must be 400 characters or fewer.'
      using errcode = '22023';
  end if;

  if (new.delivery_lat is null) <> (new.delivery_lng is null) then
    raise exception 'INVALID_LOCATION: Both latitude and longitude must be provided together.'
      using errcode = '22023';
  end if;

  if new.delivery_lat is not null and (
    new.delivery_lat < -90 or new.delivery_lat > 90 or
    new.delivery_lng < -180 or new.delivery_lng > 180
  ) then
    raise exception 'INVALID_LOCATION: Coordinates are out of valid range.'
      using errcode = '22023';
  end if;

  v_norm_phone := public.normalize_phone(new.phone);

  -- Basic mobile validation (8 to 15 digits after normalization)
  if length(v_norm_phone) < 8 or length(v_norm_phone) > 15 then
    raise exception 'INVALID_PHONE: Please enter a valid mobile number.'
      using errcode = '22023';
  end if;

  -- Validate name length
  if char_length(new.name) < 2 or char_length(new.name) > 120 then
    raise exception 'INVALID_NAME: Please enter a valid full name (2-120 characters).'
      using errcode = '22023';
  end if;

  -- Validate boxes count
  if new.boxes is null or new.boxes < 1 or new.boxes > 10000 then
    raise exception 'INVALID_BOXES: Number of boxes must be between 1 and 10,000.'
      using errcode = '22023';
  end if;

  if tg_op = 'INSERT' then
    -- Non-admin public inserts require the campaign to be open
    if not v_is_admin and coalesce(v_settings.is_open, false) = false then
      raise exception 'CAMPAIGN_CLOSED: The campaign is currently closed for new contributions.'
        using errcode = 'P0001';
    end if;

    -- Non-admins cannot mark themselves as paid
    if not v_is_admin then
      new.payment_status := 'unpaid';
      new.notes := '';
    else
      new.payment_status := coalesce(new.payment_status, 'unpaid');
    end if;

    -- Always generate a fresh unique participation_id when missing or non-admin
    if not v_is_admin or new.participation_id is null or btrim(new.participation_id) = '' then
      new.participation_id := public.generate_participation_id();
    end if;

    -- Transaction-scoped advisory lock prevents concurrent duplicate submissions
    perform pg_advisory_xact_lock(hashtext('epz_phone_' || v_norm_phone));

    if coalesce(v_settings.allow_duplicate_phone, false) = false then
      select exists (
        select 1 from public.contributors c
        where c.phone_normalized = v_norm_phone
      ) into v_exists;

      if v_exists then
        raise exception 'DUPLICATE_PHONE: This mobile number has already joined the challenge.'
          using errcode = '23505';
      end if;
    end if;

    new.created_at := now();
    new.updated_at := now();
  else
    -- UPDATE: prevent modifying immutable identifiers
    new.id := old.id;
    new.participation_id := old.participation_id;
    new.created_at := old.created_at;
    new.updated_at := now();

    if v_norm_phone <> old.phone_normalized
       and coalesce(v_settings.allow_duplicate_phone, false) = false then
      perform pg_advisory_xact_lock(hashtext('epz_phone_' || v_norm_phone));
      select exists (
        select 1 from public.contributors c
        where c.phone_normalized = v_norm_phone
          and c.id <> old.id
      ) into v_exists;

      if v_exists then
        raise exception 'DUPLICATE_PHONE: Another contributor already uses this mobile number.'
          using errcode = '23505';
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_contributors_before_write on public.contributors;
create trigger trg_contributors_before_write
  before insert or update on public.contributors
  for each row
  execute function public.handle_contributor_before_write();

-- Auto-update campaign_settings.updated_at
create or replace function public.handle_settings_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_campaign_settings_updated_at on public.campaign_settings;
create trigger trg_campaign_settings_updated_at
  before update on public.campaign_settings
  for each row
  execute function public.handle_settings_updated_at();

-- -----------------------------------------------------------------------------
-- 8. Public RPC: Get Aggregated Public Campaign Statistics ONLY
-- -----------------------------------------------------------------------------
-- Exposes NO contributor names, NO phone numbers, NO payment statuses.
create or replace function public.get_public_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_total_participants bigint;
  v_total_boxes bigint;
  v_settings public.campaign_settings%rowtype;
begin
  select * into v_settings
  from public.campaign_settings
  where id = 1;

  select
    count(*),
    coalesce(sum(boxes), 0)
  into v_total_participants, v_total_boxes
  from public.contributors;

  return jsonb_build_object(
    'total_participants', v_total_participants,
    'total_boxes', v_total_boxes,
    'target_boxes', coalesce(v_settings.target_boxes, 1000),
    'is_open', coalesce(v_settings.is_open, true),
    'campaign_title_ml', coalesce(v_settings.campaign_title_ml, 'ഈത്തപ്പഴം ചലഞ്ച്'),
    'campaign_title_en', coalesce(v_settings.campaign_title_en, 'Eethappazham Challenge'),
    'org_name_ml', coalesce(v_settings.org_name_ml, 'ഊരകം പഞ്ചായത്ത് ജിദ്ദ കെഎംസിസി & പാലിയേറ്റീവ് കെയർ'),
    'org_name_en', coalesce(v_settings.org_name_en, 'Oorakam Panchayath Jeddah KMCC & Palliative Care')
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- 9. Public RPC: Submit Contribution Safely
-- -----------------------------------------------------------------------------
-- Allows public/anon users to submit a valid contribution and receive ONLY
-- their own safe participation card receipt (never exposing phone, id, or
-- payment status, and never granting SELECT on public.contributors).
drop function if exists public.submit_contribution(text, text, integer);
drop function if exists public.submit_contribution(text, text, integer, text, double precision, double precision);
create or replace function public.submit_contribution(
  p_name text,
  p_phone text,
  p_boxes integer,
  p_delivery_address text default '',
  p_delivery_lat double precision default null,
  p_delivery_lng double precision default null,
  p_collector_phone text default ''
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.contributors%rowtype;
begin
  insert into public.contributors (
    name,
    phone,
    boxes,
    payment_status,
    collector_phone,
    delivery_address,
    delivery_lat,
    delivery_lng
  )
  values (
    p_name,
    p_phone,
    p_boxes,
    'unpaid',
    coalesce(p_collector_phone, ''),
    coalesce(p_delivery_address, ''),
    p_delivery_lat,
    p_delivery_lng
  )
  returning * into v_row;

  return jsonb_build_object(
    'participation_id', v_row.participation_id,
    'name', v_row.name,
    'boxes', v_row.boxes,
    'created_at', v_row.created_at
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- 10. Admin RPC: Get Full Admin Dashboard Statistics
-- -----------------------------------------------------------------------------
create or replace function public.get_admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN: Administrator access required.'
      using errcode = '42501';
  end if;

  select jsonb_build_object(
    'total_contributors', count(*),
    'total_boxes', coalesce(sum(boxes), 0),
    'paid_boxes', coalesce(sum(boxes) filter (where payment_status = 'paid'), 0),
    'unpaid_boxes', coalesce(sum(boxes) filter (where payment_status = 'unpaid'), 0),
    'paid_contributors', count(*) filter (where payment_status = 'paid'),
    'unpaid_contributors', count(*) filter (where payment_status = 'unpaid')
  )
  into v_result
  from public.contributors;

  return v_result;
end;
$$;
