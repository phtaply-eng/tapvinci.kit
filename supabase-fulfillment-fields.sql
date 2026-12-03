-- TapVinci — optional shipping courier & tracking number fields for order fulfillment.
-- Run once in Supabase -> SQL Editor. Safe to re-run.

alter table public.profiles
  add column if not exists courier text,
  add column if not exists tracking_number text;

notify pgrst, 'reload schema';

select column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name = 'profiles'
  and column_name in ('courier', 'tracking_number')
order by column_name;
