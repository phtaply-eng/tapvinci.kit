-- TapVinci Phase 1 — Tight RLS, Private Receipt Storage, and Rate Limiting
-- Review this file carefully, then run it manually in Supabase -> SQL Editor.
-- Safe to re-run (idempotent). Does NOT modify existing supabase-plan-tier.sql file.
--
-- What this does:
--   1. Adds `public.rate_limits` + `public.check_rate_limit(p_key, p_max, p_window_seconds)`.
--   2. Replaces wide-open `public.profiles` RLS policies with strict owner/public/admin rules
--      and revokes `anon` SELECT on sensitive columns (email, payment_reference,
--      delivery_address, delivery_phone, receipt URLs, is_admin, etc.).
--   3. Tightens `public.reviews` RLS so only `approved = true` rows are publicly readable,
--      and all writes/moderation go through server-side service-role routes/actions.
--   4. Sets `payment-proofs` storage bucket to PRIVATE with authenticated owner upload policies,
--      while keeping `profile-images` PUBLIC for avatars/gallery/payment QRs.

-- ===========================================================================
-- 1. Server-side Rate Limiting (Postgres table + atomic RPC)
-- ===========================================================================
create table if not exists public.rate_limits (
  key text primary key,
  count integer not null default 1,
  reset_at timestamptz not null
);

alter table public.rate_limits enable row level security;

-- Revoke all direct browser access to rate_limits (service_role bypasses RLS).
revoke all on table public.rate_limits from public, anon, authenticated;

create or replace function public.check_rate_limit(
  p_key text,
  p_max integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_count integer;
begin
  if p_key is null or btrim(p_key) = '' or p_max < 1 or p_window_seconds < 1 then
    return false;
  end if;

  insert into public.rate_limits as rl (key, count, reset_at)
  values (p_key, 1, v_now + make_interval(secs => p_window_seconds))
  on conflict (key) do update
    set
      count = case
        when rl.reset_at <= v_now then 1
        else rl.count + 1
      end,
      reset_at = case
        when rl.reset_at <= v_now then v_now + make_interval(secs => p_window_seconds)
        else rl.reset_at
      end
  returning count into v_count;

  -- Opportunistic cleanup of expired windows (~2% of calls).
  if random() < 0.02 then
    delete from public.rate_limits where reset_at < v_now - interval '1 hour';
  end if;

  return v_count <= p_max;
end;
$$;

revoke all on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;

-- ===========================================================================
-- 2. Admin helper (SECURITY DEFINER avoids infinite recursion inside RLS)
-- ===========================================================================
create or replace function public.is_current_user_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where (p.id = auth.uid() or p.owner_id = auth.uid())
      and (p.is_admin = true or lower(coalesce(p.role, '')) = 'admin')
  );
$$;

revoke all on function public.is_current_user_admin() from public;
grant execute on function public.is_current_user_admin() to anon, authenticated, service_role;

-- ===========================================================================
-- 3. Tight RLS + Column Protection on public.profiles
-- ===========================================================================
alter table public.profiles enable row level security;

-- Drop old wide-open policies from starter / supabase-plan-tier.sql.
drop policy if exists "Public read" on public.profiles;
drop policy if exists "Allow insert/update" on public.profiles;
drop policy if exists "Public read active paid profiles" on public.profiles;
drop policy if exists "Owners read own profile" on public.profiles;
drop policy if exists "Owners insert own profile" on public.profiles;
drop policy if exists "Owners update own profile" on public.profiles;

-- A. Row-level policies:
--    1) Public (anon) can ONLY select active, paid (or demo) non-deactivated profiles.
create policy "Public read active paid profiles"
  on public.profiles
  for select
  to anon
  using (
    coalesce(is_active, true) = true
    and deactivated_at is null
    and (
      lower(coalesce(payment_status, '')) = 'paid'
      or coalesce(is_demo, false) = true
      or lower(username) in ('tapvinci', 'shuashushu', 'shua')
    )
  );

--    2) Authenticated users can ONLY select their own profile(s) (or admin).
create policy "Owners read own profile"
  on public.profiles
  for select
  to authenticated
  using (
    id = auth.uid()
    or owner_id = auth.uid()
    or public.is_current_user_admin()
  );

--    3) Authenticated users can insert ONLY their own profile row (id = auth.uid()).
--       Note: service_role (admin actions / claimCardForVerifiedUser) bypasses RLS.
create policy "Owners insert own profile"
  on public.profiles
  for insert
  to authenticated
  with check (
    id = auth.uid()
    and (owner_id is null or owner_id = auth.uid())
    and coalesce(is_admin, false) = false
  );

