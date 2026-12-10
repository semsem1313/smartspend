-- SmartSpend — Phase 4: Monthly Category Budget Planner & Threshold Alerts
-- Run this whole file once in Supabase Dashboard → SQL Editor → New query → Run.
-- Safe to run multiple times (idempotent); preserves all existing tables and data.

-- ---------------------------------------------------------------------------
-- 1. Category Budgets Table
-- ---------------------------------------------------------------------------

create table if not exists public.category_budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete cascade,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  amount numeric(12, 2) not null check (amount > 0),
  alert_threshold_pct integer not null default 80 check (alert_threshold_pct between 50 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists category_budgets_user_cat_month_idx
  on public.category_budgets (user_id, category_id, month);

create index if not exists category_budgets_user_month_idx
  on public.category_budgets (user_id, month desc);

drop trigger if exists category_budgets_set_updated_at on public.category_budgets;
create trigger category_budgets_set_updated_at
  before update on public.category_budgets
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Row Level Security for category_budgets
-- ---------------------------------------------------------------------------

alter table public.category_budgets enable row level security;

drop policy if exists "category_budgets_select_own" on public.category_budgets;
create policy "category_budgets_select_own" on public.category_budgets
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "category_budgets_insert_own" on public.category_budgets;
create policy "category_budgets_insert_own" on public.category_budgets
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "category_budgets_update_own" on public.category_budgets;
create policy "category_budgets_update_own" on public.category_budgets
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "category_budgets_delete_own" on public.category_budgets;
create policy "category_budgets_delete_own" on public.category_budgets
  for delete to authenticated using (user_id = (select auth.uid()));

grant select, insert, update, delete on public.category_budgets to authenticated;
