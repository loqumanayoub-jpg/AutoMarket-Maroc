-- Applied to Supabase project kdnwyemjbryypyfugkia on 2026-12-13.
-- Safety copy of ShopFlow data in a schema that is NOT exposed through the API.
create schema if not exists archive_shopflow;
revoke all on schema archive_shopflow from public, anon, authenticated;

create table archive_shopflow.shops           as table public.shops;
create table archive_shopflow.shop_settings   as table public.shop_settings;
create table archive_shopflow.products        as table public.products;
create table archive_shopflow.customers       as table public.customers;
create table archive_shopflow.suppliers       as table public.suppliers;
create table archive_shopflow.sales           as table public.sales;
create table archive_shopflow.sale_items      as table public.sale_items;
create table archive_shopflow.purchases       as table public.purchases;
create table archive_shopflow.purchase_items  as table public.purchase_items;
create table archive_shopflow.profiles_shop_link as
  select id, shop_id, role, active from public.profiles;

revoke all on all tables in schema archive_shopflow from public, anon, authenticated;
-- To delete the archive later:  drop schema archive_shopflow cascade;
