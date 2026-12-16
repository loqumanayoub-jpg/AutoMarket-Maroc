-- Complete a POS sale atomically for the authenticated user's shop.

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

    select * into v_product
    from public.products
    where id = v_product_id and shop_id = v_shop_id
    for update;

    if not found then
      raise exception 'Product does not belong to this shop';
    end if;

    if v_product.stock_qty < v_quantity then
      raise exception 'Insufficient stock for product %', v_product.name;
    end if;

    v_subtotal := v_subtotal + (v_product.selling_price * v_quantity);
  end loop;

  if v_discount > v_subtotal then
    raise exception 'Discount cannot exceed subtotal';
  end if;

  insert into public.sales (shop_id, payment_method, subtotal, discount, total)
  values (v_shop_id, p_payment_method, v_subtotal, v_discount, v_subtotal - v_discount)
  returning id into v_sale_id;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_product_id := (v_item ->> 'product_id')::uuid;
    v_quantity := (v_item ->> 'quantity')::integer;

    select selling_price into v_product.selling_price
    from public.products
    where id = v_product_id and shop_id = v_shop_id;

    insert into public.sale_items (shop_id, sale_id, product_id, quantity, unit_price)
    values (v_shop_id, v_sale_id, v_product_id, v_quantity, v_product.selling_price);

    update public.products
    set stock_qty = stock_qty - v_quantity,
        updated_at = now()
    where id = v_product_id
      and shop_id = v_shop_id
      and stock_qty >= v_quantity;

    get diagnostics v_updated = row_count;
    if v_updated <> 1 then
      raise exception 'Stock changed before sale completion';
    end if;
  end loop;

  return v_sale_id;
end;
$$;

revoke all on function public.complete_shop_sale(jsonb, text, numeric) from public;
grant execute on function public.complete_shop_sale(jsonb, text, numeric) to authenticated;