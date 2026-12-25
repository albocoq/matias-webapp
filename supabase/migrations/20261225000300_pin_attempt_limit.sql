-- One shared counter for each PIN, enforced atomically across server instances.
create table silvestre.pin_attempts (
  access_role text primary key check (access_role in ('staff', 'admin')),
  failures integer not null default 0 check (failures between 0 and 5),
  expires_at timestamptz not null default '-infinity'
);

insert into silvestre.pin_attempts (access_role) values ('staff'), ('admin');
alter table silvestre.pin_attempts enable row level security;
revoke all on silvestre.pin_attempts from public, anon, authenticated;
grant select, update on silvestre.pin_attempts to service_role;

-- The PIN is verified in Next.js; only a boolean is sent to this server-only RPC.
-- A zero result allows the server to use its verification result. A positive
-- result blocks any login for this role until the given number of seconds elapses.
create function public.silvestre_pin_attempt(access_role text, is_correct boolean)
returns integer language plpgsql security invoker set search_path = pg_catalog, silvestre as $$
declare
  state pin_attempts;
  checked_at timestamptz;
begin
  if access_role is null or access_role not in ('staff', 'admin') or is_correct is null then
    raise sqlstate 'PT400' using message = 'Solicitud inválida.';
  end if;

  select * into strict state from pin_attempts p where p.access_role = $1 for update;
  checked_at := clock_timestamp();
  if state.expires_at <= checked_at then
    state.failures := 0;
  elsif state.failures = 5 then
    return ceil(extract(epoch from state.expires_at - checked_at))::integer;
  end if;

  if is_correct then
    update pin_attempts p set failures = 0, expires_at = '-infinity' where p.access_role = $1;
    return 0;
  end if;

  state.failures := state.failures + 1;
  if state.failures in (1, 5) then
    state.expires_at := checked_at + interval '15 minutes';
  end if;
  update pin_attempts p set failures = state.failures, expires_at = state.expires_at where p.access_role = $1;
  if state.failures = 5 then return 900; end if;
  return 0;
end
$$;

revoke all on function public.silvestre_pin_attempt(text,boolean) from public, anon, authenticated;
grant execute on function public.silvestre_pin_attempt(text,boolean) to service_role;
