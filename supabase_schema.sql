-- ==============================================================================
-- Personal Expense Tracker Schema (Tejas)
-- Run this in your Supabase Dashboard: SQL Editor -> New Query -> Run
-- ==============================================================================

create extension if not exists "uuid-ossp";

-- 1. Profiles (Strictly Tejas)
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text unique not null,
  name text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Safely add name column if table already existed from another project
alter table public.profiles add column if not exists name text;

-- 2. Monthly Incomes
create table if not exists public.monthly_incomes (
  id uuid default uuid_generate_v4() primary key,
  month text not null, -- Format: YYYY-MM
  user_name text not null,
  income numeric(12, 2) not null default 0.00 check (income >= 0),
  unique (month, user_name)
);

-- 3. Monthly Allocations / Categories
create table if not exists public.allocations (
  id uuid default uuid_generate_v4() primary key,
  month text not null, -- Format: YYYY-MM
  user_name text not null,
  category text not null,
  planned_amount numeric(12, 2) not null default 0.00 check (planned_amount >= 0),
  nature text not null default 'expense' check (nature in ('expense', 'investment', 'savings')),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 4. Simple Transactions
create table if not exists public.simple_transactions (
  id text primary key,
  date date not null default current_date,
  description text not null,
  category text not null,
  amount numeric(12, 2) not null check (amount >= 0),
  user_name text not null,
  account text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Backward-compatible column addition for existing deployments
alter table public.simple_transactions add column if not exists account text;

-- 5. Paychecks (Bi-weekly Thursday paydays & variable amounts)
create table if not exists public.paychecks (
  id text primary key,
  month text not null, -- Format: YYYY-MM
  user_name text not null,
  date date not null,
  label text not null,
  amount numeric(12, 2) not null default 0.00 check (amount >= 0),
  account text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Backward-compatible column addition for existing deployments
alter table public.paychecks add column if not exists account text;

-- Enable Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.monthly_incomes enable row level security;
alter table public.allocations enable row level security;
alter table public.simple_transactions enable row level security;
alter table public.paychecks enable row level security;

-- Policies: Authenticated Tejas can access personal financial records
drop policy if exists "Allow authenticated read profiles" on public.profiles;
create policy "Allow authenticated read profiles" on public.profiles
  for select to authenticated using (true);

drop policy if exists "Allow authenticated insert profiles" on public.profiles;
create policy "Allow authenticated insert profiles" on public.profiles
  for insert to authenticated with check (true);

drop policy if exists "Allow authenticated update profiles" on public.profiles;
create policy "Allow authenticated update profiles" on public.profiles
  for update to authenticated using (true);

drop policy if exists "Allow authenticated all on monthly_incomes" on public.monthly_incomes;
create policy "Allow authenticated all on monthly_incomes" on public.monthly_incomes
  for all to authenticated using (true) with check (true);

drop policy if exists "Allow authenticated all on allocations" on public.allocations;
create policy "Allow authenticated all on allocations" on public.allocations
  for all to authenticated using (true) with check (true);

drop policy if exists "Allow authenticated all on simple_transactions" on public.simple_transactions;
create policy "Allow authenticated all on simple_transactions" on public.simple_transactions
  for all to authenticated using (true) with check (true);

drop policy if exists "Allow authenticated all on paychecks" on public.paychecks;
create policy "Allow authenticated all on paychecks" on public.paychecks
  for all to authenticated using (true) with check (true);

-- Auto create/update profile on auth signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, name)
  values (
    new.id,
    new.email,
    'Tejas'
  )
  on conflict (id) do update set
    email = excluded.email,
    name = excluded.name;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Auto-confirm all unconfirmed users immediately (fixes "Email not confirmed yet" error)
update auth.users
set email_confirmed_at = now()
where email_confirmed_at is null;

-- Auto-confirm any new user upon signup so email verification is never required
create or replace function public.auto_confirm_user()
returns trigger as $$
begin
  new.email_confirmed_at := coalesce(new.email_confirmed_at, now());
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_confirm on auth.users;
create trigger on_auth_user_confirm
  before insert on auth.users
  for each row execute procedure public.auto_confirm_user();
