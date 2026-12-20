-- Accuracy foundation: purchase date, bank-category confidence, and per-merchant label rules.
alter table public.transactions add column if not exists authorized_date date;
alter table public.transactions add column if not exists datetime timestamptz;
alter table public.transactions add column if not exists pfc_confidence text;

-- "Always label this merchant as X". One row per user per cleaned merchant name.
create table if not exists public.merchant_rules (
  user_id      uuid not null references auth.users (id) on delete cascade,
  merchant_key text not null,
  label        text not null,
  updated_at   timestamptz not null default now(),
  primary key (user_id, merchant_key)
);
alter table public.merchant_rules enable row level security;

drop policy if exists "merchant_rules_select_own" on public.merchant_rules;
create policy "merchant_rules_select_own" on public.merchant_rules
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "merchant_rules_insert_own" on public.merchant_rules;
create policy "merchant_rules_insert_own" on public.merchant_rules
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "merchant_rules_update_own" on public.merchant_rules;
create policy "merchant_rules_update_own" on public.merchant_rules
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "merchant_rules_delete_own" on public.merchant_rules;
create policy "merchant_rules_delete_own" on public.merchant_rules
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Force a full re-pull on the next sync so existing rows gain the new columns.
-- The upsert on transaction_id is idempotent.
update public.plaid_items set cursor = null;
