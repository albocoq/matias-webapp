-- Independent source and role counters, shared across server instances.
create table silvestre.pin_source_attempts (
  access_role text not null check (access_role in ('staff', 'admin')),
  source_key text not null check (source_key ~ '^[0-9a-f]{64}$'),
  primary key (access_role, source_key),
  failures integer not null default 0 check (failures between 0 and 5),
  expires_at timestamptz not null default '-infinity'
);

alter table silvestre.pin_source_attempts enable row level security;
revoke all on silvestre.pin_source_attempts from public, anon, authenticated;
grant select, insert, update on silvestre.pin_source_attempts to service_role;

-- The PIN is verified in Next.js; only a boolean is sent to this server-only RPC.
-- A zero result allows the server to use its verification result. A positive
-- result blocks logins for this source and role until the given number of seconds elapses.
create function public.silvestre_pin_source_attempt(access_role text, source_key text, is_correct boolean)
returns integer language plpgsql security invoker set search_path = pg_catalog, silvestre as $$
declare
  state pin_source_attempts;
  checked_at timestamptz;
begin
  if access_role is null or access_role not in ('staff', 'admin') or source_key is null or source_key !~ '^[0-9a-f]{64}$' or is_correct is null then
    raise sqlstate 'PT400' using message = 'Solicitud inválida.';
  end if;

  insert into pin_source_attempts (access_role, source_key) values ($1, $2)
    on conflict on constraint pin_source_attempts_pkey do nothing;
  select * into strict state from pin_source_attempts p
    where p.access_role = $1 and p.source_key = $2 for update;
  checked_at := clock_timestamp();
  if state.expires_at <= checked_at then
    state.failures := 0;
  elsif state.failures = 5 then
    return ceil(extract(epoch from state.expires_at - checked_at))::integer;
  end if;

  if is_correct then
    update pin_source_attempts p set failures = 0, expires_at = '-infinity' where p.access_role = $1 and p.source_key = $2;
    return 0;
  end if;

  state.failures := state.failures + 1;
  if state.failures in (1, 5) then
    state.expires_at := checked_at + interval '15 minutes';
  end if;
  update pin_source_attempts p set failures = state.failures, expires_at = state.expires_at where p.access_role = $1 and p.source_key = $2;
  if state.failures = 5 then return 900; end if;
  return 0;
end
$$;

revoke all on function public.silvestre_pin_source_attempt(text,text,boolean) from public, anon, authenticated;
grant execute on function public.silvestre_pin_source_attempt(text,text,boolean) to service_role;

-- Retire the role-wide RPC after switching to this migration.
revoke execute on function public.silvestre_pin_attempt(text,boolean) from service_role;
