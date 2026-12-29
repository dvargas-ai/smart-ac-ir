-- 006 · Avisos y notificaciones en el teléfono.
-- Claude, 2026-12-27. Agrega tablas, disparadores y columnas; no borra ni cambia datos.
-- Nada de esto envía órdenes al aire. Si un aviso falla, el reporte del ESP32 se guarda igual.
create extension if not exists pg_net with schema extensions;

create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices on delete cascade,
  kind text not null check (kind in ('remote', 'running', 'probe')),
  occurred_at timestamptz not null,
  updated_at timestamptz not null default now(),
  detail jsonb not null,
  revision integer not null default 1,
  pushed integer not null default 0,
  read_at timestamptz
);
create index alerts_device_time on public.alerts (device_id, kind, updated_at desc);

-- Teléfonos que aceptaron recibir avisos.
create table public.push_subscriptions (
  endpoint text primary key check (endpoint like 'https://%' and length(endpoint) <= 1000),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  p256dh text not null check (length(p256dh) between 80 and 100),
  auth text not null check (length(auth) between 16 and 40),
  created_at timestamptz not null default now()
);

-- La función brisa-push crea aquí su propio par de claves; nadie las escribe a mano.
create table public.push_config (
  id boolean primary key default true check (id),
  url text not null,
  gateway_key text not null, -- Clave pública anon: Supabase la pide para llamar a la función.
  public_key text not null,
  private_jwk jsonb not null
);

alter table public.preferences
  add column notify_remote boolean not null default true,
  add column notify_running boolean not null default true,
  add column notify_probe boolean not null default true,
  add column quiet_on boolean not null default false,
  add column quiet_from time not null default '22:00',
  add column quiet_to time not null default '07:00';

alter table public.alerts enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.push_config enable row level security;
create policy owner_read on public.alerts for select to authenticated using (
  exists (select 1 from public.devices d where d.id = device_id and d.owner_id = (select auth.uid())));
create policy owner_mark on public.alerts for update to authenticated using (
  exists (select 1 from public.devices d where d.id = device_id and d.owner_id = (select auth.uid())))
  with check (
  exists (select 1 from public.devices d where d.id = device_id and d.owner_id = (select auth.uid())));
create policy own_phones on public.push_subscriptions for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid())
    and exists (select 1 from public.devices d where d.owner_id = (select auth.uid())));
revoke all on public.alerts, public.push_subscriptions, public.push_config from public, anon, authenticated;
grant select, update (read_at) on public.alerts to authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant select, insert on public.push_config to service_role;
grant delete on public.push_subscriptions to service_role;
alter publication supabase_realtime add table public.alerts;

-- Cambio con el control físico. Una ráfaga de botones queda en un solo aviso que se actualiza.
create function public.brisa_alert_remote() returns trigger
language plpgsql security definer set search_path = '' as $$
declare before jsonb; burst uuid;
begin
  if new.occurred_at < now() - interval '30 minutes' then return null; end if;
  select id into burst from public.alerts where device_id = new.device_id and kind = 'remote'
    and updated_at > now() - interval '2 minutes' order by updated_at desc limit 1;
  if burst is not null then
    update public.alerts set detail = detail || jsonb_build_object('to', new.target), occurred_at = new.occurred_at,
      updated_at = now(), revision = revision + 1, read_at = null where id = burst;
    return null;
  end if;
  select target into before from public.state_history where device_id = new.device_id and event_id <> new.event_id
    and occurred_at <= new.occurred_at order by occurred_at desc limit 1;
  if before is distinct from new.target then
    insert into public.alerts(device_id, kind, occurred_at, detail)
      values (new.device_id, 'remote', new.occurred_at, jsonb_build_object('from', before, 'to', new.target));
  end if;
  return null;
exception when others then
  raise warning 'Aviso del control: %', sqlerrm;
  return null;
end $$;
create trigger alert_remote after insert on public.state_history
  for each row when (new.source = 'remote') execute function public.brisa_alert_remote();

