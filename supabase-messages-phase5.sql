-- TapVinci Phase 5 — Unified Inbox (Messenger / Instagram) Messages Table
-- Review this file carefully, then run it manually in Supabase -> SQL Editor.
-- Safe to re-run (idempotent).

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  platform text not null default 'facebook' check (platform in ('facebook', 'instagram')),
  sender_psid text not null,
  sender_name text,
  message_text text not null,
  direction text not null check (direction in ('in', 'out')),
  created_at timestamptz not null default now(),
  tapvinci_username text,
  is_read boolean not null default false
);

create index if not exists messages_sender_psid_created_at_idx
  on public.messages (sender_psid, created_at desc);

create index if not exists messages_unread_idx
  on public.messages (is_read, direction)
  where direction = 'in' and is_read = false;

-- Strict RLS: customer DMs are never exposed to anon or normal authenticated users.
-- All reads/writes happen server-side through service_role routes and Admin actions.
alter table public.messages enable row level security;
revoke all on table public.messages from public, anon, authenticated;

drop policy if exists "Admins full access to messages" on public.messages;
do $$
begin
  if to_regprocedure('public.is_current_user_admin()') is not null then
    execute $pol$
      create policy "Admins full access to messages"
        on public.messages
        for all
        to authenticated
        using (public.is_current_user_admin())
        with check (public.is_current_user_admin())
    $pol$;
  end if;
end $$;

notify pgrst, 'reload schema';
