-- Disposable migrated database. All changes roll back.
begin;
set local role service_role;
do $$
declare
  service_day date := '2099-12-24';
  view_data jsonb;
  run_data jsonb;
  completed jsonb;
  original_task jsonb;
  original_recipe jsonb;
  saved jsonb;
  recipe_input jsonb;
  calibration jsonb;
  malformed text;
  item_input jsonb := '{"creationId":"integrity_legacy-A.1","shift":"apertura","station":"barra","title":"Creation fixture","order":1,"required":true}';
begin
  perform public.silvestre_admin('saveStaffMember','{"name":"Identifier fixture"}',service_day);
  view_data := public.silvestre_staff('getChecklistView','{"shift":"apertura"}',service_day);
  run_data := view_data->'run';
  run_data := jsonb_set(run_data,'{stations,barra,responsibleName}','"Identifier fixture"');
  run_data := jsonb_set(run_data,'{stations,barra,checkedItemIds}',(select jsonb_agg(id) from silvestre.items where shift='apertura' and station='barra'));
  completed := public.silvestre_staff('saveChecklistRun',
    jsonb_build_object('run',jsonb_set(run_data,'{stations,barra,finalizedAt}',to_jsonb(clock_timestamp())),'station','barra'),service_day);
  select jsonb_strip_nulls(to_jsonb(i)) into original_task from silvestre.items i
    where shift='apertura' and station='barra' and required order by "order" limit 1;
  select data into original_recipe from silvestre.recipes order by id limit 1;

  -- Exact F01 exploit and other malformed creation/update IDs.
  foreach malformed in array array[' ' || (original_task->>'id') || ' ', E'\t' || (original_task->>'id'),
      (original_task->>'id') || E'\n', '', '../task', 'a/b', 'a b', repeat('x',129)] loop
    begin
      perform public.silvestre_admin('saveChecklistItem', (original_task - 'id') ||
        jsonb_build_object('creationId',malformed,'title','Overwritten task'),service_day);
      raise exception 'Malformed creation accepted';
    exception when sqlstate 'PT400' then null;
    end;
    begin
      perform public.silvestre_admin('saveChecklistItem', original_task ||
        jsonb_build_object('id',malformed,'expected',original_task,'title','Overwritten task'),service_day);
      raise exception 'Malformed update accepted';
    exception when sqlstate 'PT400' then null;
    end;
  end loop;
  begin
    perform public.silvestre_admin('saveChecklistItem',(original_task - 'id') || '{"creationId":null}',service_day);
    raise exception 'Null creation identifier accepted';
  exception when sqlstate 'PT400' then null;
  end;
  begin
    perform public.silvestre_admin('saveChecklistItem',original_task || jsonb_build_object('creationId','different','expected',original_task),service_day);
    raise exception 'Ambiguous task identifiers accepted';
  exception when sqlstate 'PT400' then null;
  end;
  begin
    perform public.silvestre_admin('saveChecklistItem',(original_task - 'id') ||
      jsonb_build_object('creationId',original_task->>'id','title','Overwritten task'),service_day);
    raise exception 'Duplicate creation ID overwritten existing task';
  exception when sqlstate 'PT409' then null;
  end;
  if (select jsonb_strip_nulls(to_jsonb(i)) from silvestre.items i where id=original_task->>'id') is distinct from original_task
      or (public.silvestre_staff('getChecklistRun','{"shift":"apertura"}',service_day)->'run') is distinct from completed then
    raise exception 'Rejected task creation changed existing finalized state';
  end if;

  recipe_input := original_recipe - 'id' - 'updatedAt';
  begin
    perform public.silvestre_admin('saveRecipe',recipe_input ||
      jsonb_build_object('creationId',' ' || (original_recipe->>'id') || ' ','title','Overwritten recipe'),service_day);
    raise exception 'Padded recipe creation accepted';
  exception when sqlstate 'PT400' then null;
  end;
  begin
    perform public.silvestre_admin('saveRecipe',recipe_input ||
      jsonb_build_object('creationId',original_recipe->>'id','title','Overwritten recipe'),service_day);
    raise exception 'Duplicate recipe overwritten';
  exception when sqlstate 'PT409' then null;
  end;
  if (select data from silvestre.recipes where id=original_recipe->>'id') is distinct from original_recipe then
    raise exception 'Rejected recipe creation changed existing data';
  end if;

  -- Even the lower-level creation functions are insert-only. A duplicate cannot
  -- replace the primary-key row when SQL is invoked by the server credential.
  begin
    perform silvestre.edit_item_catalog((original_task - 'id') || jsonb_build_object('creationId',original_task->>'id'),false);
    raise exception 'Internal task creator overwrote existing task';
  exception when unique_violation then null;
  end;
  begin
    perform silvestre.save_recipe(recipe_input || jsonb_build_object('creationId',original_recipe->>'id'));
    raise exception 'Internal recipe creator overwrote existing recipe';
  exception when unique_violation then null;
  end;

  -- Valid updates still reopen the affected station; stale/deleted writes fail.
  saved := public.silvestre_admin('saveChecklistItem',original_task ||
    jsonb_build_object('expected',original_task,'title','Legitimate mandatory edit'),service_day);
  run_data := public.silvestre_staff('getChecklistRun','{"shift":"apertura"}',service_day)->'run';
  if run_data#>>'{stations,barra,finalizedAt}' is not null or
     (run_data#>'{stations,barra,checkedItemIds}') ? (original_task->>'id') or
     run_data#>'{stations,cocina}' is distinct from completed#>'{stations,cocina}' then
    raise exception 'Legitimate mandatory edit did not reopen only the affected station';
  end if;
  begin
    perform public.silvestre_admin('saveChecklistItem',original_task || jsonb_build_object('expected',original_task),service_day);
    raise exception 'Stale task update accepted';
  exception when sqlstate 'PT409' then null;
  end;
  saved := public.silvestre_admin('saveChecklistItem',item_input,service_day);
  if saved->>'id' is distinct from item_input->>'creationId' then raise exception 'Legacy identifier changed'; end if;
  saved := public.silvestre_admin('saveChecklistItem',saved || jsonb_build_object('expected',saved,'title','Legitimate update'),service_day);
  perform public.silvestre_admin('deleteChecklistItem',jsonb_build_object('id',saved->>'id','expected',saved),service_day);
  begin
    perform public.silvestre_admin('saveChecklistItem',saved || jsonb_build_object('expected',saved),service_day);
    raise exception 'Deleted task recreated through update';
  exception when sqlstate 'PT409' then null;
  end;
  saved := public.silvestre_admin('saveRecipe',recipe_input ||
    '{"creationId":"Identifier-Recipe_1","slug":"identifier-fixture-recipe","title":"Fixture"}',service_day);
  if saved->>'id' is distinct from 'Identifier-Recipe_1' or saved ? 'creationId' then raise exception 'Creation metadata leaked'; end if;
  original_recipe := saved;
  saved := public.silvestre_admin('saveRecipe',saved ||
    jsonb_build_object('expectedUpdatedAt',saved->>'updatedAt','title','Updated fixture'),service_day);
  if saved ? 'expectedUpdatedAt' then raise exception 'Update metadata leaked'; end if;
  begin
    perform public.silvestre_admin('saveRecipe',original_recipe || jsonb_build_object('expectedUpdatedAt',original_recipe->>'updatedAt'),service_day);
    raise exception 'Stale recipe update accepted';
  exception when sqlstate 'PT409' then null;
  end;
  perform public.silvestre_admin('deleteRecipe',jsonb_build_object('id',saved->>'id','expectedUpdatedAt',saved->>'updatedAt'),service_day);
  begin
    perform public.silvestre_admin('saveRecipe',saved || jsonb_build_object('expectedUpdatedAt',saved->>'updatedAt'),service_day);
    raise exception 'Deleted recipe recreated through update';
  exception when sqlstate 'PT409' then null;
  end;
  select data into calibration from silvestre.calibration;
  begin
    perform public.silvestre_admin('saveCalibrationSpec',calibration || jsonb_build_object('id','another-calibration','expectedUpdatedAt',calibration->>'updatedAt'),service_day);
    raise exception 'Calibration identity replaced';
  exception when sqlstate 'PT409' then null;
  end;
  saved := public.silvestre_admin('saveCalibrationSpec',calibration || jsonb_build_object('ratio','1:3','expectedUpdatedAt',calibration->>'updatedAt'),service_day);
  if saved->>'id' is distinct from calibration->>'id' or saved ? 'expectedUpdatedAt' then raise exception 'Calibration metadata persisted'; end if;
  begin
    perform public.silvestre_admin('saveCalibrationSpec',calibration || jsonb_build_object('expectedUpdatedAt',calibration->>'updatedAt'),service_day);
    raise exception 'Stale calibration updated';
  exception when sqlstate 'PT409' then null;
  end;
end
$$;
rollback;
