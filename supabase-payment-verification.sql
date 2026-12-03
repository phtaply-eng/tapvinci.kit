-- TapVinci — manual GCash / Maya payment verification fields.
-- Run once in Supabase -> SQL Editor. Safe to re-run.

alter table public.profiles
  add column if not exists plan_amount numeric(10, 2),
  add column if not exists payment_reference text,
  add column if not exists payment_receipt_url text,
  add column if not exists payment_submitted_at timestamptz,
  add column if not exists payment_note text,
  add column if not exists delivery_name text,
  add column if not exists delivery_phone text,
  add column if not exists delivery_address text,
  add column if not exists delivery_courier text,
  add column if not exists delivery_note text;

-- Allow 'unpaid' alongside 'pending', 'paid', and 'failed'.
alter table public.profiles drop constraint if exists profiles_payment_status_check;
alter table public.profiles
  add constraint profiles_payment_status_check
  check (payment_status is null or payment_status in ('unpaid', 'pending', 'paid', 'failed')) not valid;

notify pgrst, 'reload schema';

select column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name = 'profiles'
  and column_name in (
    'plan_amount',
    'payment_method',
    'payment_status',
    'payment_reference',
    'payment_receipt_url',
    'payment_submitted_at',
    'payment_note',
    'delivery_name',
    'delivery_phone',
    'delivery_address',
    'delivery_courier',
    'delivery_note'
  )
order by column_name;
