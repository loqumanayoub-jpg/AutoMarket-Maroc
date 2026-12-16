-- Roll back only the Employee Phase 1 foundation.
-- Abort rather than discard data if Employee records or attributed sales exist.

do $$
begin
  if exists (select 1 from public.profiles where role = 'employee') then
    raise exception 'Rollback aborted: employee profiles exist';
  end if;
  if exists (select 1 from public.sales where created_by is not null) then
    raise exception 'Rollback aborted: sales.created_by contains data';
  end if;
end $$;

drop policy if exists "Admins can view shop profiles" on public.profiles;
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select to authenticated
  using (id = auth.uid());

drop policy if exists "Users can view own shop" on public.shops;
create policy "Users can view own shop"
  on public.shops for select to authenticated
  using (id = public.shop_id_for_user());

do $$
declare
  table_name text;
begin
  foreach table_name in array array['products','customers','suppliers','purchases','purchase_items','shop_settings'] loop
    execute format('drop policy if exists "Admins can select %1$s" on public.%1$I', table_name);
    execute format('drop policy if exists "Admins can insert %1$s" on public.%1$I', table_name);
    execute format('drop policy if exists "Admins can update %1$s" on public.%1$I', table_name);
    execute format('drop policy if exists "Admins can delete %1$s" on public.%1$I', table_name);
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

drop policy if exists "Admins can select all shop sales" on public.sales;
drop policy if exists "Employees can select own sales" on public.sales;
drop policy if exists "Shop members can select sales" on public.sales;
drop policy if exists "Shop members can insert sales" on public.sales;
drop policy if exists "Shop members can update sales" on public.sales;
drop policy if exists "Shop members can delete sales" on public.sales;
drop policy if exists "Admins can update sales" on public.sales;
drop policy if exists "Admins can delete sales" on public.sales;
create policy "Shop members can select sales"
  on public.sales for select to authenticated
  using (shop_id = public.shop_id_for_user());
create policy "Shop members can insert sales"
  on public.sales for insert to authenticated
  with check (shop_id = public.shop_id_for_user());
create policy "Shop members can update sales"
  on public.sales for update to authenticated
  using (shop_id = public.shop_id_for_user())
  with check (shop_id = public.shop_id_for_user());
create policy "Shop members can delete sales"
  on public.sales for delete to authenticated
  using (shop_id = public.shop_id_for_user());

drop policy if exists "Admins can select all sale_items" on public.sale_items;
drop policy if exists "Employees can select own sale_items" on public.sale_items;
drop policy if exists "Shop members can select sale_items" on public.sale_items;
drop policy if exists "Shop members can insert sale_items" on public.sale_items;
drop policy if exists "Shop members can update sale_items" on public.sale_items;
drop policy if exists "Shop members can delete sale_items" on public.sale_items;
drop policy if exists "Admins can update sale_items" on public.sale_items;
drop policy if exists "Admins can delete sale_items" on public.sale_items;
create policy "Shop members can select sale_items"
  on public.sale_items for select to authenticated
  using (shop_id = public.shop_id_for_user());
create policy "Shop members can insert sale_items"
  on public.sale_items for insert to authenticated
  with check (shop_id = public.shop_id_for_user());
create policy "Shop members can update sale_items"
  on public.sale_items for update to authenticated
  using (shop_id = public.shop_id_for_user())
  with check (shop_id = public.shop_id_for_user());
create policy "Shop members can delete sale_items"
  on public.sale_items for delete to authenticated
  using (shop_id = public.shop_id_for_user());

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('admin', 'manager'));

drop function if exists private.is_employee_for_shop(uuid);
drop function if exists private.is_admin_for_shop(uuid);
drop function if exists private.shop_id_for_user();
drop function if exists public.is_employee_for_shop(uuid);
drop function if exists public.is_admin_for_shop(uuid);

create or replace function public.shop_id_for_user()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select shop_id from public.profiles where id = auth.uid() limit 1;
$$;

revoke all on function public.shop_id_for_user() from public;
grant execute on function public.shop_id_for_user() to authenticated;

drop index if exists public.sales_created_by_created_at_idx;
alter table public.sales drop column if exists created_by;

create or replace function public.complete_shop_sale(
  p_items jsonb,
  p_payment_method text,
  p_discount numeric default 0
)
returns uuid
language plpgsql
security invoker
set search_path = public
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
  select shop_id into v_shop_id
  from public.profiles
  where id = auth.uid();
  if v_shop_id is null then raise exception 'Shop membership required'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Sale must contain at least one item'; end if;
  if p_payment_method not in ('cash', 'card', 'tpe', 'credit') then raise exception 'Invalid payment method'; end if;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_product_id := (v_item ->> 'product_id')::uuid;
    v_quantity := (v_item ->> 'quantity')::integer;
    if v_quantity is null or v_quantity <= 0 then raise exception 'Invalid sale quantity'; end if;
    select * into v_product from public.products where id = v_product_id and shop_id = v_shop_id for update;
    if not found then raise exception 'Product does not belong to this shop'; end if;
    if v_product.stock_qty < v_quantity then raise exception 'Insufficient stock for product %', v_product.name; end if;
    v_subtotal := v_subtotal + (v_product.selling_price * v_quantity);
  end loop;
  if v_discount > v_subtotal then raise exception 'Discount cannot exceed subtotal'; end if;
  insert into public.sales (shop_id, payment_method, subtotal, discount, total)
  values (v_shop_id, p_payment_method, v_subtotal, v_discount, v_subtotal - v_discount)
  returning id into v_sale_id;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_product_id := (v_item ->> 'product_id')::uuid;
    v_quantity := (v_item ->> 'quantity')::integer;
    select selling_price into v_product.selling_price from public.products where id = v_product_id and shop_id = v_shop_id;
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