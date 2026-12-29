-- 005 · Uso, energía y costo en Historial.
-- Claude, 2026-12-27. Solo agrega una tabla y una función: no borra ni cambia datos,
-- y el firmware no la usa.

-- Preferencias de la app. La tarifa empieza en 0,10 USD/kWh, un valor típico; se cambia en Ajustes.
create table public.preferences (
  device_id uuid primary key references public.devices on delete cascade,
  room_name text check (length(room_name) between 1 and 100),
  electricity_rate_usd_per_kwh numeric(6,4) not null default 0.10
    check (electricity_rate_usd_per_kwh >= 0 and electricity_rate_usd_per_kwh <= 10)
);
alter table public.preferences enable row level security;
create policy owner_all on public.preferences for all to authenticated using (
  exists (select 1 from public.devices d where d.id = device_id and d.owner_id = (select auth.uid())))
  with check (
  exists (select 1 from public.devices d where d.id = device_id and d.owner_id = (select auth.uid())));
revoke all on public.preferences from public, anon, authenticated;
grant select, insert, update on public.preferences to authenticated;

-- Segundos medidos y segundos enfriando, en los mismos tramos que brisa_history.
-- Misma regla que el backend local: diferencia cuarto - salida de 4 °C o más es en marcha,
-- 2 °C o menos es en reposo, y entre medio sigue lo anterior si no hubo un corte.
-- Los huecos de más de 90 s no se cuentan. p_days = 14 sirve para comparar dos semanas.
create function public.brisa_usage(p_device uuid, p_days integer)
returns table("from" timestamptz, observed_seconds real, active_seconds real, power boolean, target_c real)
language sql stable security invoker set search_path = '' as $$
  with span as (
    select case p_days when 1 then interval '30 minutes'
      when 30 then interval '12 hours' else interval '3 hours' end as step
  ), sample as (
    select t.ts, t.room_c - t.supply_c as delta,
      extract(epoch from lead(t.ts) over w - t.ts) as ahead,
      coalesce(extract(epoch from t.ts - lag(t.ts) over w) > 90, true)
        or t.room_c is null or t.supply_c is null as fresh
    from public.telemetry t
    where p_days in (1, 7, 14, 30) and t.device_id = p_device
      and t.ts >= now() - make_interval(days => p_days)
    window w as (order by t.ts)
  ), marked as (
    select *, case when delta >= 4 then 1 when delta <= 2 then 0 end as state,
      -- Cada lectura clara, o cada corte, abre un grupo; las dudosas heredan el suyo.
      count(*) filter (where fresh or delta >= 4 or delta <= 2) over (order by ts) as grp
    from sample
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
revoke all on function public.brisa_usage(uuid, integer) from public, anon, authenticated;
grant execute on function public.brisa_usage(uuid, integer) to authenticated;
