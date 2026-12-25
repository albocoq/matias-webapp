-- Record changes in the same transaction as the original operation.
create table silvestre.history (
  id bigint generated always as identity primary key,
  happened_at timestamptz not null default clock_timestamp(),
  change jsonb not null
);
create index history_by_time on silvestre.history(happened_at desc, id desc);
alter table silvestre.history enable row level security;
revoke all on silvestre.history from public, anon, authenticated;
grant select, insert on silvestre.history to service_role;

create function silvestre.record_run() returns trigger
language plpgsql set search_path = pg_catalog, silvestre as $$
declare
  st station;
  prev jsonb;
  curr jsonb;
  kind text;
  titles jsonb;
begin
  if current_setting('silvestre.operation', true) in ('saveChecklistItem','deleteChecklistItem') then
    return new;
  end if;
  kind := case
    when current_setting('silvestre.operation', true) in ('resetChecklistRun','resetAllDailyChecklists') then 'reset'
    when old.day <> new.day then 'rollover'
    else 'service' end;
  foreach st in array enum_range(null::station) loop
    prev := (old.stations->st::text) - 'revision';
    curr := (new.stations->st::text) - 'revision';
    if kind = 'service' and prev = curr then continue; end if;
    select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title) order by "order"),'[]') into titles
      from items where shift = new.shift and station = st;
    insert into history(change) values(jsonb_build_object(
      'kind',kind,'shift',new.shift,'station',st,'day',old.day,
      'before',prev,'after',curr,'tasks',titles));
  end loop;
  return new;
end
$$;
revoke all on function silvestre.record_run() from public, anon, authenticated;
grant execute on function silvestre.record_run() to service_role;
create trigger run_history after update on silvestre.runs
  for each row execute function silvestre.record_run();

-- Wrap the existing RPC to log one edit, even when reordering modifies several rows.
alter function public.silvestre_admin(text,jsonb,date) set schema silvestre;
create function public.silvestre_admin(action text, payload jsonb, service_day date)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, silvestre as $$
declare
  result jsonb;
  prev jsonb;
  curr jsonb;
  kind text;
begin
  if action = 'listHistory' then
    return (select coalesce(jsonb_agg(change || jsonb_build_object('at', happened_at)
            order by happened_at desc, id desc),'[]') from history
            where happened_at >= (payload->>'start')::timestamptz
              and happened_at < (payload->>'end')::timestamptz);
  end if;
  perform pg_advisory_xact_lock(1380535382, 1);
  perform set_config('silvestre.operation',action,true);
  case action
    when 'resetChecklistRun','resetAllDailyChecklists' then
      -- A direct reset can be the first operation on a new installation.
      if action = 'resetAllDailyChecklists' or payload->>'shift' = 'apertura' then
        if not exists (select from runs where shift = 'apertura') then
          perform resolve_run('apertura', service_day);
        end if;
      end if;
      if action = 'resetAllDailyChecklists' or payload->>'shift' = 'cierre' then
        if not exists (select from runs where shift = 'cierre') then
          perform resolve_run('cierre', service_day);
        end if;
      end if;
    when 'saveStaffMember','deleteStaffMember' then
      kind := 'staff';
      select to_jsonb(name) into prev from staff where name =
        case when action = 'deleteStaffMember' then payload->>'name' else payload->>'previousName' end;
    when 'saveChecklistItem','deleteChecklistItem' then
      kind := 'item';
      select jsonb_strip_nulls(to_jsonb(i)) into prev from items i where id = payload->>'id';
    when 'saveRecipe','deleteRecipe' then
      kind := 'recipe';
      select data into prev from recipes where id = payload->>'id';
    when 'saveCalibrationSpec' then
      kind := 'calibration';
      select data into prev from calibration;
    else null;
  end case;
  result := silvestre.silvestre_admin(action,payload,service_day);
  perform set_config('silvestre.operation','',true);
  if kind is not null then
    curr := case when action = 'saveStaffMember' then to_jsonb(btrim(payload->>'name'))
                 when action like 'save%' then result end;
    if prev is distinct from curr then
      insert into history(change) values(jsonb_build_object('kind',kind,'before',prev,'after',curr));
    end if;
  end if;
  return result;
end
$$;
revoke all on function public.silvestre_admin(text,jsonb,date) from public, anon, authenticated;
grant execute on function public.silvestre_admin(text,jsonb,date) to service_role;
