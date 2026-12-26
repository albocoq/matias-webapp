-- Run on a disposable migrated database. All fixture changes are rolled back.
begin;
do $$
declare
  day_one date := '2099-12-24';
  day_two date := '2099-12-25';
  day_three date := '2099-12-26';
  a jsonb;
  b jsonb;
  saved jsonb;
  item_id text;
  name text := 'Sync test';
  fixture jsonb;
  shift_kind silvestre.shift;
  station_kind silvestre.station;
  station_state jsonb;
  summary jsonb;
begin
  perform public.silvestre_admin('saveStaffMember', jsonb_build_object('name', name), day_one);
  a := public.silvestre_staff('getChecklistView', '{"shift":"apertura"}', day_one);
  b := a;
  if not (a->'staffNames') ? name then raise exception 'Staff not shared'; end if;
  select id into item_id from silvestre.items where shift = 'apertura' and station = 'barra' limit 1;

  -- Recipes and calibration edited by an administrator are immediately readable by staff.
  select data into fixture from silvestre.recipes limit 1;
  fixture := fixture || jsonb_build_object('expectedUpdatedAt',fixture->>'updatedAt');
  fixture := jsonb_set(fixture, '{title}', '"Sync test recipe"');
  saved := public.silvestre_admin('saveRecipe', fixture, day_one);
  if public.silvestre_staff('getRecipeBySlug', jsonb_build_object('slug', saved->>'slug'), day_one) <> saved then
    raise exception 'Recipe update not shared';
  end if;
  fixture := public.silvestre_staff('getCalibrationSpec', '{}', day_one);
  fixture := fixture || jsonb_build_object('expectedUpdatedAt',fixture->>'updatedAt');
  fixture := jsonb_set(fixture, '{ratio}', '"1:2.5"');
  saved := public.silvestre_admin('saveCalibrationSpec', fixture, day_one);
  if public.silvestre_staff('getCalibrationSpec', '{}', day_one) <> saved then
    raise exception 'Calibration update not shared';
  end if;

  -- Two tablets start from the same revision and edit different stations.
  a := jsonb_set(a->'run', '{stations,barra,responsibleName}', to_jsonb(name));
  a := jsonb_set(a, '{stations,barra,checkedItemIds}', jsonb_build_array(item_id));
  saved := public.silvestre_staff('saveChecklistRun', jsonb_build_object('run', a, 'station', 'barra'), day_one);
  b := jsonb_set(b->'run', '{stations,cocina,responsibleName}', to_jsonb(name));
  saved := public.silvestre_staff('saveChecklistRun', jsonb_build_object('run', b, 'station', 'cocina'), day_one);
  if saved#>>'{stations,barra,responsibleName}' <> name
      or saved#>>'{stations,cocina,responsibleName}' <> name
      or not (saved#>'{stations,barra,checkedItemIds}') ? item_id then
    raise exception 'Concurrent station updates lost';
  end if;

  -- A same-station stale write must fail explicitly.
  begin
    perform public.silvestre_staff('saveChecklistRun', jsonb_build_object('run', a, 'station', 'barra'), day_one);
    raise exception 'Stale write accepted';
  exception when sqlstate 'PT409' then null;
  end;

  -- Finalization is shared, and adding a required task invalidates it.
  a := jsonb_set(saved, '{stations,barra,checkedItemIds}',
    (select jsonb_agg(id) from silvestre.items where shift = 'apertura' and station = 'barra'));
  a := jsonb_set(a, '{stations,barra,finalizedAt}', to_jsonb(clock_timestamp()));
  saved := public.silvestre_staff('saveChecklistRun', jsonb_build_object('run', a, 'station', 'barra'), day_one);
  if saved#>>'{stations,barra,finalizedAt}' is null then raise exception 'Finalization missing'; end if;
  fixture := public.silvestre_admin('saveChecklistItem',
    '{"creationId":"sync-test-item","shift":"apertura","station":"barra","title":"Sync test task","order":1,"required":true}', day_one);
  b := public.silvestre_staff('getChecklistView', '{"shift":"apertura"}', day_one);
  if b#>>'{run,stations,barra,finalizedAt}' is not null
      or not exists (select from jsonb_array_elements(b->'items') i where i->>'id' = fixture->>'id') then
    raise exception 'Catalog change not reflected';
  end if;
  begin
    perform public.silvestre_staff('saveChecklistRun', jsonb_build_object('run', saved, 'station', 'barra'), day_one);
    raise exception 'Write against old catalog accepted';
  exception when sqlstate 'PT409' then null;
  end;

  -- Manual reset invalidates previously loaded revisions.
  perform public.silvestre_admin('resetChecklistRun', '{"shift":"apertura"}', day_one);
  begin
    perform public.silvestre_staff('saveChecklistRun', jsonb_build_object('run', b->'run', 'station', 'barra'), day_one);
    raise exception 'Write before manual reset accepted';
  exception when sqlstate 'PT409' then null;
  end;

  -- Both tablets see the same fresh run after midnight, and old-day writes fail.
  a := public.silvestre_staff('getChecklistView', '{"shift":"apertura"}', day_two);
  b := public.silvestre_staff('getChecklistView', '{"shift":"apertura"}', day_two);
  if a->'run' <> b->'run' or a#>>'{run,dateKey}' <> day_two::text
      or a#>>'{run,stations,barra,responsibleName}' <> ''
      or a#>'{run,stations,barra,checkedItemIds}' <> '[]'::jsonb then
    raise exception 'Daily rollover inconsistent';
  end if;
  begin
    perform public.silvestre_staff('saveChecklistRun', jsonb_build_object('run', saved, 'station', 'barra'), day_two);
    raise exception 'Previous day write accepted';
  exception when sqlstate 'PT409' then null;
  end;
  begin
    perform public.silvestre_staff('getChecklistRun', '{"shift":"apertura"}', day_one);
    raise exception 'Date moved backwards';
  exception when sqlstate 'PT409' then null;
  end;

  -- Finalize both stations of both shifts, then let the next day's Home refresh reset them.
  foreach shift_kind in array enum_range(null::silvestre.shift) loop
    saved := public.silvestre_staff('getChecklistView', jsonb_build_object('shift', shift_kind), day_two)->'run';
    foreach station_kind in array enum_range(null::silvestre.station) loop
      saved := jsonb_set(saved, array['stations', station_kind::text, 'responsibleName'], to_jsonb(name));
      saved := jsonb_set(saved, array['stations', station_kind::text, 'checkedItemIds'],
        (select jsonb_agg(id) from silvestre.items where shift = shift_kind and station = station_kind));
      saved := jsonb_set(saved, array['stations', station_kind::text, 'finalizedAt'], to_jsonb(clock_timestamp()));
      saved := public.silvestre_staff('saveChecklistRun', jsonb_build_object('run', saved, 'station', station_kind), day_two);
      if saved#>>array['stations', station_kind::text, 'finalizedAt'] is null then
        raise exception 'Station not finalized: % / %', shift_kind, station_kind;
      end if;
    end loop;
    if public.silvestre_staff('getChecklistView', jsonb_build_object('shift', shift_kind), day_two)->'run' <> saved then
      raise exception 'Same-day refresh lost completed tasks';
    end if;
  end loop;

  summary := public.silvestre_staff('getHomeSummary', '{}', day_three);
  foreach shift_kind in array enum_range(null::silvestre.shift) loop
    a := public.silvestre_staff('getChecklistView', jsonb_build_object('shift', shift_kind), day_three)->'run';
    b := public.silvestre_staff('getChecklistView', jsonb_build_object('shift', shift_kind), day_three)->'run';
    if a <> b or a->>'dateKey' <> day_three::text or summary#>>array[shift_kind::text, 'done'] <> '0' then
      raise exception 'Next-day refresh inconsistent for %', shift_kind;
    end if;
    foreach station_kind in array enum_range(null::silvestre.station) loop
      station_state := a->'stations'->station_kind::text;
      if station_state - 'revision' is distinct from '{"responsibleName":"","checkedItemIds":[],"finalizedAt":null}'::jsonb
          or summary#>array[shift_kind::text, 'stations', station_kind::text, 'finalized'] is distinct from 'false'::jsonb then
        raise exception 'Station did not reset: % / %', shift_kind, station_kind;
      end if;
    end loop;
  end loop;
end
$$;
rollback;
