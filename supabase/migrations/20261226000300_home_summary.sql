-- Return only Home card fields from the two resolved runs and current catalog.
-- All callers must hold the existing run/catalog transaction lock.
create function silvestre.home_shift_summary(s silvestre.shift, station_state jsonb)
returns jsonb language sql stable security invoker set search_path = pg_catalog, silvestre as $$
  with task_progress as (
    select i.id, i.station, i.title, i."order",
      (station_state->i.station::text->'checkedItemIds') ? i.id as checked
    from items i where i.shift = s
  )
  select jsonb_build_object(
    'done', count(*) filter (where checked),
    'total', count(*),
    'nextTitle', (select title from task_progress where not checked order by "order", id limit 1),
    'stations', jsonb_build_object(
      'barra', jsonb_build_object(
        'done', count(*) filter (where station = 'barra' and checked),
        'total', count(*) filter (where station = 'barra'),
        'finalized', station_state#>>'{barra,finalizedAt}' is not null),
      'cocina', jsonb_build_object(
        'done', count(*) filter (where station = 'cocina' and checked),
        'total', count(*) filter (where station = 'cocina'),
        'finalized', station_state#>>'{cocina,finalizedAt}' is not null)))
  from task_progress
$$;
revoke all on function silvestre.home_shift_summary(silvestre.shift,jsonb) from public, anon, authenticated;
grant execute on function silvestre.home_shift_summary(silvestre.shift,jsonb) to service_role;

-- Extend the existing staff RPC without changing any deployed operation.
create or replace function public.silvestre_staff(action text, payload jsonb, service_day date)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, silvestre as $$
begin
  case action
    when 'getHomeSummary' then
      if payload is distinct from '{}'::jsonb or service_day is null then
        raise sqlstate 'PT400' using message = 'Datos inválidos.';
      end if;
      -- The server supplies one Europe/Madrid date for both runs.
      -- Use the same lock as checklist and catalog writes, once per summary.
      perform pg_advisory_xact_lock(1380535382, 1);
      perform resolve_run('apertura', service_day);
      perform resolve_run('cierre', service_day);
      return jsonb_build_object(
        'apertura', (select home_shift_summary(shift, stations) from runs where shift = 'apertura'),
        'cierre', (select home_shift_summary(shift, stations) from runs where shift = 'cierre'),
        'calibration', (select jsonb_build_object(
          'ratio', data->'ratio',
          'metrics', (select jsonb_agg(jsonb_build_object('key', metric->'key',
            'target', metric->'target', 'unit', metric->'unit') order by position)
            from jsonb_array_elements(data->'metrics') with ordinality as m(metric, position)))
          from calibration),
        'kitchenRecipeCount', (select count(*) from recipes where data->>'category' is distinct from 'barra'));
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

revoke all on function public.silvestre_staff(text,jsonb,date) from public, anon, authenticated;
grant execute on function public.silvestre_staff(text,jsonb,date) to service_role;
