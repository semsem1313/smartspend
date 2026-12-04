-- SmartSpend — Bank & Wallet Hub (Mandatory Primary Bank Account)
-- Run this whole file once in Supabase Dashboard → SQL Editor → New query → Run.
-- Safe to run multiple times (idempotent); preserves all existing transactions, wallets, and wallet_entries.

-- ---------------------------------------------------------------------------
-- 1. Primary Bank Accounts Table
-- ---------------------------------------------------------------------------

create table if not exists public.bank_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  initial_balance numeric(12, 2) not null default 0 check (initial_balance >= 0),
  is_primary boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists bank_accounts_one_primary_per_user
  on public.bank_accounts (user_id)
  where is_primary = true;

create index if not exists bank_accounts_user_idx
  on public.bank_accounts (user_id, created_at desc);

drop trigger if exists bank_accounts_set_updated_at on public.bank_accounts;
create trigger bank_accounts_set_updated_at
  before update on public.bank_accounts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Row Level Security for bank_accounts
-- ---------------------------------------------------------------------------

alter table public.bank_accounts enable row level security;

drop policy if exists "bank_accounts_select_own" on public.bank_accounts;
create policy "bank_accounts_select_own" on public.bank_accounts
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "bank_accounts_insert_own" on public.bank_accounts;
create policy "bank_accounts_insert_own" on public.bank_accounts
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "bank_accounts_update_own" on public.bank_accounts;
create policy "bank_accounts_update_own" on public.bank_accounts
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "bank_accounts_delete_own" on public.bank_accounts;
create policy "bank_accounts_delete_own" on public.bank_accounts
  for delete to authenticated using (user_id = (select auth.uid()));

grant select, insert, update, delete on public.bank_accounts to authenticated;
