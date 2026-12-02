-- SmartSpend — Phase 2 core schema
-- Run this whole file once in Supabase Dashboard → SQL Editor → New query → Run.
-- It is idempotent: running it again is safe.

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  currency text not null default 'INR',
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  -- NULL user_id = built-in default category visible to everyone
  user_id uuid references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 40),
  type text not null check (type in ('income', 'expense')),
  icon text not null default 'tag',
  color text not null default '#64748b' check (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now()
);

create unique index if not exists categories_unique_name_per_owner
  on public.categories (
    coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid),
    lower(name),
    type
  );

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id uuid references public.categories (id) on delete set null,
  type text not null check (type in ('income', 'expense')),
  -- NUMERIC, never FLOAT, for money
  amount numeric(12, 2) not null check (amount > 0),
  date date not null default current_date,
  note text check (note is null or char_length(note) <= 200),
  payment_method text not null default 'UPI'
    check (payment_method in ('UPI', 'Cash', 'Card', 'Bank')),
  is_recurring boolean not null default false,
  recurrence text check (recurrence is null or recurrence in ('weekly', 'monthly')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recurrence_requires_flag check (
    (is_recurring and recurrence is not null) or (not is_recurring and recurrence is null)
  )
);

create index if not exists transactions_user_date_idx
  on public.transactions (user_id, date desc, created_at desc);
create index if not exists transactions_category_idx
  on public.transactions (category_id);
create index if not exists categories_user_idx
  on public.categories (user_id);

-- ---------------------------------------------------------------------------
-- 2. Triggers
-- ---------------------------------------------------------------------------

-- Auto-create a profile row whenever someone signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill profiles for users who signed up before this migration
insert into public.profiles (id, full_name)
select u.id, u.raw_user_meta_data ->> 'full_name'
from auth.users u
on conflict (id) do nothing;

-- Keep transactions.updated_at fresh
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists transactions_set_updated_at on public.transactions;
create trigger transactions_set_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Row Level Security — every user can only ever touch their own rows
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;

-- profiles
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- categories: read defaults + own; write only own
drop policy if exists "categories_select_default_or_own" on public.categories;
create policy "categories_select_default_or_own" on public.categories
  for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));

drop policy if exists "categories_insert_own" on public.categories;
create policy "categories_insert_own" on public.categories
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "categories_update_own" on public.categories;
create policy "categories_update_own" on public.categories
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "categories_delete_own" on public.categories;
create policy "categories_delete_own" on public.categories
  for delete to authenticated using (user_id = (select auth.uid()));

-- transactions: full CRUD on own rows, and the category must be a default or your own
drop policy if exists "transactions_select_own" on public.transactions;
create policy "transactions_select_own" on public.transactions
  for select to authenticated using (user_id = (select auth.uid()));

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
  );

drop policy if exists "transactions_delete_own" on public.transactions;
create policy "transactions_delete_own" on public.transactions
  for delete to authenticated using (user_id = (select auth.uid()));

-- Explicit API grants (RLS above still decides which rows are visible)
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.categories to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Seed default categories for Indian college students
-- ---------------------------------------------------------------------------

insert into public.categories (name, type, icon, color)
select v.name, v.type, v.icon, v.color
from (
  values
    ('Food & Mess',        'expense', 'utensils',       '#f97316'),
    ('Canteen & Snacks',   'expense', 'coffee',         '#f59e0b'),
    ('Travel',             'expense', 'bus',            '#3b82f6'),
    ('Hostel & Rent',      'expense', 'house',          '#8b5cf6'),
    ('Academics',          'expense', 'book-open',      '#0ea5e9'),
    ('Society & Fees',     'expense', 'users',          '#a855f7'),
    ('Entertainment',      'expense', 'film',           '#ec4899'),
    ('Shopping',           'expense', 'shopping-bag',   '#14b8a6'),
    ('Subscriptions',      'expense', 'tv',             '#6366f1'),
    ('Recharge & Bills',   'expense', 'smartphone',     '#64748b'),
    ('Health',             'expense', 'heart-pulse',    '#ef4444'),
    ('Other Expense',      'expense', 'tag',            '#94a3b8'),
    ('Pocket Money',       'income',  'wallet',         '#10b981'),
    ('Stipend & Internship','income', 'briefcase',      '#22c55e'),
    ('Freelance',          'income',  'laptop',         '#059669'),
    ('Scholarship',        'income',  'graduation-cap', '#16a34a'),
    ('Other Income',       'income',  'circle-plus',    '#84cc16')
) as v (name, type, icon, color)
where not exists (
  select 1 from public.categories c
  where c.user_id is null and lower(c.name) = lower(v.name) and c.type = v.type
);
