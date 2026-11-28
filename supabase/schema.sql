-- ============================================================================
-- HISABBOOK AI — Production PostgreSQL / Supabase Cloud Migration Schema (v3)
-- ============================================================================
-- Every table mirrors the normalized IndexedDB v3 stores and TypeScript entity
-- models in `src/core/adapters/supabaseAdapter.ts` (camelCase <-> snake_case).
-- Safe to run on a fresh Supabase project to enable multi-device cloud sync,
-- Supabase Auth, and Family Account RLS policies.
-- ============================================================================

create extension if not exists "pgcrypto";

-- Automatic updated_at trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 1. Households (Family Accounts / Multi-Tenant Scope)
create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'My Family Ledger',
  owner_user_id uuid references auth.users(id) on delete set null,
  plan_tier text not null default 'free' check (plan_tier in ('free', 'family_pro', 'business')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 2. Family Members & RBAC
create table if not exists public.family_members (
  id text primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  name text not null,
  role text not null default 'Member' check (role in ('Admin', 'Member', 'Viewer')),
  email text not null default '',
  color text not null default '#0F766E',
  can_view_all boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);
create index if not exists idx_family_members_household on public.family_members(household_id);

-- 3. Categories
create table if not exists public.categories (
  id text primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  icon text not null default 'Package',
  color text not null default '#0F766E',
  monthly_budget numeric(14,2) not null default 0 check (monthly_budget >= 0),
  is_default boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);
create index if not exists idx_categories_household on public.categories(household_id);

-- 4. Bill Attachments (OCR Source Images / PDFs)
create table if not exists public.bill_attachments (
  id text primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  file_name text not null,
  mime_type text not null,
  storage_path text,
  size_bytes bigint not null default 0,
  uploaded_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 5. Expenses
create table if not exists public.expenses (
  id text primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  title text not null,
  amount numeric(14,2) not null check (amount > 0),
  category_id text not null references public.categories(id),
  date date not null,
  payment_method text not null default 'UPI',
  notes text not null default '',
  family_member_id text references public.family_members(id) on delete set null,
  bill_number text,
  attachment_id text references public.bill_attachments(id) on delete set null,
  recurring_rule_id text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);
create index if not exists idx_expenses_household_date on public.expenses(household_id, date desc);
create index if not exists idx_expenses_category on public.expenses(category_id);
create index if not exists idx_expenses_member on public.expenses(family_member_id);

-- 6. Incomes
create table if not exists public.incomes (
  id text primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  title text not null,
  amount numeric(14,2) not null check (amount > 0),
  category text not null default 'Other Income',
  date date not null,
  payment_method text not null default 'Bank Transfer',
  notes text not null default '',
  family_member_id text references public.family_members(id) on delete set null,
  recurring_rule_id text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);
create index if not exists idx_incomes_household_date on public.incomes(household_id, date desc);

-- 7. Recurring Rules
create table if not exists public.recurring_rules (
  id text primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  type text not null check (type in ('expense', 'income')),
  title text not null,
  amount numeric(14,2) not null check (amount > 0),
  category_id text not null,
  payment_method text not null default 'UPI',
  frequency text not null check (frequency in ('daily', 'weekly', 'monthly', 'quarterly', 'yearly')),
  next_due_date date not null,
  family_member_id text,
  notes text not null default '',
  active boolean not null default true,
  last_posted_date date,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);
create index if not exists idx_recurring_household_due on public.recurring_rules(household_id, next_due_date);

-- 8. Bill Reminders
create table if not exists public.bill_reminders (
  id text primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  title text not null,
  bill_type text not null,
  category_id text not null,
  amount numeric(14,2) not null check (amount >= 0),
  due_date date not null,
  notify_days_before integer not null default 3,
  recurring_monthly boolean not null default true,
  paid boolean not null default false,
  paid_date date,
  notes text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);
create index if not exists idx_reminders_household_due on public.bill_reminders(household_id, due_date);

-- 9. Budgets & Settings (Per Household)
create table if not exists public.budgets (
  id text primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  monthly_overall numeric(14,2) not null default 0,
  weekly_overall numeric(14,2) not null default 0,
  custom_period jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.user_settings (
  id text primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  profile_name text not null default 'Household Admin',
  profile_email text not null default '',
  family_group_name text not null default 'My Family Ledger',
  currency text not null default 'INR',
  language text not null default 'Hinglish',
  theme text not null default 'light',
  budget_alerts_enabled boolean not null default true,
  bill_reminders_enabled boolean not null default true,
  recurring_alerts_enabled boolean not null default true,
  updated_at timestamptz not null default timezone('utc', now())
);

-- 10. Subscriptions (Ready for Future Billing Integration)
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  plan_tier text not null default 'free' check (plan_tier in ('free', 'family_pro', 'business')),
  status text not null default 'active' check (status in ('active', 'trialing', 'past_due', 'canceled')),
  provider text,
  provider_subscription_id text,
  current_period_end timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- Row-Level Security (RLS) Enablement
alter table public.households enable row level security;
alter table public.family_members enable row level security;
alter table public.categories enable row level security;
alter table public.bill_attachments enable row level security;
alter table public.expenses enable row level security;
alter table public.incomes enable row level security;
alter table public.recurring_rules enable row level security;
alter table public.bill_reminders enable row level security;
alter table public.budgets enable row level security;
alter table public.user_settings enable row level security;
alter table public.subscriptions enable row level security;

-- Helper membership check for RLS policies
create or replace function public.is_household_member(target_household uuid)
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1 from public.family_members fm
    where fm.household_id = target_household
      and fm.user_id = auth.uid()
      and fm.deleted_at is null
  ) or exists (
    select 1 from public.households h
    where h.id = target_household
      and h.owner_user_id = auth.uid()
  );
$$;

-- Example Household-Scoped RLS Policies (Expenses & Incomes)
create policy "Household members can access expenses"
  on public.expenses for all
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "Household members can access incomes"
  on public.incomes for all
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "Household members can access categories"
  on public.categories for all
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));
