-- SmartSpend — Phase 2B: Spending Wallets & Source-Aware Transactions
-- Run this whole file once in Supabase Dashboard → SQL Editor → New query → Run.
-- Safe to run multiple times (idempotent).

-- ---------------------------------------------------------------------------
-- 1. Wallets & Wallet Allocation / Transfer Ledger
-- ---------------------------------------------------------------------------

create table if not exists public.wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 40),
  description text check (description is null or char_length(description) <= 160),
  budget_period text not null default 'weekly'
    check (budget_period in ('weekly', 'monthly', 'custom')),
  period_days integer check (period_days is null or period_days between 1 and 365),
  period_start_date date not null default current_date,
  spending_limit numeric(12, 2) not null check (spending_limit > 0),
  target_balance numeric(12, 2) check (target_balance is null or target_balance >= 0),
  rollover_policy text not null default 'carry_full'
    check (rollover_policy in ('reset', 'carry_full', 'carry_partial')),
  rollover_percent integer not null default 100
    check (rollover_percent between 0 and 100),
  color text not null default '#10b981' check (color ~ '^#[0-9a-fA-F]{6}$'),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint wallets_custom_period_days check (
    (budget_period = 'custom' and period_days is not null)
    or (budget_period in ('weekly', 'monthly'))
  )
);

create unique index if not exists wallets_unique_active_name
  on public.wallets (user_id, lower(name))
  where archived_at is null;

create index if not exists wallets_user_idx
  on public.wallets (user_id, archived_at, created_at desc);

drop trigger if exists wallets_set_updated_at on public.wallets;
create trigger wallets_set_updated_at
  before update on public.wallets
  for each row execute function public.set_updated_at();

create table if not exists public.wallet_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  wallet_id uuid not null references public.wallets (id) on delete cascade,
  -- allocation = bank -> wallet transfer (NOT an expense)
  -- withdrawal = wallet -> bank return (NOT income)
  -- adjustment = manual reconciliation (+/-)
  entry_type text not null check (entry_type in ('allocation', 'withdrawal', 'adjustment')),
  amount numeric(12, 2) not null check (amount <> 0),
  date date not null default current_date,
  note text check (note is null or char_length(note) <= 200),
  created_at timestamptz not null default now(),
  constraint wallet_entries_positive_transfers check (
    entry_type = 'adjustment' or amount > 0
  )
);

create index if not exists wallet_entries_user_wallet_idx
  on public.wallet_entries (user_id, wallet_id, date desc, created_at desc);

-- ---------------------------------------------------------------------------
-- 2. Extend public.transactions for Refunds & Spending Source Tracking
-- ---------------------------------------------------------------------------

alter table public.transactions
  drop constraint if exists transactions_type_check;

alter table public.transactions
  add constraint transactions_type_check
  check (type in ('income', 'expense', 'refund'));

alter table public.transactions
  add column if not exists spending_source text not null default 'bank'
    check (spending_source in ('bank', 'wallet'));

alter table public.transactions
  add column if not exists wallet_id uuid references public.wallets (id) on delete set null;

alter table public.transactions
  drop constraint if exists transactions_source_wallet_consistency;

alter table public.transactions
  add constraint transactions_source_wallet_consistency
  check (
    (spending_source = 'bank' and wallet_id is null)
    or (spending_source = 'wallet')
  );

create index if not exists transactions_user_source_idx
  on public.transactions (user_id, spending_source, wallet_id, date desc);

-- ---------------------------------------------------------------------------
-- 3. Row Level Security for wallets, wallet_entries & transactions
-- ---------------------------------------------------------------------------

alter table public.wallets enable row level security;
alter table public.wallet_entries enable row level security;

drop policy if exists "wallets_select_own" on public.wallets;
create policy "wallets_select_own" on public.wallets
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "wallets_insert_own" on public.wallets;
create policy "wallets_insert_own" on public.wallets
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "wallets_update_own" on public.wallets;
create policy "wallets_update_own" on public.wallets
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "wallets_delete_own" on public.wallets;
create policy "wallets_delete_own" on public.wallets
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "wallet_entries_select_own" on public.wallet_entries;
create policy "wallet_entries_select_own" on public.wallet_entries
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "wallet_entries_insert_own" on public.wallet_entries;
create policy "wallet_entries_insert_own" on public.wallet_entries
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.wallets w
      where w.id = wallet_id and w.user_id = (select auth.uid())
    )
  );

drop policy if exists "wallet_entries_delete_own" on public.wallet_entries;
create policy "wallet_entries_delete_own" on public.wallet_entries
  for delete to authenticated using (user_id = (select auth.uid()));

-- Ensure a user can only link transactions to their own wallets
drop policy if exists "transactions_insert_own" on public.transactions;
create policy "transactions_insert_own" on public.transactions
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      category_id is null
      or exists (
        select 1 from public.categories c
        where c.id = category_id
          and (c.user_id is null or c.user_id = (select auth.uid()))
      )
    )
    and (
      wallet_id is null
      or exists (
        select 1 from public.wallets w
        where w.id = wallet_id and w.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "transactions_update_own" on public.transactions;
create policy "transactions_update_own" on public.transactions
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (
      category_id is null
      or exists (
        select 1 from public.categories c
        where c.id = category_id
          and (c.user_id is null or c.user_id = (select auth.uid()))
      )
    )
    and (
      wallet_id is null
      or exists (
        select 1 from public.wallets w
        where w.id = wallet_id and w.user_id = (select auth.uid())
      )
    )
  );

grant select, insert, update, delete on public.wallets to authenticated;
grant select, insert, delete on public.wallet_entries to authenticated;