-- Qué dicen los sensores en un momento dado. Separado para poder probarlo con lecturas pasadas.
--  running: Brisa lo tiene apagado hace más de 15 min y tres lecturas seguidas bajan de 14 °C.
--  probe: en 20 min el cuarto se enfría y se seca, pero la sonda no se separa del cuarto.
create function public.brisa_check_sensors(p_device uuid, p_at timestamptz, p_power boolean, p_since timestamptz)
returns table(kind text, detail jsonb)
language sql stable set search_path = '' as $$
  with near as (
    select t.*, row_number() over (order by t.ts desc) as n from public.telemetry t
    where t.device_id = p_device and t.ts > p_at - interval '20 minutes' and t.ts <= p_at
  ), last as (select * from near where n = 1)
  select 'running', jsonb_build_object('supply_c', last.supply_c, 'room_c', last.room_c) from last
    where p_power is false and p_since < p_at - interval '15 minutes'
      and (select count(*) from near where n <= 3 and supply_c < 14 and ts > p_at - interval '5 minutes') = 3
  union all
  select 'probe', jsonb_build_object('supply_c', last.supply_c, 'room_c', last.room_c,
      'room_drop_c', round((past.room - last.room_c)::numeric, 1)) from last,
    (select max(room_c) as room, max(room_rh_pct) as rh, max(room_c - supply_c) as gap, count(*) as n from near
      where room_c is not null and supply_c is not null and room_rh_pct is not null) past
    where past.n >= 12 and past.room - last.room_c >= 1.2 and past.rh - last.room_rh_pct >= 10 and past.gap < 3
$$;

create function public.brisa_alert_sensors() returns trigger
language plpgsql security definer set search_path = '' as $$
declare state public.device_state; found_alert record;
begin
  -- Las lecturas guardadas durante un corte de Internet no avisan tarde.
  if new.ts < now() - interval '10 minutes' then return null; end if;
  select * into state from public.device_state where device_id = new.device_id;
  for found_alert in select * from public.brisa_check_sensors(
    new.device_id, new.ts, (state.target->>'power')::boolean, state.occurred_at) loop
    -- Un solo aviso por cada apagado, y como mucho uno de la sonda cada 12 horas.
    if not exists (select 1 from public.alerts a where a.device_id = new.device_id and a.kind = found_alert.kind
      and a.updated_at > case found_alert.kind when 'running' then state.occurred_at else now() - interval '12 hours' end) then
      insert into public.alerts(device_id, kind, occurred_at, detail)
        values (new.device_id, found_alert.kind, new.ts, found_alert.detail);
    end if;
  end loop;
  return null;
exception when others then
  raise warning 'Aviso de los sensores: %', sqlerrm;
  return null;
end $$;
create trigger alert_sensors after insert on public.telemetry
  for each row when (new.supply_c is not null) execute function public.brisa_alert_sensors();

-- Al guardar un aviso se despierta a brisa-push, que lo cifra y lo manda.
create function public.brisa_push_alert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(url := c.url, body := jsonb_build_object('id', new.id), timeout_milliseconds := 8000,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || c.gateway_key))
    from public.push_config c where exists (select 1 from public.push_subscriptions);
  return null;
exception when others then
  raise warning 'Notificación: %', sqlerrm;
  return null;
end $$;
create trigger push_alert after insert or update of revision on public.alerts
  for each row execute function public.brisa_push_alert();

-- Entrega a brisa-push lo necesario para un envío, una sola vez por cada versión del aviso.
create function public.brisa_claim_alert(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.alerts; p public.preferences; clock time := (now() at time zone 'America/Guayaquil')::time;
begin
  update public.alerts set pushed = revision where id = p_id and pushed < revision returning * into a;
  if not found then return null; end if;
  select * into p from public.preferences where device_id = a.device_id;
  if found and not (case a.kind when 'remote' then p.notify_remote when 'running' then p.notify_running
    else p.notify_probe end) then return null; end if;
  return jsonb_build_object(
    'alert', jsonb_build_object('id', a.id, 'kind', a.kind, 'occurred_at', a.occurred_at, 'detail', a.detail, 'revision', a.revision),
    'silent', coalesce(p.quiet_on and case when p.quiet_from <= p.quiet_to then clock >= p.quiet_from and clock < p.quiet_to
      else clock >= p.quiet_from or clock < p.quiet_to end, false),
    'keys', (select jsonb_build_object('public', c.public_key, 'jwk', c.private_jwk) from public.push_config c),
    'phones', coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      from public.push_subscriptions s join public.devices d on d.owner_id = s.owner_id where d.id = a.device_id), '[]'::jsonb));
end $$;

revoke all on function public.brisa_alert_remote(), public.brisa_alert_sensors(), public.brisa_push_alert(),
  public.brisa_check_sensors(uuid, timestamptz, boolean, timestamptz), public.brisa_claim_alert(uuid)
  from public, anon, authenticated;
grant execute on function public.brisa_claim_alert(uuid) to service_role;
