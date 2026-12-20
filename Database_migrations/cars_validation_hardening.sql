-- Validate existing car data and prevent invalid future values.
begin;

-- These nullable fields had invalid values on car 17. NULL means not provided.
update public.cars
set guarantee_months = null,
    doors = null
where id = 17
  and guarantee_months = -7
  and doors = -3;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'cars_guarantee_months_nonnegative_check') then
    alter table public.cars add constraint cars_guarantee_months_nonnegative_check
      check (guarantee_months is null or guarantee_months >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cars_price_nonnegative_check') then
    alter table public.cars add constraint cars_price_nonnegative_check
      check (price >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cars_mileage_nonnegative_check') then
    alter table public.cars add constraint cars_mileage_nonnegative_check
      check (mileage is null or mileage >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cars_horsepower_nonnegative_check') then
    alter table public.cars add constraint cars_horsepower_nonnegative_check
      check (horsepower is null or horsepower >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cars_doors_nonnegative_check') then
    alter table public.cars add constraint cars_doors_nonnegative_check
      check (doors is null or doors >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cars_vignette_nonnegative_check') then
    alter table public.cars add constraint cars_vignette_nonnegative_check
      check (vignette is null or vignette >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cars_year_reasonable_check') then
    alter table public.cars add constraint cars_year_reasonable_check
      check (year between 1886 and 2100);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cars_text_lengths_check') then
    alter table public.cars add constraint cars_text_lengths_check
      check (
        char_length(btrim(brand)) between 1 and 100
        and char_length(btrim(model)) between 1 and 150
        and char_length(btrim(city)) between 1 and 100
        and char_length(btrim(fuel)) between 1 and 40
        and char_length(btrim(transmission)) between 1 and 40
        and (description is null or char_length(description) <= 5000)
        and (main_image is null or char_length(main_image) <= 500)
      );
  end if;
end
$$;

commit;