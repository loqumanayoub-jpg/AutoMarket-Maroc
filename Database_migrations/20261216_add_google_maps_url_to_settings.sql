alter table public.settings
  add column if not exists google_maps_url text;
