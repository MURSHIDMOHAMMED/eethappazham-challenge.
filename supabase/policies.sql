-- =============================================================================
-- Eethappazham Challenge Management System
-- Organisation: ഊരകം പഞ്ചായത്ത് ജിദ്ദ കെഎംസിസി & പാലിയേറ്റീവ് കെയർ
-- File: supabase/policies.sql
-- Purpose: Strict Row Level Security (RLS) policies and privilege lockdown
-- Run this file AFTER supabase/schema.sql in the Supabase SQL Editor.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Enable RLS on ALL Application Tables
-- -----------------------------------------------------------------------------
alter table public.admins enable row level security;
alter table public.campaign_settings enable row level security;
alter table public.contributors enable row level security;

-- Force RLS even for table owners where applicable (defense in depth)
alter table public.admins force row level security;
alter table public.campaign_settings force row level security;
alter table public.contributors force row level security;

-- -----------------------------------------------------------------------------
-- 2. Revoke Default Broad Privileges
-- -----------------------------------------------------------------------------
revoke all on table public.admins from public, anon, authenticated;
revoke all on table public.campaign_settings from public, anon, authenticated;
revoke all on table public.contributors from public, anon, authenticated;

revoke all on function public.normalize_phone(text) from public, anon, authenticated;
revoke all on function public.generate_participation_id() from public, anon, authenticated;
revoke all on function public.is_admin() from public, anon, authenticated;
revoke all on function public.get_public_stats() from public, anon, authenticated;
revoke all on function public.submit_contribution(text, text, integer, text, double precision, double precision, text) from public, anon, authenticated;
revoke all on function public.get_admin_stats() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Grant Minimal Required Privileges
-- -----------------------------------------------------------------------------
-- Public RPCs (safe, strictly scoped)
grant execute on function public.get_public_stats() to anon, authenticated;
grant execute on function public.submit_contribution(text, text, integer, text, double precision, double precision, text) to anon, authenticated;

-- Authenticated role helpers & admin RPC
grant execute on function public.normalize_phone(text) to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.get_admin_stats() to authenticated;

-- Table grants for authenticated users (further gated strictly by RLS below)
grant select on table public.admins to authenticated;
grant select, update on table public.campaign_settings to authenticated;
grant select, insert, update, delete on table public.contributors to authenticated;

-- IMPORTANT: anon has NO SELECT, UPDATE, or DELETE access on contributors,
-- admins, or campaign_settings. Public submissions go exclusively through
-- submit_contribution(), and public statistics exclusively through
-- get_public_stats().

-- -----------------------------------------------------------------------------
-- 4. Policies: public.admins
-- -----------------------------------------------------------------------------
drop policy if exists "admins_select_own" on public.admins;
create policy "admins_select_own"
  on public.admins
  for select
  to authenticated
  using (user_id = auth.uid() and is_active = true);

-- Note: INSERT/UPDATE/DELETE on public.admins are intentionally blocked from
-- client roles. Manage admin accounts only via Supabase SQL Editor (postgres
-- / service_role) so no compromised client can escalate privileges.

-- -----------------------------------------------------------------------------
-- 5. Policies: public.campaign_settings
-- -----------------------------------------------------------------------------
drop policy if exists "settings_admin_select" on public.campaign_settings;
create policy "settings_admin_select"
  on public.campaign_settings
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "settings_admin_update" on public.campaign_settings;
create policy "settings_admin_update"
  on public.campaign_settings
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- 6. Policies: public.contributors
-- -----------------------------------------------------------------------------
-- Admins can read all contributor records
drop policy if exists "contributors_admin_select" on public.contributors;
create policy "contributors_admin_select"
  on public.contributors
  for select
  to authenticated
  using (public.is_admin());

-- Admins can manually add contributors from the dashboard
drop policy if exists "contributors_admin_insert" on public.contributors;
create policy "contributors_admin_insert"
  on public.contributors
  for insert
  to authenticated
  with check (public.is_admin());

-- Admins can update contributor details and payment status
drop policy if exists "contributors_admin_update" on public.contributors;
create policy "contributors_admin_update"
  on public.contributors
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Admins can delete incorrect contributor records
drop policy if exists "contributors_admin_delete" on public.contributors;
create policy "contributors_admin_delete"
  on public.contributors
  for delete
  to authenticated
  using (public.is_admin());

-- -----------------------------------------------------------------------------
-- 7. How to Add Your First Administrator (Run Manually After Creating User)
-- -----------------------------------------------------------------------------
-- 1. In Supabase Dashboard -> Authentication -> Users -> Add user
--    (enable "Auto Confirm User").
-- 2. Copy the new user's UUID and run:
--
--    insert into public.admins (user_id, email, full_name, role, is_active)
--    values (
--      'PASTE-USER-UUID-HERE',
--      'admin@yourdomain.com',
--      'Campaign Admin',
--      'super_admin',
--      true
--    );
--
-- 3. Sign in at /admin/login.html with that email and password.
-- -----------------------------------------------------------------------------
