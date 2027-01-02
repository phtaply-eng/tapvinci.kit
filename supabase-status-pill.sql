-- TapVinci Step C — Owner-Editable Live Availability Status Pill on /[username]
-- Review carefully, then run manually in Supabase Dashboard -> SQL Editor.
-- Safe to re-run (idempotent). Preserves all existing RLS and profile data.

-- ===========================================================================
-- 1. Add status_text, status_tone, and show_status columns to public.profiles
-- ===========================================================================
alter table public.profiles
  add column if not exists status_text text null,
  add column if not exists status_tone text null default 'green',
  add column if not exists show_status boolean not null default true;

-- ===========================================================================
-- 2. Column-level `anon` SELECT grant for public /[username] fallback queries
-- ===========================================================================
grant select (status_text, status_tone, show_status) on public.profiles to anon;

-- Refresh PostgREST schema cache
notify pgrst, 'reload schema';
