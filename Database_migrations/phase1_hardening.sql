-- AutoMarket Maroc Phase 1 production hardening.
-- Data-preserving migration: no rows are deleted or rewritten.

begin;

-- Dashboard inventory needs to see all statuses; public users retain the
-- existing available-only policy.
drop policy if exists "Admins can view all cars" on public.cars;
create policy "Admins can view all cars"
on public.cars
for select
to authenticated
using (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
  )
);

-- Keep nullable contact fields nullable while enforcing safe bounds.
drop policy if exists "Anyone can send messages" on public.messages;
create policy "Anyone can send messages"
on public.messages
for insert
to anon, authenticated
with check (
  nullif(btrim(name), '') is not null
  and nullif(btrim(phone), '') is not null
  and nullif(btrim(message), '') is not null
  and char_length(btrim(name)) <= 120
  and char_length(btrim(phone)) <= 40
  and (subject is null or char_length(btrim(subject)) <= 160)
  and char_length(btrim(message)) <= 5000
  and (email is null or char_length(btrim(email)) <= 254)
);

-- Preserve existing status values and reject blank enum-like values.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.cars'::regclass
      and conname = 'cars_status_phase1_check'
  ) then
    alter table public.cars
      add constraint cars_status_phase1_check
      check (status in ('available', 'sold', 'reserved')) not valid;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.cars'::regclass
      and conname = 'cars_fuel_nonblank_phase1_check'
  ) then
    alter table public.cars
      add constraint cars_fuel_nonblank_phase1_check
      check (nullif(btrim(fuel), '') is not null) not valid;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.cars'::regclass
      and conname = 'cars_transmission_nonblank_phase1_check'
  ) then
    alter table public.cars
      add constraint cars_transmission_nonblank_phase1_check
      check (nullif(btrim(transmission), '') is not null) not valid;
  end if;
end
$$;

alter table public.cars validate constraint cars_status_phase1_check;
alter table public.cars validate constraint cars_fuel_nonblank_phase1_check;
alter table public.cars validate constraint cars_transmission_nonblank_phase1_check;

create index if not exists cars_status_created_at_idx
  on public.cars (status, created_at desc);

create index if not exists messages_status_created_at_idx
  on public.messages (status, created_at desc);

create index if not exists messages_car_id_idx
  on public.messages (car_id);

-- Anonymous seller uploads remain disallowed. Managed vehicle images are
-- restricted to the cars/ namespace and a server-enforced 10 MiB limit.
update storage.buckets
set file_size_limit = 10485760,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']::text[]
where id = 'car-images';

drop policy if exists "Admins can upload car images" on storage.objects;
create policy "Admins can upload car images"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'car-images'
  and name like 'cars/%'
  and exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
  )
);

drop policy if exists "Admins can update car images" on storage.objects;
create policy "Admins can update car images"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'car-images'
  and name like 'cars/%'
  and exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
  )
)
with check (
  bucket_id = 'car-images'
  and name like 'cars/%'
  and exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
  )
);

drop policy if exists "Admins can delete car images" on storage.objects;
create policy "Admins can delete car images"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'car-images'
  and name like 'cars/%'
  and exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
  )
);

commit;