--    4) Authenticated users can update ONLY their own profile row (or admin).
create policy "Owners update own profile"
  on public.profiles
  for update
  to authenticated
  using (
    id = auth.uid()
    or owner_id = auth.uid()
    or public.is_current_user_admin()
  )
  with check (
    id = auth.uid()
    or owner_id = auth.uid()
    or public.is_current_user_admin()
  );

-- B. Column-level protection for `anon`:
--    Even on active/paid rows, `anon` cannot query email, payment_reference,
--    delivery_address, delivery_phone, receipt URLs, or is_admin directly.
--    (Next.js server components read via server-side client & strip sensitive fields.)
revoke all on table public.profiles from anon;
grant select (
  id,
  username,
  name,
  business,
  title,
  bio,
  about,
  hero_image,
  avatar_url,
  "photoFocus",
  phone,
  address,
  "mapsLink",
  accent_color,
  theme,
  "galleryTitle",
  "gallerySubtitle",
  gallery,
  socials,
  socials_visible,
  spotify_url,
  youtube_url,
  school,
  course,
  year_level,
  show_phone,
  show_email,
  show_address,
  show_school,
  show_year_level,
  show_course,
  show_bio,
  show_about,
  show_spotify,
  show_youtube,
  show_verified_badge,
  show_stats,
  show_views,
  taps,
  streak,
  views,
  gcash_qr_url,
  gcash_name,
  gcash_number,
  maya_qr_url,
  maya_name,
  maya_number,
  is_active,
  is_demo,
  payment_status,
  deactivated_at,
  created_at
) on public.profiles to anon;

-- Ensure authenticated owners can still read/insert/update their own rows via RLS.
grant select, insert, update on table public.profiles to authenticated;

-- ===========================================================================
-- 4. Tight RLS on public.reviews
-- ===========================================================================
alter table public.reviews enable row level security;

drop policy if exists "Public read" on public.reviews;
drop policy if exists "Public insert" on public.reviews;
drop policy if exists "Allow insert" on public.reviews;
drop policy if exists "Allow update" on public.reviews;
drop policy if exists "Allow delete" on public.reviews;
drop policy if exists "Enable read access for all users" on public.reviews;
drop policy if exists "Enable insert for all users" on public.reviews;
drop policy if exists "Enable update for all users" on public.reviews;
drop policy if exists "Enable delete for all users" on public.reviews;
drop policy if exists "Public read approved reviews" on public.reviews;

-- Only approved reviews are visible publicly.
-- Submissions go through POST /api/reviews (rate-limited + approved = false).
-- Moderation (approve/hide/delete) goes through Admin server actions (service_role).
create policy "Public read approved reviews"
  on public.reviews
  for select
  to anon, authenticated
  using (approved = true);

revoke insert, update, delete on table public.reviews from anon, authenticated;
grant select on table public.reviews to anon, authenticated;

-- ===========================================================================
-- 5. Ensure tap RPC is executable by service_role as well as anon/authenticated
-- ===========================================================================
do $$
begin
  if to_regprocedure('public.record_profile_tap(text)') is not null then
    grant execute on function public.record_profile_tap(text) to anon, authenticated, service_role;
  end if;
  if to_regprocedure('public.increment_view(text)') is not null then
    grant execute on function public.increment_view(text) to anon, authenticated, service_role;
  end if;
end $$;

-- ===========================================================================
-- 6. Storage Buckets: `payment-proofs` PRIVATE, `profile-images` PUBLIC
-- ===========================================================================
insert into storage.buckets (id, name, public)
values ('payment-proofs', 'payment-proofs', false)
on conflict (id) do update set public = false;

insert into storage.buckets (id, name, public)
values ('profile-images', 'profile-images', true)
on conflict (id) do update set public = true;

-- Storage RLS policies for payment-proofs (private bucket)
drop policy if exists "Authenticated upload payment proofs" on storage.objects;
drop policy if exists "Owners read own payment proofs" on storage.objects;

create policy "Authenticated upload payment proofs"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'payment-proofs'
    and owner = auth.uid()
  );

create policy "Owners read own payment proofs"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'payment-proofs'
    and owner = auth.uid()
  );

-- Refresh PostgREST schema cache
notify pgrst, 'reload schema';
