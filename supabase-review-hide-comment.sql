-- TapVinci Step 5 — Hide Comment (Keep Stars) for User Profile Reviews
-- Review carefully, then run manually in Supabase Dashboard -> SQL Editor.
-- Safe to re-run (idempotent). Preserves all existing RLS and review data.

-- ===========================================================================
-- 1. Individual review flag: hide comment text while keeping star rating visible
-- ===========================================================================
alter table public.reviews
  add column if not exists hide_comment boolean not null default false;

-- ===========================================================================
-- 2. Profile-wide admin toggle: hide all review comments on /[username]
--    while keeping the star rating summary, count, and star-only cards visible
-- ===========================================================================
alter table public.profiles
  add column if not exists show_review_comments boolean not null default true;

-- ===========================================================================
-- 3. Column-level `anon` SELECT grant for public /[username] fallback queries
-- ===========================================================================
grant select (show_review_comments) on public.profiles to anon;

-- Refresh PostgREST schema cache
notify pgrst, 'reload schema';
