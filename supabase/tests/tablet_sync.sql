-- Run on a disposable migrated database. All fixture changes are rolled back.
begin;
do $$
declare
  day_one date := '2099-12-24';
  day_two date := '2099-12-25';
  a jsonb;
  b jsonb;
  saved jsonb;
  item_id text;
  name text := 'Sync test';
  fixture jsonb;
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
end
$$;
rollback;
