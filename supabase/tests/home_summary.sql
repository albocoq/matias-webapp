-- Disposable migrated database. All fixture changes are rolled back.
begin;
set local role service_role;
do $$
declare
  day_one date := '2099-12-24';
  day_two date := '2099-12-25';
  day_three date := '2099-12-26';
  summary jsonb;
  run_data jsonb;
  recipe jsonb;
  spec jsonb;
  task jsonb;
  kitchen_count bigint;
  rollover_count bigint;
begin
  if has_function_privilege('anon', 'public.silvestre_staff(text,jsonb,date)', 'execute')
      or has_function_privilege('authenticated', 'public.silvestre_staff(text,jsonb,date)', 'execute')
      or has_function_privilege('anon', 'silvestre.home_shift_summary(silvestre.shift,jsonb)', 'execute')
      or has_function_privilege('authenticated', 'silvestre.home_shift_summary(silvestre.shift,jsonb)', 'execute')
      or not has_function_privilege('service_role', 'public.silvestre_staff(text,jsonb,date)', 'execute')
      or not has_function_privilege('service_role', 'silvestre.home_shift_summary(silvestre.shift,jsonb)', 'execute') then
    raise exception 'Home summary RPC permissions changed';
  end if;
  begin
    perform public.silvestre_staff('getSnapshot', '{}', day_one);
    raise exception 'Admin snapshot accessible through staff RPC';
  exception when sqlstate 'PT400' then null;
  end;
  begin
    perform public.silvestre_staff('getHomeSummary', '{"dateKey":"2099-12-25"}', day_one);
    raise exception 'Unexpected Home summary payload accepted';
  exception when sqlstate 'PT400' then null;
  end;

  delete from silvestre.runs;
  delete from silvestre.items;
  insert into silvestre.items(id,shift,station,title,"order",required) values
    ('home-a','apertura','barra','Bar required',1,true),
    ('home-b','apertura','cocina','Kitchen required',1,true),
    ('home-c','apertura','barra','Bar optional',2,false),
    ('home-d','cierre','barra','Closing required',1,true);
  perform public.silvestre_admin('saveStaffMember','{"name":"Home summary fixture"}',day_one);

  summary := public.silvestre_staff('getHomeSummary','{}',day_one);
  if summary->'apertura' is distinct from
      '{"done":0,"total":3,"nextTitle":"Bar required","stations":{"barra":{"done":0,"total":2,"finalized":false},"cocina":{"done":0,"total":1,"finalized":false}}}'::jsonb
      or summary->'cierre' is distinct from
      '{"done":0,"total":1,"nextTitle":"Closing required","stations":{"barra":{"done":0,"total":1,"finalized":false},"cocina":{"done":0,"total":0,"finalized":false}}}'::jsonb then
    raise exception 'Initial or empty station summary incorrect: %', summary;
  end if;
  if (select count(*) from silvestre.runs where day=day_one) <> 2 then
    raise exception 'First Home request did not initialize both runs';
  end if;

  select count(*) into kitchen_count from silvestre.recipes where data->>'category' <> 'barra';
  spec := public.silvestre_staff('getCalibrationSpec','{}',day_one);
  if (summary->>'kitchenRecipeCount')::bigint is distinct from kitchen_count
      or summary->'calibration' is distinct from jsonb_build_object('ratio',spec->'ratio',
        'metrics',(select jsonb_agg(jsonb_build_object('key',m->'key','target',m->'target','unit',m->'unit')) from jsonb_array_elements(spec->'metrics') m))
      or (summary - array['apertura','cierre','calibration','kitchenRecipeCount']) <> '{}'::jsonb then
    raise exception 'Unexpected or missing Home data';
  end if;

  -- Both old staff operations and writes remain available.
  run_data := public.silvestre_staff('getChecklistRun','{"shift":"apertura"}',day_one)->'run';
  run_data := jsonb_set(run_data,'{stations,barra,responsibleName}','"Home summary fixture"');
  run_data := jsonb_set(run_data,'{stations,barra,checkedItemIds}','["home-a"]');
  run_data := jsonb_set(run_data,'{stations,barra,finalizedAt}',to_jsonb(clock_timestamp()));
  perform public.silvestre_staff('saveChecklistRun',jsonb_build_object('run',run_data,'station','barra'),day_one);
  summary := public.silvestre_staff('getHomeSummary','{}',day_one);
  if summary->'apertura' is distinct from
      '{"done":1,"total":3,"nextTitle":"Kitchen required","stations":{"barra":{"done":1,"total":2,"finalized":true},"cocina":{"done":0,"total":1,"finalized":false}}}'::jsonb then
    raise exception 'Optional task or finalization semantics changed: %', summary;
  end if;

  select jsonb_strip_nulls(to_jsonb(i)) into task from silvestre.items i where id='home-c';
  perform public.silvestre_admin('saveChecklistItem',task || jsonb_build_object('expected',task,'required',true),day_one);
  summary := public.silvestre_staff('getHomeSummary','{}',day_one);
  if summary#>'{apertura,stations,barra,finalized}' is distinct from 'false'::jsonb then
    raise exception 'Required-task edit not reflected';
  end if;

  select data into recipe from silvestre.recipes where data->>'category'='barra' limit 1;
  perform public.silvestre_admin('saveRecipe',recipe || jsonb_build_object('expectedUpdatedAt',recipe->>'updatedAt','category','mise-en-place'),day_one);
  perform public.silvestre_admin('saveCalibrationSpec',spec || jsonb_build_object('expectedUpdatedAt',spec->>'updatedAt','ratio','1:3'),day_one);
  summary := public.silvestre_staff('getHomeSummary','{}',day_one);
  if (summary->>'kitchenRecipeCount')::bigint is distinct from kitchen_count + 1
      or summary#>>'{calibration,ratio}' is distinct from '1:3' then
    raise exception 'Catalog counts or calibration not refreshed';
  end if;

  -- A stale date for either shift must roll back both resolutions and their history.
  perform public.silvestre_staff('getChecklistRun','{"shift":"cierre"}',day_three);
  select count(*) into rollover_count from silvestre.history where change->>'kind'='rollover';
  begin
    perform public.silvestre_staff('getHomeSummary','{}',day_two);
    raise exception 'Stale Home date accepted';
  exception when sqlstate 'PT409' then null;
  end;
  if (select day from silvestre.runs where shift='apertura') is distinct from day_one
      or (select count(*) from silvestre.history where change->>'kind'='rollover') <> rollover_count then
    raise exception 'Failed Home request partially rolled over';
  end if;

  summary := public.silvestre_staff('getHomeSummary','{}',day_three);
  if summary#>'{apertura,done}' is distinct from '0'::jsonb
      or summary#>'{cierre,done}' is distinct from '0'::jsonb
      or summary#>'{apertura,stations,barra,finalized}' is distinct from 'false'::jsonb
      or (select count(*) from silvestre.runs where day=day_three) <> 2
      or (select count(*) from silvestre.history where change->>'kind'='rollover') <> rollover_count + 2 then
    raise exception 'Daily reset or rollover history incorrect';
  end if;
  if public.silvestre_staff('getHomeSummary','{}',day_three) is distinct from summary
      or (select count(*) from silvestre.history where change->>'kind'='rollover') <> rollover_count + 2 then
    raise exception 'Repeat polling changed data or history';
  end if;
end
$$;
rollback;
