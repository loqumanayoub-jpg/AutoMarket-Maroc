-- Employees Phase 1, applied after rollback_employees_phase1.sql.
-- Data-preserving: existing profiles remain active and existing sales keep a
-- NULL created_by until a new sale is completed through the RPC.

begin;

alter table public.profiles
  add column if not exists active boolean not null default true;

alter table public.profiles
  drop constraint if exists profiles_role_check;

alter table public.profiles
  add constraint profiles_role_check
  check (role in ('admin', 'employee', 'manager'));

alter table public.sales
  add column if not exists created_by uuid references public.profiles(id) on delete set null;

create index if not exists sales_created_by_created_at_idx
  on public.sales (created_by, created_at desc);

create schema if not exists private;

create or replace function private.shop_id_for_user()
returns uuid
language sql
stable
security definer
set search_path = pg_catalog, public
set row_security = off
as $$
  select p.shop_id
  from public.profiles as p
  where p.id = (select auth.uid())
  limit 1;
$$;

create or replace function private.is_active_for_user()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
set row_security = off
as $$
  select exists (
    select 1
    from public.profiles as p
    where p.id = (select auth.uid())
      and p.active
  );
$$;

create or replace function private.is_admin_for_shop(p_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
set row_security = off
as $$
  select exists (
    select 1
    from public.profiles as p
    where p.id = (select auth.uid())
      and p.shop_id = p_shop_id
      and p.active
      and p.role in ('admin', 'manager')
  );
$$;

create or replace function private.is_employee_for_shop(p_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
set row_security = off
as $$
  select exists (
    select 1
    from public.profiles as p
    where p.id = (select auth.uid())
      and p.shop_id = p_shop_id
      and p.active
      and p.role = 'employee'
  );
$$;

revoke all on function private.shop_id_for_user() from public;
revoke all on function private.is_active_for_user() from public;
revoke all on function private.is_admin_for_shop(uuid) from public;
revoke all on function private.is_employee_for_shop(uuid) from public;
grant execute on function private.shop_id_for_user() to authenticated;
grant execute on function private.is_active_for_user() to authenticated;
grant execute on function private.is_admin_for_shop(uuid) to authenticated;
grant execute on function private.is_employee_for_shop(uuid) to authenticated;

revoke all on function public.shop_id_for_user() from public, anon, authenticated;

drop policy if exists "Users can view own profile" on public.profiles;
drop policy if exists "Admins can view shop profiles" on public.profiles;
drop policy if exists "Admins can insert profiles" on public.profiles;
drop policy if exists "Admins can update profiles" on public.profiles;
drop policy if exists "Admins can delete profiles" on public.profiles;
create policy "Active members can view shop profiles"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or private.is_admin_for_shop(shop_id)
  );
create policy "Admins can insert profiles"
  on public.profiles for insert to authenticated
  with check (private.is_admin_for_shop(shop_id));
create policy "Admins can update profiles"
  on public.profiles for update to authenticated
  using (private.is_admin_for_shop(shop_id))
  with check (private.is_admin_for_shop(shop_id));
create policy "Admins can delete profiles"
  on public.profiles for delete to authenticated
  using (private.is_admin_for_shop(shop_id));

drop policy if exists "Users can view own shop" on public.shops;
drop policy if exists "Admins can update shops" on public.shops;
drop policy if exists "Admins can delete shops" on public.shops;
create policy "Active members can view own shop"
  on public.shops for select to authenticated
  using (id = private.shop_id_for_user() and private.is_active_for_user());
create policy "Admins can update shops"
  on public.shops for update to authenticated
  using (private.is_admin_for_shop(id))
  with check (private.is_admin_for_shop(id));
create policy "Admins can delete shops"
  on public.shops for delete to authenticated
  using (private.is_admin_for_shop(id));

do $$
declare
  table_name text;
begin
  foreach table_name in array array['products', 'customers', 'suppliers', 'purchases', 'purchase_items', 'shop_settings'] loop
    execute format('drop policy if exists "Shop members can select %1$s" on public.%1$I', table_name);
    execute format('drop policy if exists "Shop members can insert %1$s" on public.%1$I', table_name);
    execute format('drop policy if exists "Shop members can update %1$s" on public.%1$I', table_name);
    execute format('drop policy if exists "Shop members can delete %1$s" on public.%1$I', table_name);
    execute format('drop policy if exists "Admins can select %1$s" on public.%1$I', table_name);
    execute format('drop policy if exists "Admins can insert %1$s" on public.%1$I', table_name);
    execute format('drop policy if exists "Admins can update %1$s" on public.%1$I', table_name);
    execute format('drop policy if exists "Admins can delete %1$s" on public.%1$I', table_name);
  end loop;
end $$;

create policy "Members can select products"
  on public.products for select to authenticated
  using (shop_id = private.shop_id_for_user() and private.is_active_for_user());
create policy "Admins can insert products"
  on public.products for insert to authenticated
  with check (private.is_admin_for_shop(shop_id));
create policy "Admins can update products"
  on public.products for update to authenticated
  using (private.is_admin_for_shop(shop_id))
  with check (private.is_admin_for_shop(shop_id));
create policy "Admins can delete products"
  on public.products for delete to authenticated
  using (private.is_admin_for_shop(shop_id));

create policy "Members can select customers"
  on public.customers for select to authenticated
  using (shop_id = private.shop_id_for_user() and private.is_active_for_user());
create policy "Members can insert customers"
  on public.customers for insert to authenticated
  with check (
    shop_id = private.shop_id_for_user()
    and (private.is_active_for_user() or private.is_admin_for_shop(shop_id))
  );
create policy "Members can update customers"
  on public.customers for update to authenticated
  using (shop_id = private.shop_id_for_user() and private.is_active_for_user())
  with check (shop_id = private.shop_id_for_user() and private.is_active_for_user());
create policy "Members can delete customers"
  on public.customers for delete to authenticated
  using (shop_id = private.shop_id_for_user() and private.is_active_for_user());

create policy "Admins can select suppliers"
  on public.suppliers for select to authenticated
  using (private.is_admin_for_shop(shop_id));
create policy "Admins can insert suppliers"
  on public.suppliers for insert to authenticated
  with check (private.is_admin_for_shop(shop_id));
create policy "Admins can update suppliers"
  on public.suppliers for update to authenticated
  using (private.is_admin_for_shop(shop_id))
  with check (private.is_admin_for_shop(shop_id));
create policy "Admins can delete suppliers"
  on public.suppliers for delete to authenticated
  using (private.is_admin_for_shop(shop_id));

create policy "Admins can select purchases"
  on public.purchases for select to authenticated
  using (private.is_admin_for_shop(shop_id));
create policy "Admins can insert purchases"
  on public.purchases for insert to authenticated
  with check (private.is_admin_for_shop(shop_id));
create policy "Admins can update purchases"
  on public.purchases for update to authenticated
  using (private.is_admin_for_shop(shop_id))
  with check (private.is_admin_for_shop(shop_id));
create policy "Admins can delete purchases"
  on public.purchases for delete to authenticated
  using (private.is_admin_for_shop(shop_id));

create policy "Admins can select purchase_items"
  on public.purchase_items for select to authenticated
  using (private.is_admin_for_shop(shop_id));
create policy "Admins can insert purchase_items"
  on public.purchase_items for insert to authenticated
  with check (private.is_admin_for_shop(shop_id));
create policy "Admins can update purchase_items"
  on public.purchase_items for update to authenticated
  using (private.is_admin_for_shop(shop_id))
  with check (private.is_admin_for_shop(shop_id));
create policy "Admins can delete purchase_items"
  on public.purchase_items for delete to authenticated
  using (private.is_admin_for_shop(shop_id));

create policy "Admins can select shop_settings"
  on public.shop_settings for select to authenticated
  using (private.is_admin_for_shop(shop_id));
create policy "Admins can insert shop_settings"
  on public.shop_settings for insert to authenticated
  with check (private.is_admin_for_shop(shop_id));
create policy "Admins can update shop_settings"
  on public.shop_settings for update to authenticated
  using (private.is_admin_for_shop(shop_id))
  with check (private.is_admin_for_shop(shop_id));
create policy "Admins can delete shop_settings"
  on public.shop_settings for delete to authenticated
  using (private.is_admin_for_shop(shop_id));

drop policy if exists "Shop members can select sales" on public.sales;
drop policy if exists "Shop members can insert sales" on public.sales;
drop policy if exists "Shop members can update sales" on public.sales;
drop policy if exists "Shop members can delete sales" on public.sales;
drop policy if exists "Admins can select all shop sales" on public.sales;
drop policy if exists "Employees can select own sales" on public.sales;
drop policy if exists "Admins can update sales" on public.sales;
drop policy if exists "Admins can delete sales" on public.sales;
create policy "Members can select permitted sales"
  on public.sales for select to authenticated
  using (
    private.is_admin_for_shop(shop_id)
    or (private.is_employee_for_shop(shop_id) and created_by = (select auth.uid()))
  );
create policy "Active members can insert own sales"
  on public.sales for insert to authenticated
  with check (
    shop_id = private.shop_id_for_user()
    and created_by = (select auth.uid())
    and private.is_active_for_user()
  );
create policy "Admins can update sales"
  on public.sales for update to authenticated
  using (private.is_admin_for_shop(shop_id))
  with check (private.is_admin_for_shop(shop_id));
create policy "Admins can delete sales"
  on public.sales for delete to authenticated
  using (private.is_admin_for_shop(shop_id));

drop policy if exists "Shop members can select sale_items" on public.sale_items;
drop policy if exists "Shop members can insert sale_items" on public.sale_items;
drop policy if exists "Shop members can update sale_items" on public.sale_items;
drop policy if exists "Shop members can delete sale_items" on public.sale_items;
drop policy if exists "Admins can select all sale_items" on public.sale_items;
drop policy if exists "Employees can select own sale_items" on public.sale_items;
drop policy if exists "Admins can update sale_items" on public.sale_items;
drop policy if exists "Admins can delete sale_items" on public.sale_items;
create policy "Members can select permitted sale_items"
  on public.sale_items for select to authenticated
  using (
    private.is_admin_for_shop(shop_id)
    or (
      private.is_employee_for_shop(shop_id)
      and exists (
        select 1 from public.sales s
        where s.id = sale_id and s.shop_id = sale_items.shop_id
          and s.created_by = (select auth.uid())
      )
    )
  );
create policy "Active members can insert sale_items"
  on public.sale_items for insert to authenticated
  with check (
    private.is_admin_for_shop(shop_id)
    or (
      private.is_employee_for_shop(shop_id)
      and exists (
        select 1 from public.sales s
        where s.id = sale_id and s.shop_id = sale_items.shop_id
          and s.created_by = (select auth.uid())
      )
    )
  );
create policy "Admins can update sale_items"
  on public.sale_items for update to authenticated
  using (private.is_admin_for_shop(shop_id))
  with check (private.is_admin_for_shop(shop_id));
create policy "Admins can delete sale_items"
  on public.sale_items for delete to authenticated
  using (private.is_admin_for_shop(shop_id));

drop function if exists public.complete_shop_sale(jsonb, text, numeric);
create or replace function public.complete_shop_sale(
  p_items jsonb,
  p_payment_method text,
  p_discount numeric default 0
)
returns uuid
language plpgsql
security definer
set search_path = public, private
set row_security = off
as $$
declare
  v_shop_id uuid;
  v_sale_id uuid;
  v_subtotal numeric(12,2) := 0;
  v_discount numeric(12,2) := greatest(coalesce(p_discount, 0), 0);
  v_item jsonb;
  v_product public.products%rowtype;
  v_product_id uuid;
  v_quantity integer;
  v_updated integer;
begin
  if not private.is_active_for_user() then
    raise exception 'Active shop membership required';
  end if;

  v_shop_id := private.shop_id_for_user();
  if v_shop_id is null then
    raise exception 'Shop membership required';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Sale must contain at least one item';
  end if;
  if p_payment_method not in ('cash', 'card', 'tpe', 'credit') then
    raise exception 'Invalid payment method';
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_product_id := (v_item ->> 'product_id')::uuid;
    v_quantity := (v_item ->> 'quantity')::integer;
    if v_quantity is null or v_quantity <= 0 then
      raise exception 'Invalid sale quantity';
    end if;
    select * into v_product from public.products
    where id = v_product_id and shop_id = v_shop_id for update;
    if not found then raise exception 'Product does not belong to this shop'; end if;
    if v_product.stock_qty < v_quantity then
      raise exception 'Insufficient stock for product %', v_product.name;
    end if;
    v_subtotal := v_subtotal + (v_product.selling_price * v_quantity);
  end loop;

  if v_discount > v_subtotal then
    raise exception 'Discount cannot exceed subtotal';
  end if;
  insert into public.sales (shop_id, created_by, payment_method, subtotal, discount, total)
  values (v_shop_id, auth.uid(), p_payment_method, v_subtotal, v_discount, v_subtotal - v_discount)
  returning id into v_sale_id;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_product_id := (v_item ->> 'product_id')::uuid;
    v_quantity := (v_item ->> 'quantity')::integer;
    select selling_price into v_product.selling_price from public.products
    where id = v_product_id and shop_id = v_shop_id;
    insert into public.sale_items (shop_id, sale_id, product_id, quantity, unit_price)
    values (v_shop_id, v_sale_id, v_product_id, v_quantity, v_product.selling_price);
    update public.products set stock_qty = stock_qty - v_quantity, updated_at = now()
    where id = v_product_id and shop_id = v_shop_id and stock_qty >= v_quantity;
    get diagnostics v_updated = row_count;
    if v_updated <> 1 then raise exception 'Stock changed before sale completion'; end if;
  end loop;
  return v_sale_id;
end;
$$;

revoke all on function public.complete_shop_sale(jsonb, text, numeric) from public;
grant execute on function public.complete_shop_sale(jsonb, text, numeric) to authenticated;

-- Keep the privileged atomic RPC unavailable to anonymous callers.
revoke all on function public.complete_shop_sale(jsonb, text, numeric) from public, anon;
grant execute on function public.complete_shop_sale(jsonb, text, numeric) to authenticated;

commit;