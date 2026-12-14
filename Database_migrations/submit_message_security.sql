-- Secure public message submission through the submit-message Edge Function.
begin;

create table if not exists public.message_rate_limits (
  rate_key text primary key,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0,
  updated_at timestamptz not null default now()
);

revoke all on public.message_rate_limits from anon, authenticated;

create or replace function public.consume_message_rate_limit(
  p_rate_key text,
  p_limit integer default 5,
  p_window_seconds integer default 3600
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_count integer;
begin
  if p_rate_key is null or length(p_rate_key) = 0 or p_limit < 1 or p_window_seconds < 1 then
    return false;
  end if;

  insert into public.message_rate_limits (rate_key, window_started_at, request_count)
  values (p_rate_key, now(), 1)
  on conflict (rate_key) do update
  set window_started_at = case
        when public.message_rate_limits.window_started_at <= now() - make_interval(secs => p_window_seconds)
          then now()
        else public.message_rate_limits.window_started_at
      end,
      request_count = case
        when public.message_rate_limits.window_started_at <= now() - make_interval(secs => p_window_seconds)
          then 1
        else public.message_rate_limits.request_count + 1
      end,
      updated_at = now()
  returning request_count into current_count;

  return current_count <= p_limit;
end;
$$;

revoke all on function public.consume_message_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_message_rate_limit(text, integer, integer) to service_role;

drop policy if exists "Anyone can send messages" on public.messages;
revoke insert on public.messages from anon, authenticated;

alter table public.messages
  alter column status set default 'new';

create or replace function public.force_new_message_status()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.status := 'new';
  return new;
end;
$$;

drop trigger if exists force_new_message_status on public.messages;
create trigger force_new_message_status
before insert on public.messages
for each row execute function public.force_new_message_status();

commit;