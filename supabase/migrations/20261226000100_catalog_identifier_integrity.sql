-- Canonical catalog IDs and explicit create/update operations.
-- Existing seed IDs, generated UUIDs and legacy ASCII catalog IDs remain valid.
create function silvestre.canonical_catalog_id(value text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(value collate "C" ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$', false)
$$;
revoke all on function silvestre.canonical_catalog_id(text) from public, anon, authenticated;
grant execute on function silvestre.canonical_catalog_id(text) to service_role;

alter table silvestre.items add constraint items_canonical_id
  check (silvestre.canonical_catalog_id(id));
alter table silvestre.recipes add constraint recipes_canonical_id
  check (silvestre.canonical_catalog_id(id) and
    jsonb_typeof(data->'id') is not distinct from 'string' and data->>'id' is not distinct from id);
alter table silvestre.calibration add constraint calibration_canonical_id
  check (jsonb_typeof(data->'id') is not distinct from 'string'
    and silvestre.canonical_catalog_id(data->>'id'));

alter function silvestre.has_strings(jsonb, text[]) set search_path = '';
alter function silvestre.run_document(silvestre.runs) set search_path = '';

create or replace function silvestre.edit_item_catalog(input jsonb, remove_item boolean) returns jsonb
language plpgsql set search_path = pg_catalog, silvestre as $$
declare
  updating boolean := input ? 'id';
  item_id text := coalesce(input->>'id', input->>'creationId', gen_random_uuid()::text);
  old_item items;
  saved items;
  position integer;
  s shift := input->>'shift';
  st station := input->>'station';
begin
  if (input ? 'id' and (jsonb_typeof(input->'id') is distinct from 'string' or not canonical_catalog_id(input->>'id')))
      or (input ? 'creationId' and (jsonb_typeof(input->'creationId') is distinct from 'string' or not canonical_catalog_id(input->>'creationId')))
      or (updating and input ? 'creationId') or (remove_item and not updating) then
    raise sqlstate 'PT400' using message = 'Identificador de tarea inválido.';
  end if;
  if updating then
    select * into old_item from items where id = item_id for update;
    if not found or input->'expected' is distinct from jsonb_strip_nulls(to_jsonb(old_item)) then
      raise sqlstate 'PT409' using message = 'La tarea ha cambiado o ya no existe.';
    end if;
    delete from items where id = item_id;
    update items set "order" = "order" - 1 where shift = old_item.shift
      and station = old_item.station and "order" > old_item."order";
    if remove_item or s <> old_item.shift or st <> old_item.station then
      update runs set stations = jsonb_set(stations, array[old_item.station::text],
        (stations->old_item.station::text) || jsonb_build_object(
          'checkedItemIds', (stations->old_item.station::text->'checkedItemIds') - item_id,
          'revision', gen_random_uuid())), updated_at = clock_timestamp()
        where shift = old_item.shift and (stations->old_item.station::text->'checkedItemIds') ? item_id;
    end if;
  end if;
  if remove_item then return 'null'::jsonb; end if;
  select least(count(*)::int + 1, greatest(1, (input->>'order')::int)) into position
    from items where shift = s and station = st;
  update items set "order" = "order" + 1 where shift = s and station = st and "order" >= position;
  insert into items values (item_id, s, st, btrim(input->>'title'), nullif(btrim(input->>'notes'), ''),
    position, (input->>'required')::boolean) returning * into saved;
  return jsonb_strip_nulls(to_jsonb(saved));
end
$$;

create or replace function silvestre.save_recipe(input jsonb) returns jsonb
language plpgsql set search_path = pg_catalog, silvestre as $$
declare
  updating boolean := input ? 'id';
  recipe_id text := coalesce(input->>'id', input->>'creationId', gen_random_uuid()::text);
  recipe_slug text := btrim(input->>'slug');
  recipe_cat text := btrim(input->>'category');
  saved jsonb;
begin
  if (input ? 'id' and (jsonb_typeof(input->'id') is distinct from 'string' or not canonical_catalog_id(input->>'id')))
      or (input ? 'creationId' and (jsonb_typeof(input->'creationId') is distinct from 'string' or not canonical_catalog_id(input->>'creationId')))
      or (updating and input ? 'creationId') then
    raise sqlstate 'PT400' using message = 'Identificador de ficha inválido.';
  end if;
  if not has_strings(input, array['title','slug','summary','category'])
      or btrim(input->>'title') = ''
      or recipe_slug = ''
      or recipe_cat not in (
        'barra', 'recetas-y-emplatado', 'mise-en-place',
        'elaboraciones', 'limpieza-y-procedimientos'
      )
      or not has_strings(input->'media', array['alt'])
      or coalesce(jsonb_typeof(input->'media'->'url'), '') not in ('string', 'null')
      or (input->'media' ? 'caption' and not has_strings(input->'media', array['caption']))
      or not has_strings(input->'statusNote', array['label','body','updatedAt'])
      or jsonb_typeof(input->'ingredients') is distinct from 'array'
      or jsonb_typeof(input->'steps') is distinct from 'array'
      or exists (select from jsonb_array_elements(input->'ingredients') e
                 where not has_strings(e, array['id','name','quantity','unit']) or not canonical_catalog_id(e->>'id'))
      or exists (select from jsonb_array_elements(input->'steps') e where jsonb_typeof(e) <> 'string') then
    raise sqlstate 'PT400' using message = 'Comprueba los datos de la ficha.';
  end if;

  if exists (select 1 from recipes where slug = recipe_slug and id <> recipe_id) then
    raise sqlstate 'PT409' using message = 'Ya existe una receta con ese slug.';
  end if;

  saved := (input - 'creationId' - 'expectedUpdatedAt' - 'expected') || jsonb_build_object(
    'id', recipe_id,
    'title', btrim(input->>'title'),
    'slug', recipe_slug,
    'summary', btrim(input->>'summary'),
    'updatedAt', clock_timestamp()
  );
  if updating then
    update recipes set data = saved where id = recipe_id
      and data->>'updatedAt' = input->>'expectedUpdatedAt';
    if not found then
      raise sqlstate 'PT409' using message = 'La ficha ha cambiado o ya no existe.';
    end if;
  else
    insert into recipes (id, data) values (recipe_id, saved);
  end if;
  return saved;
end
$$;

create or replace function silvestre.save_calibration(input jsonb) returns jsonb
language plpgsql set search_path = pg_catalog, silvestre as $$
declare
  saved jsonb;
begin
  if input ? 'creationId' or not canonical_catalog_id(input->>'id') or not has_strings(input, array['id','name','coffeeOrigin','ratio','notes'])
      or jsonb_typeof(input->'metrics') is distinct from 'array'
      or jsonb_array_length(input->'metrics') <> 4
      or (select count(distinct m->>'key') from jsonb_array_elements(input->'metrics') m
          where m->>'key' in ('dose','yield','time','temperature')) <> 4
      or exists (select from jsonb_array_elements(input->'metrics') m
          where not has_strings(m, array['label','unit','target'])
            or (m ? 'tolerance' and not has_strings(m, array['tolerance'])))
      or jsonb_typeof(input->'workflowSteps') is distinct from 'array'
      or exists (select from jsonb_array_elements(input->'workflowSteps') e where jsonb_typeof(e) <> 'string') then
    raise sqlstate 'PT400' using message = 'Comprueba los datos de calibración.';
  end if;
  saved := (input - 'expectedUpdatedAt' - 'expected') || jsonb_build_object('updatedAt', clock_timestamp());
  update calibration set data = saved where singleton and data->>'id' = input->>'id'
    and data->>'updatedAt' = input->>'expectedUpdatedAt';
  if not found then
    raise sqlstate 'PT409' using message = 'La calibración ha cambiado o ya no existe.';
  end if;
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
  -- Check the exact identifiers before resolving any affected run or changing the catalog.
  if action in ('saveChecklistItem','deleteChecklistItem','saveRecipe','deleteRecipe','saveCalibrationSpec') then
    if (payload ? 'id' and (jsonb_typeof(payload->'id') is distinct from 'string' or not canonical_catalog_id(payload->>'id')))
        or (payload ? 'creationId' and (jsonb_typeof(payload->'creationId') is distinct from 'string' or not canonical_catalog_id(payload->>'creationId')))
        or (payload ? 'id' and payload ? 'creationId')
        or (payload ? 'creationId' and action not in ('saveChecklistItem','saveRecipe')) then
      raise sqlstate 'PT400' using message = 'Identificador de catálogo inválido.';
    end if;
  end if;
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
      -- Preserve creationId separately; the lower-level function must perform an INSERT.
    end if;
  elsif action = 'saveCalibrationSpec' and (prev is null or payload->>'id' is distinct from prev->>'id' or payload->>'expectedUpdatedAt' is distinct from prev->>'updatedAt') then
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
