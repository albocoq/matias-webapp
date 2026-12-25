-- Only the two PIN-authorized server endpoints call the public RPCs.
create schema silvestre;
revoke all on schema silvestre from public, anon, authenticated;
grant usage on schema silvestre to service_role;

create type silvestre.shift as enum ('apertura', 'cierre');
create type silvestre.station as enum ('barra', 'cocina');

create table silvestre.staff (
  name text primary key check (name = btrim(name) and name <> ''),
  created_at timestamptz not null default clock_timestamp()
);
create unique index staff_name_unique on silvestre.staff (lower(name));

create table silvestre.items (
  id text primary key,
  shift silvestre.shift not null,
  station silvestre.station not null,
  title text not null check (btrim(title) <> ''),
  notes text,
  "order" integer not null check ("order" > 0),
  required boolean not null,
  unique (shift, station, "order") deferrable initially deferred
);

-- Nested ingredients, steps and metrics are edited together as one document.
create table silvestre.recipes (
  id text primary key,
  data jsonb not null,
  slug text generated always as (data->>'slug') stored unique not null,
  check (id = data->>'id' and btrim(slug) <> ''),
  check (data->>'category' in ('barra', 'recetas-y-emplatado', 'mise-en-place',
                               'elaboraciones', 'limpieza-y-procedimientos'))
);
create table silvestre.calibration (
  singleton boolean primary key default true check (singleton),
  data jsonb not null
);
-- One current service per shift. The previous day's progress is replaced on first use.
create table silvestre.runs (
  shift silvestre.shift primary key,
  day date not null,
  stations jsonb not null,
  updated_at timestamptz not null default clock_timestamp()
);

alter table silvestre.staff enable row level security;
alter table silvestre.items enable row level security;
alter table silvestre.recipes enable row level security;
alter table silvestre.calibration enable row level security;
alter table silvestre.runs enable row level security;
revoke all on all tables in schema silvestre from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema silvestre to service_role;

create function silvestre.run_document(r silvestre.runs) returns jsonb
language sql stable as $$
  select jsonb_build_object('shift', r.shift, 'dateKey', r.day,
    'sessionKey', r.day::text || '::' || r.shift::text, 'stations', r.stations, 'updatedAt', r.updated_at)
$$;

create function silvestre.resolve_run(s silvestre.shift, d date, reset_run boolean default false)
returns jsonb language plpgsql set search_path = pg_catalog, silvestre as $$
declare
  r runs;
  had_previous boolean;
  empty_station jsonb := '{"responsibleName":"","checkedItemIds":[],"finalizedAt":null}';
begin
  -- Callers serialize run and checklist-definition changes with the same transaction lock.
  select * into r from runs where shift = s;
  if found and r.day = d and not reset_run then
    return jsonb_build_object('run', run_document(r), 'wasReset', false);
  end if;
  had_previous := found;
  if r.day > d then
    raise sqlstate 'PT409' using message = 'La fecha del turno ha cambiado.';
  end if;
  insert into runs as current_run (shift, day, stations)
    values (s, d, jsonb_build_object(
      'barra', empty_station || jsonb_build_object('revision', gen_random_uuid()),
      'cocina', empty_station || jsonb_build_object('revision', gen_random_uuid())))
    on conflict (shift) do update set day = excluded.day, stations = excluded.stations,
      updated_at = clock_timestamp() returning current_run.* into r;
  return jsonb_build_object('run', run_document(r), 'wasReset', had_previous);
end
$$;

create function silvestre.save_run(payload jsonb, d date) returns jsonb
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
    if responsible <> '' and responsible <> previous->>'responsibleName' and
       not exists (select from staff where name = responsible) then
      raise sqlstate 'PT400' using message = 'Selecciona un responsable del equipo.';
    end if;
    if jsonb_array_length(checked) <> (select count(*) from items i
        where i.shift = s and i.station = st and checked ? i.id) then
      raise sqlstate 'PT400' using message = 'La lista de tareas ha cambiado. Revisa el checklist.';
    end if;
    if finalized <> 'null'::jsonb then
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

create function silvestre.edit_item(input jsonb, remove_item boolean) returns jsonb
language plpgsql set search_path = pg_catalog, silvestre as $$
declare
  item_id text := coalesce(nullif(btrim(input->>'id'), ''), gen_random_uuid()::text);
  old_item items;
  saved items;
  position integer;
  s shift := input->>'shift';
  st station := input->>'station';
begin
  delete from items where id = item_id returning * into old_item;
  if found then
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

create function public.silvestre_staff(action text, payload jsonb, service_day date)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, silvestre as $$
begin
  case action
    when 'listStaffNames' then
      return (select coalesce(jsonb_agg(name order by created_at, name), '[]') from staff);
    when 'listChecklistItems' then
      return (select coalesce(jsonb_agg(jsonb_strip_nulls(to_jsonb(i)) order by "order", id), '[]')
        from items i where (payload->>'shift' is null or shift = (payload->>'shift')::shift)
          and (payload->>'station' is null or station = (payload->>'station')::station));
    when 'listRecipes' then
      return (select coalesce(jsonb_agg(data order by data->>'title'), '[]') from recipes
        where payload->>'category' is null or data->>'category' = payload->>'category');
    when 'getRecipeBySlug' then
      return coalesce((select data from recipes where slug = payload->>'slug'), 'null'::jsonb);
    when 'getCalibrationSpec' then
      return (select data from calibration);
    when 'getChecklistRun' then
      perform pg_advisory_xact_lock(1380535382, 1);
      return resolve_run((payload->>'shift')::shift, service_day);
    when 'saveChecklistRun' then
      perform pg_advisory_xact_lock(1380535382, 1);
      return save_run(payload, service_day);
    else raise sqlstate 'PT400' using message = 'Operación no permitida.';
  end case;
