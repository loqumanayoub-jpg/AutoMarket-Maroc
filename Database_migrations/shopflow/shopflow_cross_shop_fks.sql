-- Prevent related ShopFlow rows from crossing shop boundaries.

alter table public.products add constraint products_shop_id_id_key unique (shop_id, id);
alter table public.customers add constraint customers_shop_id_id_key unique (shop_id, id);
alter table public.suppliers add constraint suppliers_shop_id_id_key unique (shop_id, id);
alter table public.sales add constraint sales_shop_id_id_key unique (shop_id, id);
alter table public.purchases add constraint purchases_shop_id_id_key unique (shop_id, id);

alter table public.sales drop constraint if exists sales_customer_id_fkey;
alter table public.sales add constraint sales_customer_shop_fkey
  foreign key (shop_id, customer_id) references public.customers(shop_id, id) on delete restrict;

alter table public.sale_items drop constraint if exists sale_items_sale_id_fkey;
alter table public.sale_items drop constraint if exists sale_items_product_id_fkey;
alter table public.sale_items add constraint sale_items_sale_shop_fkey
  foreign key (shop_id, sale_id) references public.sales(shop_id, id) on delete cascade;
alter table public.sale_items add constraint sale_items_product_shop_fkey
  foreign key (shop_id, product_id) references public.products(shop_id, id) on delete restrict;

alter table public.purchases drop constraint if exists purchases_supplier_id_fkey;
alter table public.purchases add constraint purchases_supplier_shop_fkey
  foreign key (shop_id, supplier_id) references public.suppliers(shop_id, id) on delete restrict;

alter table public.purchase_items drop constraint if exists purchase_items_purchase_id_fkey;
alter table public.purchase_items drop constraint if exists purchase_items_product_id_fkey;
alter table public.purchase_items add constraint purchase_items_purchase_shop_fkey
  foreign key (shop_id, purchase_id) references public.purchases(shop_id, id) on delete cascade;
alter table public.purchase_items add constraint purchase_items_product_shop_fkey
  foreign key (shop_id, product_id) references public.products(shop_id, id) on delete restrict;