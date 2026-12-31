-- TapVinci Step 3 — Admin-Controlled Per-Profile 5-Star Reviews
-- Review carefully, then run manually in Supabase Dashboard -> SQL Editor.
-- Safe to re-run (idempotent). Preserves existing site-wide /reviews rows and tight Phase 1 RLS.

-- ===========================================================================
-- 1. Add per-profile review ownership columns + visibility flag
-- ===========================================================================
alter table public.reviews
  add column if not exists profile_id uuid null references public.profiles(id) on delete cascade,
  add column if not exists profile_username text null;

alter table public.reviews
  alter column approved set default false;

create index if not exists idx_reviews_profile_username_approved
  on public.reviews (lower(profile_username), approved, created_at desc);

create index if not exists idx_reviews_profile_id_approved
  on public.reviews (profile_id, approved, created_at desc);

-- Admin-controlled toggle per user profile card (defaults to true).
alter table public.profiles
  add column if not exists show_reviews boolean not null default true;

-- ===========================================================================
-- 2. Column-level `anon` SELECT grant for public /[username] fallback queries
-- ===========================================================================
grant select (show_reviews) on public.profiles to anon;

-- ===========================================================================
-- 3. Preserve strict RLS on public.reviews
--    - Visitors submit via rate-limited POST /api/reviews (always approved = false).
--    - Only approved = true rows are readable publicly.
--    - All approve/hide/delete/add moderation happens via Admin server actions.
-- ===========================================================================
alter table public.reviews enable row level security;

drop policy if exists "Public read approved reviews" on public.reviews;

create policy "Public read approved reviews"
  on public.reviews
  for select
  to anon, authenticated
  using (approved = true);

revoke insert, update, delete on table public.reviews from anon, authenticated;
grant select on table public.reviews to anon, authenticated;

-- Refresh PostgREST schema cache
notify pgrst, 'reload schema';
