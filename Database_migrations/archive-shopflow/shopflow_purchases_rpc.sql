-- Receive one purchase atomically for the authenticated user's shop.

create or replace function public.receive_shop_purchase(
  p_product_id uuid,
  p_quantity integer,
  p_unit_cost numeric,
  p_supplier_id uuid default null,
  p_status text default 'received'
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_shop_id uuid;
  v_purchase_id uuid;
  v_product public.products%rowtype;
  v_total numeric(12,2);
begin
  select shop_id into v_shop_id
  from public.profiles
  where id = auth.uid();

  if v_shop_id is null then
    raise exception 'Shop membership required';
  end if;

  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Purchase quantity must be positive';
  end if;

  if p_unit_cost is null or p_unit_cost < 0 then
    raise exception 'Purchase cost must be non-negative';
  end if;

  if p_status not in ('draft', 'received', 'pending') then
    raise exception 'Invalid purchase status';
  end if;

  select * into v_product
  from public.products
  where id = p_product_id and shop_id = v_shop_id
  for update;

  if not found then
    raise exception 'Product does not belong to this shop';
  end if;

  if p_supplier_id is not null and not exists (
    select 1 from public.suppliers
    where id = p_supplier_id and shop_id = v_shop_id
  ) then
    raise exception 'Supplier does not belong to this shop';
  end if;

  v_total := p_quantity * p_unit_cost;

  insert into public.purchases (shop_id, supplier_id, total, status)
  values (v_shop_id, p_supplier_id, v_total, p_status)
  returning id into v_purchase_id;

  insert into public.purchase_items (shop_id, purchase_id, product_id, quantity, unit_cost)
  values (v_shop_id, v_purchase_id, p_product_id, p_quantity, p_unit_cost);

  update public.products
  set stock_qty = stock_qty + p_quantity,
      purchase_price = p_unit_cost,
      updated_at = now()
  where id = p_product_id
    and shop_id = v_shop_id;

  if not found then
    raise exception 'Stock update failed';
  end if;

  return v_purchase_id;
end;
$$;

revoke all on function public.receive_shop_purchase(uuid, integer, numeric, uuid, text) from public;
grant execute on function public.receive_shop_purchase(uuid, integer, numeric, uuid, text) to authenticated;