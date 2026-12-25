-- Preserve completed records, check editor versions and bound history reads.
create or replace function silvestre.save_run(payload jsonb, d date) returns jsonb
language plpgsql set search_path = pg_catalog, silvestre as $$
declare
  input jsonb := payload->'run';
  s shift := input->>'shift';
  target station := payload->>'station';
  r runs;
  st station;
  proposed jsonb;
  previous jsonb;
  checked jsonb;
  responsible text;
  finalized jsonb;
begin
  select * into r from runs where shift = s;
  if not found or r.day <> d or input->>'dateKey' is distinct from d::text
      or input->>'sessionKey' is distinct from d::text || '::' || s::text then
    raise sqlstate 'PT409' using message = 'El turno ha cambiado. Vuelve a cargar el checklist.';
  end if;
  foreach st in array enum_range(null::station) loop
    if target is not null and st <> target then continue; end if;
    proposed := input->'stations'->st::text;
    previous := r.stations->st::text;
    if proposed->>'revision' is distinct from previous->>'revision' then
      raise sqlstate 'PT409' using message = 'Otra tableta ha actualizado esta estación. Revisa el checklist e inténtalo de nuevo.';
    end if;
    if proposed = previous then continue; end if;
    checked := proposed->'checkedItemIds';
    responsible := proposed->>'responsibleName';
    finalized := proposed->'finalizedAt';
    if jsonb_typeof(checked) is distinct from 'array' or
       jsonb_typeof(proposed->'responsibleName') is distinct from 'string' or
       coalesce(jsonb_typeof(finalized), '') not in ('null', 'string') then
      raise sqlstate 'PT400' using message = 'El progreso del checklist no es válido.';
    end if;
    -- Reopening is a separate write; preserve the employee and checked tasks.
    if previous->>'finalizedAt' is not null then
      if finalized <> 'null'::jsonb or responsible is distinct from previous->>'responsibleName'
          or checked is distinct from previous->'checkedItemIds' then
        raise sqlstate 'PT409' using message = 'Reabre la estación antes de modificarla.';
      end if;
    end if;
    if responsible <> '' and responsible <> previous->>'responsibleName' and
       not exists (select from staff where name = responsible) then
      raise sqlstate 'PT400' using message = 'Selecciona un responsable del equipo.';
    end if;
    if jsonb_array_length(checked) <> (select count(*) from items i
        where i.shift = s and i.station = st and checked ? i.id) then
      raise sqlstate 'PT400' using message = 'La lista de tareas ha cambiado. Revisa el checklist.';
    end if;
    if finalized <> 'null'::jsonb then
      if not exists (select from staff where name = responsible) then
        raise sqlstate 'PT400' using message = 'Selecciona un responsable activo del equipo.';
      end if;
      if btrim(responsible) = '' or not exists (select from items i where i.shift = s and i.station = st)
          or exists (select from items i where i.shift = s and i.station = st
                     and i.required and not checked ? i.id) then
        raise sqlstate 'PT400' using message = 'Completa las tareas obligatorias y asigna un responsable.';
      end if;
      finalized := coalesce(nullif(previous->'finalizedAt', 'null'), to_jsonb(clock_timestamp()));
    end if;
    r.stations := jsonb_set(r.stations, array[st::text], jsonb_build_object(
      'responsibleName', responsible, 'checkedItemIds', checked, 'finalizedAt', finalized,
      'revision', gen_random_uuid()));
  end loop;
  update runs set stations = r.stations, updated_at = clock_timestamp() where shift = s returning * into r;
  return run_document(r);
end
$$;

create or replace function silvestre.edit_item(input jsonb, remove_item boolean) returns jsonb
language plpgsql set search_path = pg_catalog, silvestre as $$
declare
  previous items;
  saved jsonb;
  affected record;
  state jsonb;
