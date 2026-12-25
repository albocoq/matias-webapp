-- Run against a disposable migrated database. All changes are rolled back.
begin;
do $$
declare
  i integer;
  retry integer;
  expires timestamptz;
begin
  update silvestre.pin_attempts set failures = 0, expires_at = '-infinity';
  for i in 1..4 loop
    if public.silvestre_pin_attempt('staff', false) <> 0 then
      raise exception 'Premature lockout';
    end if;
  end loop;
  if public.silvestre_pin_attempt('staff', true) <> 0 then
    raise exception 'Correct PIN before lockout rejected';
  end if;
  for i in 1..4 loop
    if public.silvestre_pin_attempt('staff', false) <> 0 then
      raise exception 'Successful login did not clear failures';
    end if;
  end loop;
  if public.silvestre_pin_attempt('staff', false) <> 900 then
    raise exception 'Fifth failure did not lock role';
  end if;
  select expires_at into expires from silvestre.pin_attempts where access_role = 'staff';
  retry := public.silvestre_pin_attempt('staff', true);
  if retry <= 0 or retry > 900 then raise exception 'Correct PIN bypassed lockout'; end if;
  retry := public.silvestre_pin_attempt('staff', false);
  if retry <= 0 or retry > 900 then raise exception 'Incorrect PIN bypassed lockout'; end if;
  if (select expires_at from silvestre.pin_attempts where access_role = 'staff') <> expires then
    raise exception 'Blocked attempt extended lockout';
  end if;
  if public.silvestre_pin_attempt('admin', true) <> 0 then
    raise exception 'Staff lockout affected admin';
  end if;
  update silvestre.pin_attempts set expires_at = clock_timestamp() - interval '1 second' where access_role = 'staff';
  if public.silvestre_pin_attempt('staff', false) <> 0 then
    raise exception 'Expired lockout persisted';
  end if;
  if (select failures from silvestre.pin_attempts where access_role = 'staff') <> 1 then
    raise exception 'Expired counter was not reset';
  end if;
  if has_function_privilege('anon', 'public.silvestre_pin_attempt(text,boolean)', 'EXECUTE')
      or has_function_privilege('authenticated', 'public.silvestre_pin_attempt(text,boolean)', 'EXECUTE')
      or (to_regprocedure('public.silvestre_pin_source_attempt(text,text,boolean)') is null
          and not has_function_privilege('service_role', 'public.silvestre_pin_attempt(text,boolean)', 'EXECUTE')) then
    raise exception 'Invalid PIN RPC permissions';
  end if;
end
$$;
rollback;
