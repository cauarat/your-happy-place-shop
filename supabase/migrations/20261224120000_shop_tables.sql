-- Villaoro: the tables the shop's code already uses, with row-level security.
--
-- The live project had none of them, so checkout failed at "save order" and
-- the suggestion form and admin product edits had nowhere to go. Run this once
-- in Supabase → SQL Editor (or `npx supabase db push`). It is safe to re-run.

create extension if not exists pgcrypto with schema extensions;

-- Who runs the shop. Same rule as src/lib/auth.ts: app_metadata.role = 'admin'
-- (only the dashboard or service role can set it), or an address whose SHA-256
-- is listed here, so the owner's email is not written out in plain text.
create or replace function public.is_shop_admin()
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin'
      or encode(extensions.digest(lower(coalesce(auth.jwt() ->> 'email', '')), 'sha256'), 'hex')
         = any (array['fa32f97c897c79bce14563ab8ec76111b58c40a4acddeea2d0415cb760ddd98d']);
$$;

revoke all on function public.is_shop_admin() from public;
grant execute on function public.is_shop_admin() to anon, authenticated;

-- ─── Orders ──────────────────────────────────────────────────────────────────
create table if not exists public.orders (
  id text primary key,
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  status text not null default 'Pending'
    check (status in ('Pending', 'Paid', 'Processing', 'Shipped', 'Delivered', 'Cancelled')),
  total numeric not null default 0,
  items jsonb not null default '[]'::jsonb,
  customer_info jsonb not null default '{}'::jsonb
);

alter table public.orders enable row level security;
grant select, insert, update, delete on public.orders to authenticated;

-- A signed-in shopper can only create their own order, and only as Pending:
-- nobody can mark an order Paid from the browser. That is done by the admin,
-- or by the stripe-webhook function with the service role (which bypasses RLS).
drop policy if exists "shoppers create their own pending orders" on public.orders;
create policy "shoppers create their own pending orders" on public.orders
  for insert to authenticated
  with check (user_id = auth.uid() and status = 'Pending');

drop policy if exists "shoppers read their own orders, admin reads all" on public.orders;
create policy "shoppers read their own orders, admin reads all" on public.orders
  for select to authenticated
  using (user_id = auth.uid() or public.is_shop_admin());

drop policy if exists "admin updates orders" on public.orders;
create policy "admin updates orders" on public.orders
  for update to authenticated
  using (public.is_shop_admin())
  with check (public.is_shop_admin());

drop policy if exists "admin deletes orders" on public.orders;
create policy "admin deletes orders" on public.orders
  for delete to authenticated
  using (public.is_shop_admin());

-- ─── Customer suggestions ────────────────────────────────────────────────────
create table if not exists public.customer_suggestions (
  id text primary key,
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  type text,
  product_name text,
  product_brand text,
  message text,
  email text,
  search_query text
);

alter table public.customer_suggestions enable row level security;
grant select, insert, update, delete on public.customer_suggestions to authenticated;

drop policy if exists "signed-in shoppers send suggestions" on public.customer_suggestions;
create policy "signed-in shoppers send suggestions" on public.customer_suggestions
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "admin manages suggestions" on public.customer_suggestions;
create policy "admin manages suggestions" on public.customer_suggestions
  for all to authenticated
  using (public.is_shop_admin())
  with check (public.is_shop_admin());

-- ─── Product edits made in the admin ─────────────────────────────────────────
-- The catalogue ships with the app; each row here replaces (or, with deleted,
-- hides) one product for every visitor. See syncProductsFromServer in store.ts.
create table if not exists public.product_overrides (
  id text primary key,
  data jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.product_overrides enable row level security;
grant select on public.product_overrides to anon, authenticated;
grant insert, update, delete on public.product_overrides to authenticated;

drop policy if exists "everyone reads the catalogue" on public.product_overrides;
create policy "everyone reads the catalogue" on public.product_overrides
  for select to anon, authenticated
  using (true);

drop policy if exists "admin edits the catalogue" on public.product_overrides;
create policy "admin edits the catalogue" on public.product_overrides
  for all to authenticated
  using (public.is_shop_admin())
  with check (public.is_shop_admin());