begin
  select * into previous from items where id = input->>'id';
  saved := edit_item_catalog(input, remove_item);
  for affected in
    select previous.shift as shift, previous.station as station where previous.id is not null
    union
    select (saved->>'shift')::shift, (saved->>'station')::station where not remove_item
  loop
    select stations->affected.station::text into state from runs where shift = affected.shift;
    if not found then continue; end if;
    -- If the same task has a new mandatory meaning, its old check is no longer evidence.
    if not remove_item and previous.id is not null
       and previous.shift = affected.shift and previous.station = affected.station
       and saved->>'shift' = affected.shift::text and saved->>'station' = affected.station::text
       and (saved->>'required')::boolean
       and (previous.title is distinct from saved->>'title'
         or previous.notes is distinct from saved->>'notes'
         or previous.required is distinct from (saved->>'required')::boolean) then
      state := state || jsonb_build_object('checkedItemIds', (state->'checkedItemIds') - previous.id,
        'finalizedAt', null);
    end if;
    state := state || jsonb_build_object('revision', gen_random_uuid());
    if not exists (select from items i where i.shift = affected.shift and i.station = affected.station)
       or exists (select from items i where i.shift = affected.shift and i.station = affected.station
          and i.required and not (state->'checkedItemIds') ? i.id) then
      state := state || '{"finalizedAt":null}'::jsonb;
    end if;
    update runs set stations = jsonb_set(stations, array[affected.station::text], state),
      updated_at = clock_timestamp() where shift = affected.shift;
  end loop;
  return saved;
end
$$;
create or replace function public.silvestre_admin(action text, payload jsonb, service_day date)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, silvestre as $$
declare
  result jsonb;
  prev jsonb;
  curr jsonb;
  kind text;
  affected_shift shift;
  page_offset integer;
  from_at timestamptz;
  until_at timestamptz;
begin
  if action = 'listHistory' then
    from_at := (payload->>'start')::timestamptz;
    until_at := (payload->>'end')::timestamptz;
    page_offset := coalesce((payload->>'offset')::integer, 0);
    if from_at is null or until_at is null or not isfinite(from_at) or not isfinite(until_at)
      or until_at <= from_at or until_at - from_at > interval '32 days'
      or page_offset < 0 or page_offset > 100000 then
      raise sqlstate 'PT400' using message = 'Intervalo de historial inválido.';
    end if;
    return (select coalesce(jsonb_agg(change || jsonb_build_object('at', happened_at)
            order by happened_at desc, id desc),'[]') from (
      select * from history where happened_at >= from_at and happened_at < until_at
        order by happened_at desc, id desc limit 200 offset page_offset
    ) page);
  end if;
  perform pg_advisory_xact_lock(1380535382, 1);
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
  -- The expected record is captured by the editor before the write.
  if action in ('saveChecklistItem','deleteChecklistItem','saveRecipe','deleteRecipe') then
    if payload ? 'id' then
      if prev is null or (kind = 'item' and payload->'expected' is distinct from prev)
          or (kind = 'recipe' and payload->>'expectedUpdatedAt' is distinct from prev->>'updatedAt') then
        raise sqlstate 'PT409' using message = 'El registro ha cambiado o ya no existe. Vuelve a abrirlo.';
      end if;
    elsif action like 'delete%' then
      raise sqlstate 'PT400' using message = 'Falta el identificador.';
    elsif payload ? 'creationId' then
      if exists (select from items where id = payload->>'creationId')
        or exists (select from recipes where id = payload->>'creationId') then
        raise sqlstate 'PT409' using message = 'El registro ya se creó. Vuelve a cargar los datos.';
      end if;
      payload := payload || jsonb_build_object('id', payload->>'creationId');
    end if;
  elsif action = 'saveCalibrationSpec' and (prev is null or payload->>'expectedUpdatedAt' is distinct from prev->>'updatedAt') then
    raise sqlstate 'PT409' using message = 'La calibración ha cambiado. Vuelve a abrirla.';
  elsif action = 'deleteStaffMember' and prev is null then
    raise sqlstate 'PT409' using message = 'Esta persona ya no está en el equipo.';
  end if;

  -- Archive yesterday before any catalog edit can change its tasks or station state.
  if kind = 'item' then
    for affected_shift in
      select distinct value from unnest(array[(prev->>'shift')::shift, (payload->>'shift')::shift]) value
        where value is not null
    loop
      if exists (select from runs where shift = affected_shift and day <> service_day) then
        perform resolve_run(affected_shift, service_day);
      end if;
    end loop;
  end if;
  perform set_config('silvestre.operation',action,true);
  result := silvestre.silvestre_admin(action,payload - 'expected' - 'expectedUpdatedAt' - 'creationId',service_day);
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
