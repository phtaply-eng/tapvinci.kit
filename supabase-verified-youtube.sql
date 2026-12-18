-- TapVinci — Verified Blue Check badge & YouTube music player fields.
-- Run once in Supabase -> SQL Editor. Safe to re-run.

alter table public.profiles
  add column if not exists show_verified_badge boolean not null default true,
  add column if not exists youtube_url text,
  add column if not exists show_youtube boolean not null default true;

notify pgrst, 'reload schema';

select column_name, data_type, column_default, is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name = 'profiles'
  and column_name in (
    'show_verified_badge',
    'youtube_url',
    'show_youtube'
  )
order by column_name;
