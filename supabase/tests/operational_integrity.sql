-- Disposable migrated database. All fixture writes roll back.
begin;
do $$
declare
  day_one date := '2099-12-24';
  day_two date := '2099-12-25';
  r jsonb;
  view_data jsonb;
  task jsonb;
  original jsonb;
  changed jsonb;
  old_cocina jsonb;
  optional_task jsonb;
  recipe jsonb;
  calibration jsonb;
  page jsonb;
  next_page jsonb;
  fixture_id text := 'integrity-task';
  task_id text;
begin
  perform public.silvestre_admin('saveStaffMember', '{"name":"Integrity A"}', day_one);
  perform public.silvestre_admin('saveStaffMember', '{"name":"Integrity B"}', day_one);
  -- The example catalog may have only one bar task; ensure a real reorder.
  perform public.silvestre_admin('saveChecklistItem',
    '{"creationId":"integrity-reorder-fixture","shift":"apertura","station":"barra","title":"Reorder fixture","order":10000,"required":false}', day_one);
  view_data := public.silvestre_staff('getChecklistView', '{"shift":"apertura"}', day_one);
  r := view_data->'run';
  old_cocina := r#>'{stations,cocina}';
  r := jsonb_set(r, '{stations,barra,responsibleName}', '"Integrity A"');
  r := jsonb_set(r, '{stations,barra,checkedItemIds}', (select jsonb_agg(id) from silvestre.items where shift='apertura' and station='barra'));
  r := public.silvestre_staff('saveChecklistRun', jsonb_build_object('run',r,'station','barra'), day_one);
  perform public.silvestre_admin('deleteStaffMember', '{"name":"Integrity A"}', day_one);
  begin
    perform public.silvestre_staff('saveChecklistRun', jsonb_build_object('run',jsonb_set(r,'{stations,barra,finalizedAt}',to_jsonb(clock_timestamp())),'station','barra'), day_one);
    raise exception 'Deleted employee could finalize';
  exception when sqlstate 'PT400' then null;
  end;
  r := jsonb_set(r,'{stations,barra,responsibleName}','"Integrity B"');
  r := public.silvestre_staff('saveChecklistRun',jsonb_build_object('run',r,'station','barra'),day_one);
  r := public.silvestre_staff('saveChecklistRun',jsonb_build_object('run',jsonb_set(r,'{stations,barra,finalizedAt}',to_jsonb(clock_timestamp())),'station','barra'),day_one);
  perform public.silvestre_admin('saveStaffMember','{"previousName":"Integrity B","name":"Integrity Renamed"}',day_one);
  if (public.silvestre_staff('getChecklistRun','{"shift":"apertura"}',day_one)#>>'{run,stations,barra,responsibleName}') is distinct from 'Integrity B' then
    raise exception 'Finalized name rewritten';
  end if;
  begin
    perform public.silvestre_staff('saveChecklistRun',jsonb_build_object('run',jsonb_set(r,'{stations,barra,responsibleName}','"Integrity Renamed"'),'station','barra'),day_one);
    raise exception 'Finalized responsible changed';
  exception when sqlstate 'PT409' then null;
  end;
  begin
    perform public.silvestre_staff('saveChecklistRun',jsonb_build_object('run',jsonb_set(jsonb_set(r,'{stations,barra,responsibleName}','"Integrity Renamed"'),'{stations,barra,finalizedAt}','null'),'station','barra'),day_one);
    raise exception 'Combined reopen and change allowed';
  exception when sqlstate 'PT409' then null;
  end;
  r := public.silvestre_staff('saveChecklistRun',jsonb_build_object('run',jsonb_set(r,'{stations,barra,finalizedAt}','null'),'station','barra'),day_one);
  r := public.silvestre_staff('saveChecklistRun',jsonb_build_object('run',jsonb_set(r,'{stations,barra,responsibleName}','"Integrity Renamed"'),'station','barra'),day_one);
  r := public.silvestre_staff('saveChecklistRun',jsonb_build_object('run',jsonb_set(r,'{stations,barra,finalizedAt}',to_jsonb(clock_timestamp())),'station','barra'),day_one);
  select jsonb_strip_nulls(to_jsonb(i)) into task from silvestre.items i where shift='apertura' and station='barra' and required order by "order" limit 1;
  task_id := task->>'id';
  original := task;
  task := public.silvestre_admin('saveChecklistItem', task || jsonb_build_object('expected',task,'order',2),day_one);
  r := public.silvestre_staff('getChecklistRun','{"shift":"apertura"}',day_one)->'run';
  if r#>>'{stations,barra,finalizedAt}' is null or not (r#>'{stations,barra,checkedItemIds}') ? task_id then
    raise exception 'Reorder invalidated completion';
  end if;
  begin
    perform public.silvestre_admin('saveChecklistItem',original || jsonb_build_object('expected',original,'title','Stale task'),day_one);
    raise exception 'Stale checklist edit accepted';
  exception when sqlstate 'PT409' then null;
  end;
  task := public.silvestre_admin('saveChecklistItem',task || jsonb_build_object('expected',task,'notes','Substantive new instructions'),day_one);
  r := public.silvestre_staff('getChecklistRun','{"shift":"apertura"}',day_one)->'run';
  if r#>>'{stations,barra,finalizedAt}' is not null or (r#>'{stations,barra,checkedItemIds}') ? task_id
      or r#>'{stations,cocina}' is distinct from old_cocina then
    raise exception 'Substantive change failed to invalidate only affected station';
  end if;
  optional_task := public.silvestre_admin('saveChecklistItem',
    '{"creationId":"integrity-optional","shift":"apertura","station":"barra","title":"Optional fixture","order":10000,"required":false}',day_one);
  r := public.silvestre_staff('getChecklistRun','{"shift":"apertura"}',day_one)->'run';
  r := jsonb_set(r,'{stations,barra,checkedItemIds}',(select jsonb_agg(id) from silvestre.items where shift='apertura' and station='barra'));
  r := public.silvestre_staff('saveChecklistRun',jsonb_build_object('run',jsonb_set(r,'{stations,barra,finalizedAt}',to_jsonb(clock_timestamp())),'station','barra'),day_one);
  optional_task := public.silvestre_admin('saveChecklistItem',optional_task || jsonb_build_object('expected',optional_task,'required',true),day_one);
  r := public.silvestre_staff('getChecklistRun','{"shift":"apertura"}',day_one)->'run';
  if r#>>'{stations,barra,finalizedAt}' is not null or (r#>'{stations,barra,checkedItemIds}') ? 'integrity-optional' then
    raise exception 'Newly mandatory task kept stale check';
  end if;
  r := jsonb_set(r,'{stations,barra,checkedItemIds}',(select jsonb_agg(id) from silvestre.items where shift='apertura' and station='barra'));
  r := public.silvestre_staff('saveChecklistRun',jsonb_build_object('run',jsonb_set(r,'{stations,barra,finalizedAt}',to_jsonb(clock_timestamp())),'station','barra'),day_one);
  optional_task := public.silvestre_admin('saveChecklistItem',optional_task || jsonb_build_object('expected',optional_task,'required',false),day_one);
  r := public.silvestre_staff('getChecklistRun','{"shift":"apertura"}',day_one)->'run';
  if r#>>'{stations,barra,finalizedAt}' is null or not (r#>'{stations,barra,checkedItemIds}') ? 'integrity-optional' then
    raise exception 'Relaxing a requirement reopened valid finalization';
  end if;
  begin
    perform public.silvestre_admin('saveStaffMember','{"previousName":"Integrity B","name":"Stale rename"}',day_one);
    raise exception 'Stale employee edit accepted';
  exception when sqlstate 'PT409' then null;
  end;

  -- Edit on the next day before either tablet reads that shift.
  changed := public.silvestre_admin('saveChecklistItem',task || jsonb_build_object('expected',task,'title','Tomorrow instructions'),day_two);
  if not exists (select from silvestre.history where change->>'kind'='rollover' and change->>'day'=day_one::text
      and change->>'station'='barra' and change#>>'{before,finalizedAt}' is not null
      and change#>>'{before,responsibleName}'='Integrity Renamed'
      and exists (select from jsonb_array_elements(change->'tasks') t where t->>'id'=task_id and t->>'title'=task->>'title')) then
    raise exception 'Yesterday completion or original task title not archived';
  end if;
  if not exists (select from silvestre.history where change#>>'{after,responsibleName}'='Integrity B' and change#>>'{after,finalizedAt}' is not null) then
    raise exception 'Historical employee name lost';
  end if;

  task := public.silvestre_admin('saveChecklistItem',jsonb_build_object('creationId',fixture_id,'shift','apertura','station','barra','title','Creation fixture','order',1,'required',true),day_two);
  begin
    perform public.silvestre_admin('saveChecklistItem',jsonb_build_object('creationId',fixture_id,'shift','apertura','station','barra','title','Creation fixture','order',1,'required',true),day_two);
    raise exception 'Duplicate creation accepted';
  exception when sqlstate 'PT409' then null;
  end;
  perform public.silvestre_admin('deleteChecklistItem',jsonb_build_object('id',fixture_id,'expected',task),day_two);
  begin
    perform public.silvestre_admin('saveChecklistItem',task || jsonb_build_object('expected',task),day_two);
    raise exception 'Deleted checklist task recreated';
  exception when sqlstate 'PT409' then null;
  end;
  select data into recipe from silvestre.recipes limit 1;
  changed := public.silvestre_admin('saveRecipe',recipe || jsonb_build_object('expectedUpdatedAt',recipe->>'updatedAt','title','Edited recipe'),day_two);
  begin
    perform public.silvestre_admin('saveRecipe',recipe || jsonb_build_object('expectedUpdatedAt',recipe->>'updatedAt'),day_two);
    raise exception 'Stale recipe edit accepted';
  exception when sqlstate 'PT409' then null;
  end;
  begin
    perform public.silvestre_admin('deleteRecipe',jsonb_build_object('id',recipe->>'id','expectedUpdatedAt',recipe->>'updatedAt'),day_two);
    raise exception 'Stale recipe deletion accepted';
  exception when sqlstate 'PT409' then null;
  end;
  perform public.silvestre_admin('deleteRecipe',jsonb_build_object('id',changed->>'id','expectedUpdatedAt',changed->>'updatedAt'),day_two);
  begin
    perform public.silvestre_admin('saveRecipe',changed || jsonb_build_object('expectedUpdatedAt',changed->>'updatedAt'),day_two);
    raise exception 'Deleted recipe recreated';
  exception when sqlstate 'PT409' then null;
  end;
  select data into calibration from silvestre.calibration;
  perform public.silvestre_admin('saveCalibrationSpec',calibration || jsonb_build_object('expectedUpdatedAt',calibration->>'updatedAt','ratio','1:3'),day_two);
  begin
    perform public.silvestre_admin('saveCalibrationSpec',calibration || jsonb_build_object('expectedUpdatedAt',calibration->>'updatedAt'),day_two);
    raise exception 'Stale calibration accepted';
  exception when sqlstate 'PT409' then null;
  end;

  insert into silvestre.history (happened_at,change)
    select '2080-01-01T00:00:00Z'::timestamptz, jsonb_build_object('kind','staff','before',null,'after',i::text)
    from generate_series(1,205) i;
  page := public.silvestre_admin('listHistory','{"start":"2080-01-01T00:00:00Z","end":"2080-02-01T00:00:00Z"}',day_two);
  next_page := public.silvestre_admin('listHistory','{"start":"2080-01-01T00:00:00Z","end":"2080-02-01T00:00:00Z","offset":200}',day_two);
  if jsonb_array_length(page) <> 200 or jsonb_array_length(next_page) <> 5 or page->0->>'after' <> '205'
      or next_page->0->>'after' <> '5' then raise exception 'History pagination incorrect'; end if;
  begin
    perform public.silvestre_admin('listHistory','{"start":"2080-01-01","end":"2080-03-01"}',day_two);
    raise exception 'Unbounded history accepted';
  exception when sqlstate 'PT400' then null;
  end;
end
$$;
rollback;
