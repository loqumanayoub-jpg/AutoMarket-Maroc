create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path = pg_catalog as $$
begin new.updated_at = now(); return new; end; $$;

drop trigger if exists set_updated_at on public.cars;
create trigger set_updated_at before update on public.cars for each row execute function private.set_updated_at();
drop trigger if exists set_updated_at on public.settings;
create trigger set_updated_at before update on public.settings for each row execute function private.set_updated_at();
drop trigger if exists set_updated_at on public.profiles;
create trigger set_updated_at before update on public.profiles for each row execute function private.set_updated_at();
drop trigger if exists set_updated_at on public.shops;
create trigger set_updated_at before update on public.shops for each row execute function private.set_updated_at();

alter table public.messages add constraint messages_field_lengths_check check (
  char_length(btrim(name)) between 1 and 120
  and char_length(btrim(phone)) between 1 and 40
  and (email is null or char_length(email) <= 254)
  and (subject is null or char_length(subject) <= 160)
  and char_length(btrim(message)) between 1 and 5000);

alter table public.cars add constraint cars_gallery_is_array_check check (gallery is null or jsonb_typeof(gallery) = 'array');
alter table public.cars drop constraint if exists cars_status_phase1_check; -- duplicate of cars_status_check

create index if not exists profiles_shop_id_idx on public.profiles (shop_id);
create index if not exists purchase_items_shop_product_idx on public.purchase_items (shop_id, product_id);
create index if not exists purchase_items_shop_purchase_idx on public.purchase_items (shop_id, purchase_id);
create index if not exists purchases_shop_supplier_idx on public.purchases (shop_id, supplier_id);
create index if not exists sale_items_shop_product_idx on public.sale_items (shop_id, product_id);
create index if not exists sale_items_shop_sale_idx on public.sale_items (shop_id, sale_id);
create index if not exists sales_shop_customer_idx on public.sales (shop_id, customer_id);