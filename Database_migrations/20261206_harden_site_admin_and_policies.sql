-- Applied to Supabase project kdnwyemjbryypyfugkia (AutoMarket Maroc) on 2026-12-06.
-- Adds a dedicated "site admin" concept so ShopFlow shop admins can't manage the dealership site,
-- and rewrites policies for cars / messages / settings / storage with it.

alter table public.profiles add column if not exists is_site_admin boolean not null default false;

update public.profiles
   set is_site_admin = true
 where role = 'admin' and active = true and is_site_admin = false;

create or replace function private.protect_site_admin_flag()
returns trigger language plpgsql set search_path = pg_catalog, public as $$
begin
  if coalesce(auth.role(), '') in ('authenticated', 'anon') then
    if tg_op = 'INSERT' and new.is_site_admin then
      raise exception 'is_site_admin can only be set by the service role';
    end if;
    if tg_op = 'UPDATE' and new.is_site_admin is distinct from old.is_site_admin then
      raise exception 'is_site_admin can only be changed by the service role';
    end if;
  end if;
  return new;
end; $$;

drop trigger if exists protect_site_admin_flag on public.profiles;
create trigger protect_site_admin_flag before insert or update on public.profiles
  for each row execute function private.protect_site_admin_flag();

create or replace function private.is_site_admin()
returns boolean language sql stable security definer
set search_path = pg_catalog, public set row_security = off as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.active and p.is_site_admin and p.role = 'admin'
  )
$$;
revoke all on function private.is_site_admin() from public, anon;
grant execute on function private.is_site_admin() to authenticated;

-- CARS
drop policy if exists "Admins can delete cars" on public.cars;
drop policy if exists "Admins can insert cars" on public.cars;
drop policy if exists "Admins can update cars" on public.cars;
drop policy if exists "Admins can view all cars" on public.cars;
drop policy if exists "Anyone can view available cars" on public.cars;
create policy "Public can view available cars" on public.cars for select to anon using (status = 'available');
create policy "Authenticated can view cars" on public.cars for select to authenticated using (status = 'available' or private.is_site_admin());
create policy "Site admins can insert cars" on public.cars for insert to authenticated with check (private.is_site_admin());
create policy "Site admins can update cars" on public.cars for update to authenticated using (private.is_site_admin()) with check (private.is_site_admin());
create policy "Site admins can delete cars" on public.cars for delete to authenticated using (private.is_site_admin());

-- MESSAGES (inserts go through the submit-message edge function with the service role)
drop policy if exists "Admins can delete messages" on public.messages;
drop policy if exists "Admins can update messages" on public.messages;
drop policy if exists "Admins can view messages" on public.messages;
create policy "Site admins can view messages" on public.messages for select to authenticated using (private.is_site_admin());
create policy "Site admins can update messages" on public.messages for update to authenticated using (private.is_site_admin()) with check (private.is_site_admin());
create policy "Site admins can delete messages" on public.messages for delete to authenticated using (private.is_site_admin());

-- SETTINGS
drop policy if exists "Admins can update settings" on public.settings;
create policy "Site admins can update settings" on public.settings for update to authenticated using (private.is_site_admin()) with check (private.is_site_admin());

-- STORAGE (car-images bucket)
drop policy if exists "Admins can delete car images" on storage.objects;
drop policy if exists "Admins can update car images" on storage.objects;
drop policy if exists "Admins can upload car images" on storage.objects;
create policy "Site admins can upload car images" on storage.objects for insert to authenticated
  with check (bucket_id = 'car-images' and name like 'cars/%' and private.is_site_admin());
create policy "Site admins can update car images" on storage.objects for update to authenticated
  using (bucket_id = 'car-images' and name like 'cars/%' and private.is_site_admin())
  with check (bucket_id = 'car-images' and name like 'cars/%' and private.is_site_admin());
create policy "Site admins can delete car images" on storage.objects for delete to authenticated
  using (bucket_id = 'car-images' and name like 'cars/%' and private.is_site_admin());

-- RATE LIMIT TABLE: explicit deny for clients
drop policy if exists "No direct client access" on public.message_rate_limits;
create policy "No direct client access" on public.message_rate_limits for all to anon, authenticated using (false) with check (false);