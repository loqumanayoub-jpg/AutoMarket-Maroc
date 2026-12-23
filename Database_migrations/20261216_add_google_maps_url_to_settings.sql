alter table public.settings
  add column if not exists google_maps_url text;

alter table public.settings
  drop constraint if exists settings_google_maps_url_https_chk;

alter table public.settings
  add constraint settings_google_maps_url_https_chk
  check (
    google_maps_url is null
    or (
      char_length(google_maps_url) <= 500
      and google_maps_url ~* '^https://'
    )
  );
