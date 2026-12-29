-- 007 · El estado sigue a los sensores cuando Brisa no oyó el cambio.
-- Claude, 2026-12-27. No borra datos ni envía órdenes al aire: solo corrige lo que Brisa cree.
-- Un estado con origen «sensor» es una deducción: se sabe si enfría o no, pero no la temperatura elegida.
alter table public.device_state drop constraint device_state_source_check;
alter table public.device_state add constraint device_state_source_check
  check (source in ('app', 'remote', 'schedule', 'safety', 'timer', 'sensor'));
alter table public.alerts drop constraint alerts_kind_check;
alter table public.alerts add constraint alerts_kind_check check (kind in ('remote', 'running', 'stopped', 'probe'));

-- Reemplaza a la de 006. Devuelve también desde cuándo parece haber cambiado.
--  running: Brisa lo tiene apagado hace más de 15 min y tres lecturas seguidas bajan de 14 °C.
--  stopped: Brisa lo tiene en Frío, pero en 30 min la salida no se separó del cuarto, el cuarto subió
--    y se humedeció, y sigue 2 °C o más sobre el objetivo. Si el objetivo no se conoce, pide una subida mayor.
--  probe: en 20 min el cuarto se enfría y se seca, pero la sonda no se separa del cuarto.
drop function public.brisa_check_sensors(uuid, timestamptz, boolean, timestamptz);
create function public.brisa_check_sensors(p_device uuid, p_at timestamptz, p_target jsonb, p_since timestamptz, p_known boolean)
returns table(kind text, detail jsonb, started timestamptz)
language sql stable set search_path = '' as $$
  with half as (
    select t.*, row_number() over (order by t.ts desc) as n from public.telemetry t
    where t.device_id = p_device and t.ts > p_at - interval '30 minutes' and t.ts <= p_at
  ), last as (select * from half where n = 1), idle as (
    select count(*) as n, min(ts) as since, max(room_c - supply_c) as gap,
      -- Al apagarse, el cuarto deja de bajar: su punto más fresco marca la hora.
      (array_agg(ts order by room_c, ts desc))[1] as coolest,
      (array_agg(room_c order by ts))[1] as room, (array_agg(room_rh_pct order by ts))[1] as rh
    from half where room_c is not null and supply_c is not null and room_rh_pct is not null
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
  select 'stopped', jsonb_build_object('supply_c', last.supply_c, 'room_c', last.room_c,
      'room_rise_c', round((last.room_c - idle.room)::numeric, 1)), idle.coolest
    from last, idle where (p_target->>'power')::boolean and p_target->>'mode' = 'cool' and p_since < p_at - interval '30 minutes'
      and idle.n >= 20 and idle.since < p_at - interval '25 minutes' and idle.gap < 3
      and case when p_known then last.room_c >= (p_target->>'target_c')::real + 2
          and last.room_c - idle.room >= 0.5 and last.room_rh_pct - idle.rh >= 3
        else last.room_c - idle.room >= 1 and last.room_rh_pct - idle.rh >= 5 end
  union all
  select 'probe', jsonb_build_object('supply_c', last.supply_c, 'room_c', last.room_c,
      'room_drop_c', round((past.room - last.room_c)::numeric, 1)), null
    from last, past where past.n >= 12 and past.room - last.room_c >= 1.2 and past.rh - last.room_rh_pct >= 10 and past.gap < 3
$$;

create or replace function public.brisa_alert_sensors() returns trigger
language plpgsql security definer set search_path = '' as $$
declare state public.device_state; seen record; known jsonb;
begin
  -- Las lecturas guardadas durante un corte de Internet no avisan tarde ni cambian el estado.
  if new.ts < now() - interval '10 minutes' then return null; end if;
  select * into state from public.device_state where device_id = new.device_id;
  if not found then return null; end if;
  for seen in select * from public.brisa_check_sensors(
    new.device_id, new.ts, state.target, state.occurred_at, state.source <> 'sensor') loop
    -- Un solo aviso por cada cambio, y como mucho uno de la sonda cada 12 horas.
    if not exists (select 1 from public.alerts a where a.device_id = new.device_id and a.kind = seen.kind
      and a.updated_at > case seen.kind when 'probe' then now() - interval '12 hours' else state.occurred_at end) then
      insert into public.alerts(device_id, kind, occurred_at, detail)
        values (new.device_id, seen.kind, new.ts, seen.detail);
    end if;
    if seen.kind <> 'probe' then
      -- La temperatura es la última conocida, solo como referencia para la app.
      select h.target into known from public.state_history h where h.device_id = new.device_id
        and (h.target->>'power')::boolean and h.target->>'mode' = 'cool' order by h.occurred_at desc limit 1;
      -- Si justo llegó un cambio real, ese manda.
      update public.device_state set event_id = gen_random_uuid(), command_id = null, source = 'sensor',
        target = coalesce(known, state.target) || jsonb_build_object('power', seen.kind = 'running', 'mode', 'cool'),
        occurred_at = seen.started, timer_ends_at = null
        where device_id = new.device_id and event_id = state.event_id;
    end if;
  end loop;
  return null;
exception when others then
  raise warning 'Aviso de los sensores: %', sqlerrm;
  return null;
end $$;

create or replace function public.brisa_claim_alert(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.alerts; p public.preferences; clock time := (now() at time zone 'America/Guayaquil')::time;
begin
  update public.alerts set pushed = revision where id = p_id and pushed < revision returning * into a;
  if not found then return null; end if;
  select * into p from public.preferences where device_id = a.device_id;
  if found and not (case a.kind when 'remote' then p.notify_remote when 'probe' then p.notify_probe
    else p.notify_running end) then return null; end if;
  return jsonb_build_object(
    'alert', jsonb_build_object('id', a.id, 'kind', a.kind, 'occurred_at', a.occurred_at, 'detail', a.detail, 'revision', a.revision),
    'silent', coalesce(p.quiet_on and case when p.quiet_from <= p.quiet_to then clock >= p.quiet_from and clock < p.quiet_to
      else clock >= p.quiet_from or clock < p.quiet_to end, false),
    'keys', (select jsonb_build_object('public', c.public_key, 'jwk', c.private_jwk) from public.push_config c),
    'phones', coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      from public.push_subscriptions s join public.devices d on d.owner_id = s.owner_id where d.id = a.device_id), '[]'::jsonb));
end $$;

revoke all on function public.brisa_check_sensors(uuid, timestamptz, jsonb, timestamptz, boolean) from public, anon, authenticated;

-- Igual que en 005, pero sin temperatura objetivo cuando el encendido se dedujo de la sonda.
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
      case when (h.target->>'power')::boolean and h.target->>'mode' = 'cool' and h.source <> 'sensor'
        then (h.target->>'target_c')::real end as target_c
    from public.state_history h
    where h.device_id = p_device and h.occurred_at < slot.bucket + slot.step
    order by h.occurred_at desc limit 1
  ) last on true
  order by slot.bucket
$$;
