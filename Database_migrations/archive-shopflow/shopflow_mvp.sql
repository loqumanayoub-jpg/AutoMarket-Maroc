-- ShopFlow Maroc MVP: multi-shop retail schema and isolation policies.

create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles add column if not exists shop_id uuid references public.shops(id) on delete restrict;
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 160),
  category text not null check (length(btrim(category)) between 1 and 80),
  emoji text not null default '📦' check (length(emoji) between 1 and 16),
  stock_qty integer not null default 0 check (stock_qty >= 0),
  min_stock integer not null default 5 check (min_stock >= 0),
  purchase_price numeric(12,2) not null default 0 check (purchase_price >= 0),
  selling_price numeric(12,2) not null default 0 check (selling_price >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (shop_id, name)
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 160),
  phone text not null check (length(btrim(phone)) between 3 and 40),
  email text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 160),
  phone text,
  email text,
  address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  payment_method text not null default 'cash' check (payment_method in ('cash', 'card', 'tpe', 'credit')),
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  total numeric(12,2) not null default 0 check (total >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  sale_id uuid not null references public.sales(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  created_at timestamptz not null default now(),
  unique (sale_id, product_id)
);

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  supplier_id uuid references public.suppliers(id) on delete set null,
  total numeric(12,2) not null default 0 check (total >= 0),
  status text not null default 'received' check (status in ('draft', 'received', 'pending')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  purchase_id uuid not null references public.purchases(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  unit_cost numeric(12,2) not null check (unit_cost >= 0),
  created_at timestamptz not null default now(),
  unique (purchase_id, product_id)
);

create table if not exists public.shop_settings (
  shop_id uuid primary key references public.shops(id) on delete cascade,
  currency text not null default 'MAD' check (currency = 'MAD'),
  phone text,
  address text,
  low_stock_alerts boolean not null default true,
  compact_tables boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.shops (name, slug)
values ('Marché Bab Doukkala', 'demo-marche-bab-doukkala')
on conflict (slug) do nothing;

update public.profiles
set shop_id = (select id from public.shops where slug = 'demo-marche-bab-doukkala'),
    updated_at = now()
where shop_id is null;

insert into public.shop_settings (shop_id, currency, phone, address)
select id, 'MAD', '+212 6 61 42 80 19', '12, Rue Bab Doukkala, Marrakech'
from public.shops where slug = 'demo-marche-bab-doukkala'
on conflict (shop_id) do nothing;

insert into public.products (shop_id, name, category, emoji, stock_qty, min_stock, purchase_price, selling_price)
select s.id, p.name, p.category, p.emoji, p.stock_qty, p.min_stock, p.purchase_price, p.selling_price
from (values
  ('Huile d''olive extra vierge', 'Épicerie', '🫒', 8, 10, 42.00, 59.00),
  ('Café moulu 250g', 'Boissons', '☕', 32, 12, 18.00, 28.00),
  ('Lait UHT 1L', 'Frais', '🥛', 6, 10, 7.50, 10.00),
  ('Eau minérale 1.5L', 'Boissons', '💧', 64, 20, 2.80, 5.00),
  ('Thé vert Sultan', 'Boissons', '🍵', 21, 8, 24.00, 35.00),
  ('Couscous fin 1kg', 'Épicerie', '🌾', 18, 8, 12.00, 19.00),
  ('Sucre en morceaux 1kg', 'Épicerie', '🧊', 27, 10, 7.00, 11.00),
  ('Lessive liquide 2L', 'Maison', '🧴', 4, 8, 31.00, 45.00),
  ('Biscuits chocolat', 'Snacking', '🍪', 42, 15, 5.00, 8.00),
  ('Jus d''orange 1L', 'Boissons', '🍊', 15, 8, 11.00, 17.00),
  ('Miel de montagne 250g', 'Épicerie', '🍯', 7, 8, 37.00, 55.00),
  ('Savon naturel', 'Maison', '🧼', 25, 10, 9.00, 15.00)
) as p(name, category, emoji, stock_qty, min_stock, purchase_price, selling_price)
cross join (select id from public.shops where slug = 'demo-marche-bab-doukkala') s
on conflict (shop_id, name) do nothing;

create or replace function public.shop_id_for_user()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select shop_id from public.profiles where id = auth.uid() limit 1;
$$;

grant execute on function public.shop_id_for_user() to authenticated;

create index if not exists products_shop_id_idx on public.products(shop_id);
create index if not exists customers_shop_id_idx on public.customers(shop_id);
create index if not exists suppliers_shop_id_idx on public.suppliers(shop_id);
create index if not exists sales_shop_id_created_at_idx on public.sales(shop_id, created_at desc);
create index if not exists sale_items_shop_id_idx on public.sale_items(shop_id);
create index if not exists purchases_shop_id_created_at_idx on public.purchases(shop_id, created_at desc);
create index if not exists purchase_items_shop_id_idx on public.purchase_items(shop_id);

alter table public.shops enable row level security;
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.suppliers enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
alter table public.shop_settings enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
drop policy if exists "Users can view own shop" on public.shops;
create policy "Users can view own profile" on public.profiles for select to authenticated using (id = auth.uid());
create policy "Users can view own shop" on public.shops for select to authenticated using (id = public.shop_id_for_user());

do $$
declare
  table_name text;
begin
  foreach table_name in array array['products','customers','suppliers','sales','sale_items','purchases','purchase_items','shop_settings'] loop
    execute format('drop policy if exists "Shop members can select %1$s" on public.%1$I', table_name);
    execute format('drop policy if exists "Shop members can insert %1$s" on public.%1$I', table_name);
    execute format('drop policy if exists "Shop members can update %1$s" on public.%1$I', table_name);
    execute format('drop policy if exists "Shop members can delete %1$s" on public.%1$I', table_name);
    execute format('create policy "Shop members can select %1$s" on public.%1$I for select to authenticated using (shop_id = public.shop_id_for_user())', table_name);
    execute format('create policy "Shop members can insert %1$s" on public.%1$I for insert to authenticated with check (shop_id = public.shop_id_for_user())', table_name);
    execute format('create policy "Shop members can update %1$s" on public.%1$I for update to authenticated using (shop_id = public.shop_id_for_user()) with check (shop_id = public.shop_id_for_user())', table_name);
    execute format('create policy "Shop members can delete %1$s" on public.%1$I for delete to authenticated using (shop_id = public.shop_id_for_user())', table_name);
  end loop;
end $$;