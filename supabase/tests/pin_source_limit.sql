begin;
do $$
declare
  a text := repeat('a',64);
  b text := repeat('b',64);
  i integer;
begin
  for i in 1..4 loop
    if public.silvestre_pin_source_attempt('staff',a,false) <> 0 then raise exception 'Premature lockout'; end if;
  end loop;
  if public.silvestre_pin_source_attempt('staff',a,true) <> 0 then raise exception 'Correct PIN rejected'; end if;
  for i in 1..4 loop
    if public.silvestre_pin_source_attempt('staff',a,false) <> 0 then raise exception 'Counter not cleared'; end if;
  end loop;
  if public.silvestre_pin_source_attempt('staff',a,false) <> 900 then raise exception 'Missing lockout'; end if;
  if public.silvestre_pin_source_attempt('staff',a,true) <= 0 then raise exception 'Lockout bypass'; end if;
  if public.silvestre_pin_source_attempt('staff',b,true) <> 0 then raise exception 'Global lockout'; end if;
  if public.silvestre_pin_source_attempt('admin',a,true) <> 0 then raise exception 'Role lockout'; end if;
  update silvestre.pin_source_attempts set expires_at = clock_timestamp() - interval '1 second' where source_key = a;
  if public.silvestre_pin_source_attempt('staff',a,false) <> 0 then raise exception 'Expired lockout'; end if;
  if has_function_privilege('anon','public.silvestre_pin_source_attempt(text,text,boolean)','EXECUTE')
    or has_function_privilege('authenticated','public.silvestre_pin_source_attempt(text,text,boolean)','EXECUTE')
    or not has_function_privilege('service_role','public.silvestre_pin_source_attempt(text,text,boolean)','EXECUTE')
    or has_function_privilege('service_role','public.silvestre_pin_attempt(text,boolean)','EXECUTE')
    then raise exception 'Incorrect grants'; end if;
end
$$;
rollback;
