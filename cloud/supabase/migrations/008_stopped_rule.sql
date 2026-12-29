-- 008 · Regla de apagado que no depende de que el cuarto se caliente.
-- Claude, 2026-12-29. Solo reemplaza la función de 007; no borra datos ni envía órdenes al aire.
-- El 28 volvió la luz con el cuarto ya caliente y alguien apagó el aire: el cuarto subió 0,3 °C y la 007,
-- que pedía 0,5 °C, lo dejó como encendido toda la noche.
--  stopped, con Brisa en Frío y la salida a menos de 3 °C del cuarto, sin que el cuarto baje ni se seque:
--    30 min si el cuarto está 2 °C o más sobre el objetivo;
--    60 min si está 1 °C o más sobre el objetivo, o si el objetivo no se conoce;
--    30 min con objetivo desconocido si además el cuarto sube 1 °C y 5 puntos de humedad.
--  running y probe no cambian.
create or replace function public.brisa_check_sensors(p_device uuid, p_at timestamptz, p_target jsonb, p_since timestamptz, p_known boolean)
returns table(kind text, detail jsonb, started timestamptz)
language sql stable set search_path = '' as $$
  with half as (
    select t.*, row_number() over (order by t.ts desc) as n from public.telemetry t
    where t.device_id = p_device and t.ts > p_at - interval '30 minutes' and t.ts <= p_at
  ), last as (select * from half where n = 1), idle as (
    select count(*) as n, min(ts) as since, max(room_c - supply_c) as gap,
      (array_agg(ts order by room_c, ts desc))[1] as coolest, max(room_c) as top, max(room_rh_pct) as damp,
      (array_agg(room_c order by ts))[1] as room, (array_agg(room_rh_pct order by ts))[1] as rh
    from half where room_c is not null and supply_c is not null and room_rh_pct is not null
  ), hour as (
    select count(*) as n, min(t.ts) as since, max(t.room_c - t.supply_c) as gap, max(t.room_c) as top, max(t.room_rh_pct) as damp
    from public.telemetry t where t.device_id = p_device and t.ts > p_at - interval '60 minutes' and t.ts <= p_at
      and t.room_c is not null and t.supply_c is not null and t.room_rh_pct is not null
  ), past as (
    select max(room_c) as room, max(room_rh_pct) as rh, max(room_c - supply_c) as gap, count(*) as n from half
    where ts > p_at - interval '20 minutes' and room_c is not null and supply_c is not null and room_rh_pct is not null
  )
  select 'running', jsonb_build_object('supply_c', last.supply_c, 'room_c', last.room_c),
      -- Desde la primera lectura fría de esta racha, sin pasar del apagado que Brisa conocía.
      greatest(p_since + interval '1 second', (select min(t.ts) from public.telemetry t where t.device_id = p_device and t.ts <= p_at
        and t.ts > p_since and t.ts > coalesce((select max(w.ts) from public.telemetry w where w.device_id = p_device
          and w.ts > p_since and w.ts <= p_at and w.room_c - w.supply_c < 4), p_since)))
    from last where not (p_target->>'power')::boolean and p_since < p_at - interval '15 minutes'
      and (select count(*) from half where n <= 3 and supply_c < 14 and ts > p_at - interval '5 minutes') = 3
  union all
  select 'stopped', jsonb_build_object('supply_c', last.supply_c, 'room_c', last.room_c), (
      -- Desde la última salida bien fría. Si después el cuarto se secó, la sonda no estaba en su sitio
      -- y la hora la marca el punto más fresco del cuarto.
      select case when min(t.room_rh_pct) >= (array_agg(t.room_rh_pct order by t.ts))[1] - 5 then min(t.ts) else idle.coolest end
      from public.telemetry t where t.device_id = p_device and t.ts <= p_at and t.ts > coalesce((select max(w.ts)
        from public.telemetry w where w.device_id = p_device and w.ts > p_since and w.ts <= p_at and w.room_c - w.supply_c >= 8), p_since))
    from last, idle, hour where (p_target->>'power')::boolean and p_target->>'mode' = 'cool' and (
      (p_known and p_since < p_at - interval '30 minutes' and idle.n >= 20 and idle.since < p_at - interval '25 minutes'
        and idle.gap < 3 and last.room_c >= (p_target->>'target_c')::real + 2
        and idle.top - last.room_c < 0.3 and idle.damp - last.room_rh_pct < 3)
      or (p_since < p_at - interval '60 minutes' and hour.n >= 40 and hour.since < p_at - interval '55 minutes'
        and hour.gap < 3 and (not p_known or last.room_c >= (p_target->>'target_c')::real + 1)
        and hour.top - last.room_c < 0.4 and hour.damp - last.room_rh_pct < 3)
      or (not p_known and p_since < p_at - interval '30 minutes' and idle.n >= 20 and idle.since < p_at - interval '25 minutes'
        and idle.gap < 3 and last.room_c - idle.room >= 1 and last.room_rh_pct - idle.rh >= 5))
  union all
  select 'probe', jsonb_build_object('supply_c', last.supply_c, 'room_c', last.room_c,
      'room_drop_c', round((past.room - last.room_c)::numeric, 1)), null
    from last, past where past.n >= 12 and past.room - last.room_c >= 1.2 and past.rh - last.room_rh_pct >= 10 and past.gap < 3
$$;
