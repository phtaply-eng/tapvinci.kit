-- TapVinci Step D — Two-Way "Exchange Contact" Lead Capture & Owner Insights
-- Review carefully, then run manually in Supabase Dashboard -> SQL Editor.
-- Safe to re-run (idempotent). Preserves all existing RLS and profile data.

-- ===========================================================================
-- 1. Create public.contact_leads table
-- ===========================================================================
create table if not exists public.contact_leads (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  profile_username text not null,
  visitor_name text not null,
  visitor_phone text null,
  visitor_email text null,
  visitor_social text null,
  note text null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_contact_leads_profile_created
  on public.contact_leads (profile_id, created_at desc);

-- ===========================================================================
-- 2. Add show_exchange_contact toggle on public.profiles + anon column grant
-- ===========================================================================
alter table public.profiles
  add column if not exists show_exchange_contact boolean not null default true;

grant select (show_exchange_contact) on public.profiles to anon;

-- ===========================================================================
-- 3. Tight RLS on public.contact_leads (server-only inserts; owner read/write)
-- ===========================================================================
alter table public.contact_leads enable row level security;

revoke all on table public.contact_leads from anon;
grant select, update, delete on table public.contact_leads to authenticated;

drop policy if exists "Owners can view their own contact leads" on public.contact_leads;
create policy "Owners can view their own contact leads"
  on public.contact_leads
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = contact_leads.profile_id
        and (p.id = auth.uid() or p.owner_id = auth.uid())
    )
  );

drop policy if exists "Owners can update their own contact leads" on public.contact_leads;
create policy "Owners can update their own contact leads"
  on public.contact_leads
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = contact_leads.profile_id
        and (p.id = auth.uid() or p.owner_id = auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.profiles p
      where p.id = contact_leads.profile_id
        and (p.id = auth.uid() or p.owner_id = auth.uid())
    )
  );

drop policy if exists "Owners can delete their own contact leads" on public.contact_leads;
create policy "Owners can delete their own contact leads"
  on public.contact_leads
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = contact_leads.profile_id
        and (p.id = auth.uid() or p.owner_id = auth.uid())
    )
  );

-- Refresh PostgREST schema cache
notify pgrst, 'reload schema';