end
$$;

create function silvestre.has_strings(obj jsonb, keys text[]) returns boolean
language sql immutable as $$
  select not exists (select from unnest(keys) k where jsonb_typeof(obj->k) is distinct from 'string')
$$;

create function silvestre.save_recipe(input jsonb) returns jsonb
language plpgsql set search_path = pg_catalog, silvestre as $$
declare
  recipe_id text := coalesce(nullif(btrim(input->>'id'), ''), gen_random_uuid()::text);
  saved jsonb;
begin
  if not has_strings(input, array['title','slug','summary','category'])
      or btrim(input->>'title') = ''
      or not has_strings(input->'media', array['alt'])
      or coalesce(jsonb_typeof(input->'media'->'url'), '') not in ('string', 'null')
      or (input->'media' ? 'caption' and not has_strings(input->'media', array['caption']))
      or not has_strings(input->'statusNote', array['label','body','updatedAt'])
      or jsonb_typeof(input->'ingredients') is distinct from 'array'
      or jsonb_typeof(input->'steps') is distinct from 'array'
      or exists (select from jsonb_array_elements(input->'ingredients') e
                 where not has_strings(e, array['id','name','quantity','unit']))
      or exists (select from jsonb_array_elements(input->'steps') e where jsonb_typeof(e) <> 'string') then
    raise sqlstate 'PT400' using message = 'Comprueba los datos de la ficha.';
  end if;
  saved := input || jsonb_build_object('id', recipe_id, 'title', btrim(input->>'title'),
    'slug', btrim(input->>'slug'), 'summary', btrim(input->>'summary'), 'updatedAt', clock_timestamp());
  insert into recipes (id, data) values (recipe_id, saved)
    on conflict (id) do update set data = excluded.data;
  return saved;
end
$$;

create function silvestre.save_calibration(input jsonb) returns jsonb
language plpgsql set search_path = pg_catalog, silvestre as $$
declare
  saved jsonb;
begin
  if not has_strings(input, array['id','name','coffeeOrigin','ratio','notes'])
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
  saved := input || jsonb_build_object('updatedAt', clock_timestamp());
  insert into calibration(data) values (saved) on conflict (singleton) do update set data = excluded.data;
  return saved;
end
$$;

create function public.silvestre_admin(action text, payload jsonb, service_day date)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, silvestre as $$
declare
  new_name text := btrim(payload->>'name');
  shifts jsonb;
begin
  -- Two tablets share these short transactions. Serialize reset, reordering and run updates
  -- so a catalog change cannot interleave with validating a station's checked IDs.
  perform pg_advisory_xact_lock(1380535382, 1);
  case action
    when 'getSnapshot', 'resetAllDailyChecklists' then
      shifts := jsonb_build_object(
        'apertura', resolve_run('apertura', service_day, action = 'resetAllDailyChecklists')->'run',
        'cierre', resolve_run('cierre', service_day, action = 'resetAllDailyChecklists')->'run');
      if action = 'resetAllDailyChecklists' then return shifts; end if;
      return jsonb_build_object(
        'staffNames', public.silvestre_staff('listStaffNames', '{}', service_day),
        'checklistItems', public.silvestre_staff('listChecklistItems', '{}', service_day),
        'recipes', public.silvestre_staff('listRecipes', '{}', service_day),
        'calibrationSpec', public.silvestre_staff('getCalibrationSpec', '{}', service_day),
        'checklistRuns', shifts);
    when 'resetChecklistRun' then
      return resolve_run((payload->>'shift')::shift, service_day, true)->'run';
    when 'saveStaffMember' then
      if not has_strings(payload, array['name']) or new_name = '' then
        raise sqlstate 'PT400' using message = 'Introduce un nombre.';
      end if;
      if payload ? 'previousName' then
        update staff set name = new_name where name = payload->>'previousName';
        if not found then raise sqlstate 'PT409' using message = 'Esta persona ya no está en el equipo.'; end if;
      else
        insert into staff(name) values (new_name);
      end if;
      return public.silvestre_staff('listStaffNames', '{}', service_day);
    when 'deleteStaffMember' then
      delete from staff where name = payload->>'name';
      return public.silvestre_staff('listStaffNames', '{}', service_day);
    when 'saveChecklistItem' then return edit_item(payload, false);
    when 'deleteChecklistItem' then return edit_item(payload, true);
    when 'saveRecipe' then return save_recipe(payload);
    when 'deleteRecipe' then
      delete from recipes where id = payload->>'id';
      return 'null'::jsonb;
    when 'saveCalibrationSpec' then return save_calibration(payload);
    else raise sqlstate 'PT400' using message = 'Operación no permitida.';
  end case;
end
$$;

revoke all on all functions in schema silvestre from public, anon, authenticated;
grant execute on all functions in schema silvestre to service_role;
revoke all on function public.silvestre_staff(text,jsonb,date),
  public.silvestre_admin(text,jsonb,date) from public, anon, authenticated;
grant execute on function public.silvestre_staff(text,jsonb,date),
  public.silvestre_admin(text,jsonb,date) to service_role;
