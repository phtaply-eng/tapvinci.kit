-- TapVinci Feature 2 — Mini-CRM Lead Pipeline & Up to 4 Custom CTA Buttons
-- Review carefully, then run manually in Supabase Dashboard -> SQL Editor.
-- Safe to re-run (idempotent). Preserves all existing RLS and profile data.

-- ===========================================================================
-- 1. Upgrade public.contact_leads for CRM pipeline tracking
-- ===========================================================================
alter table public.contact_leads
  add column if not exists lead_status text not null default 'new',
  add column if not exists owner_note text null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'contact_leads_status_check'
  ) then
    alter table public.contact_leads
      add constraint contact_leads_status_check
      check (lead_status in ('new', 'contacted', 'won'));
  end if;
end $$;

-- ===========================================================================
-- 2. Add custom_links JSONB array on public.profiles + anon column grant
-- ===========================================================================
alter table public.profiles
  add column if not exists custom_links jsonb not null default '[]'::jsonb;

grant select (custom_links) on public.profiles to anon;

-- Refresh PostgREST schema cache
notify pgrst, 'reload schema';
