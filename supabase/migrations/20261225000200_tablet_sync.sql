-- Read checklist definitions, staff and progress under the same lock as writes.
create or replace function public.silvestre_staff(action text, payload jsonb, service_day date)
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
    when 'getChecklistView' then
      perform pg_advisory_xact_lock(1380535382, 1);
      return resolve_run((payload->>'shift')::shift, service_day) || jsonb_build_object(
        'items', public.silvestre_staff('listChecklistItems', payload, service_day),
        'staffNames', public.silvestre_staff('listStaffNames', '{}', service_day));
    when 'saveChecklistRun' then
      perform pg_advisory_xact_lock(1380535382, 1);
      return save_run(payload, service_day);
    else raise sqlstate 'PT400' using message = 'Operación no permitida.';
  end case;
end
$$;

-- An edited checklist definition invalidates stale station writes and any
-- finalization for which the new required tasks are no longer complete.
alter function silvestre.edit_item(jsonb,boolean) rename to edit_item_catalog;
create function silvestre.edit_item(input jsonb, remove_item boolean) returns jsonb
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
revoke all on function silvestre.edit_item(jsonb,boolean) from public, anon, authenticated;
grant execute on function silvestre.edit_item(jsonb,boolean) to service_role;
