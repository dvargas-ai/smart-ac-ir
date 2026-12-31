-- 009 · Uso y costo cuentan solo cuando trabaja el compresor.
-- Claude, 2026-12-30. Reemplaza la función brisa_usage de la 005: no cambia tablas ni datos.
--
-- La 005 daba por «en marcha» cualquier salida 4 °C más fría que el cuarto. Pero al parar el
-- compresor la salida sigue fría varios minutos, y esos también se cobraban.
-- Ahora manda cómo se mueve la salida de una lectura a la siguiente (una por minuto):
--   trabaja:  baja 1 °C o más, o sigue estable y 10 °C o más bajo el cuarto.
--   descansa: sube 1,5 °C o más, o está a 2 °C o menos del cuarto.
--   lo demás: sigue como estaba. Tras un corte de más de 90 s se empieza de nuevo.
-- Es la misma regla de data-science/src/climate_ds/real/clean.py.
create or replace function public.brisa_usage(p_device uuid, p_days integer)
returns table("from" timestamptz, observed_seconds real, active_seconds real, power boolean, target_c real)
language sql stable security invoker set search_path = '' as $$
  with span as (
    select case p_days when 1 then interval '30 minutes'
      when 30 then interval '12 hours' else interval '3 hours' end as step
  ), sample as (
    select t.ts, t.room_c - t.supply_c as delta,
      extract(epoch from lead(t.ts) over w - t.ts) as ahead,
      coalesce(extract(epoch from t.ts - lag(t.ts) over w) > 90, true)
        or t.room_c is null or t.supply_c is null as fresh,
      t.supply_c - lag(t.supply_c) over w as raw_change
    from public.telemetry t
    where p_days in (1, 7, 14, 30) and t.device_id = p_device
      and t.ts >= now() - make_interval(days => p_days)
    window w as (order by t.ts)
  ), signal as (
    select ts, ahead, fresh, case
      when delta <= 2 or change >= 1.5 then 0
      when change <= -1 or (abs(change) < 0.5 and delta >= 10) then 1 end as state
    from (select *, case when fresh then 0 else coalesce(raw_change, 0) end as change from sample) s
  ), marked as (
    -- Cada señal clara, o cada corte, abre un grupo; lo demás hereda el suyo.
    select *, count(*) filter (where fresh or state is not null) over (order by ts) as grp from signal
  ), known as (
    select ts, ahead, max(state) over (partition by grp) as state from marked
  ), slot as (
    select date_bin(span.step, k.ts, '2000-01-01 00:00+00'::timestamptz) as bucket, span.step,
      coalesce(sum(k.ahead) filter (where k.ahead <= 90 and k.state is not null), 0)::real as observed,
      coalesce(sum(k.ahead) filter (where k.ahead <= 90 and k.state = 1), 0)::real as active
    from known k cross join span group by bucket, span.step
  )
  select slot.bucket, slot.observed, slot.active, last.power, last.target_c
  from slot left join lateral (
    select (h.target->>'power')::boolean as power,
      case when (h.target->>'power')::boolean and h.target->>'mode' = 'cool'
        then (h.target->>'target_c')::real end as target_c
    from public.state_history h
    where h.device_id = p_device and h.occurred_at < slot.bucket + slot.step
    order by h.occurred_at desc limit 1
  ) last on true
  order by slot.bucket
$$;
