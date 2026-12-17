create table public.devices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users,
  node_id uuid not null unique references auth.users,
  name text not null,
  firmware_version text,
  last_seen timestamptz,
  applied_revision bigint,
  config_revision bigint not null default 1,
  check (owner_id <> node_id)
);

create table public.commands (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices on delete cascade,
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and length(payload::text) <= 1024),
  created_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending','sent','failed')),
  sent_at timestamptz,
  error text
);
create index commands_device_created on public.commands (device_id, created_at desc);
create index commands_pending on public.commands (device_id, created_at) where status = 'pending';

create table public.device_state (
  device_id uuid primary key references public.devices on delete cascade,
  event_id uuid not null default gen_random_uuid(),
  command_id uuid references public.commands on delete set null,
  target jsonb not null,
  source text not null check (source in ('app','remote','schedule','safety','timer')),
  occurred_at timestamptz not null default now(),
  timer_ends_at timestamptz
);

create table public.telemetry (
  device_id uuid references public.devices on delete cascade,
  ts timestamptz not null,
  room_c real,
  room_rh_pct real,
  supply_c real,
  primary key (device_id, ts)
);

create table public.schedules (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices on delete cascade,
  label text not null check (length(label) between 1 and 100),
  enabled boolean not null,
  local_time time not null,
  days integer[] not null check (cardinality(days) between 1 and 7 and days <@ array[1,2,3,4,5,6,7]),
  target jsonb not null check (jsonb_typeof(target) = 'object' and length(target::text) <= 320)
);

create table public.limits (
  device_id uuid primary key references public.devices on delete cascade,
  min_target_c integer not null default 18 check (min_target_c between 16 and 31),
  max_continuous_minutes integer not null default 480 check (max_continuous_minutes between 1 and 10080)
);

alter table public.devices enable row level security;
create policy device_read on public.devices for select to authenticated
  using ((select auth.uid()) in (owner_id, node_id));

do $$
declare t text;
begin
  foreach t in array array['commands','device_state','telemetry','schedules','limits'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy member_read on public.%I for select to authenticated using (
      exists (select 1 from public.devices d where d.id = device_id and
        ((select auth.uid()) = d.owner_id or (%L in (''commands'',''schedules'',''limits'') and (select auth.uid()) = d.node_id))))', t, t);
  end loop;
  foreach t in array array['schedules','limits'] loop
    execute format('create policy owner_write on public.%I for all to authenticated using (
      exists (select 1 from public.devices d where d.id = device_id and d.owner_id = (select auth.uid())))
      with check (exists (select 1 from public.devices d where d.id = device_id and d.owner_id = (select auth.uid())))', t);
  end loop;
end $$;

create policy owner_enqueue on public.commands for insert to authenticated with check (
  exists (select 1 from public.devices d where d.id = device_id and d.owner_id = (select auth.uid())));

revoke all on public.devices, public.commands, public.device_state, public.telemetry,
  public.schedules, public.limits from public, anon, authenticated;
grant select on public.devices, public.commands, public.device_state, public.telemetry,
  public.schedules, public.limits to authenticated;
grant insert (id, device_id, payload) on public.commands to authenticated;
grant insert, update, delete on public.schedules, public.limits to authenticated;

create function public.brisa_bump_config() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.device_id <> new.device_id then
    raise exception 'No se puede cambiar el equipo';
  end if;
  update public.devices set config_revision = config_revision + 1
    where id = coalesce(new.device_id, old.device_id);
  if tg_table_name = 'schedules' and tg_op <> 'DELETE' and
    (select count(*) from public.schedules where device_id = new.device_id) > 8 then
    raise exception 'Brisa admite hasta ocho horarios por equipo';
  end if;
  return null;
end $$;
revoke all on function public.brisa_bump_config() from public, anon, authenticated;
create trigger schedule_revision after insert or update or delete on public.schedules
  for each row execute function public.brisa_bump_config();
create trigger limits_revision after insert or update or delete on public.limits
  for each row execute function public.brisa_bump_config();

create function public.brisa_poll(p_revision bigint, p_heartbeat boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare d public.devices; settings jsonb;
begin
  select * into d from public.devices where node_id = (select auth.uid());
  if not found then raise exception 'Equipo sin vincular' using errcode = '42501'; end if;
  if p_heartbeat or d.applied_revision is distinct from p_revision then
    update public.devices set last_seen = now(), firmware_version = 'brisa-cloud-1',
      applied_revision = case when p_revision between 1 and d.config_revision then p_revision end where id = d.id;
  end if;
  update public.commands set status = 'failed', error = 'Orden vencida'
    where device_id = d.id and status = 'pending' and created_at <= now() - interval '20 seconds';
  if d.config_revision is distinct from p_revision then
    settings := jsonb_build_object('revision', d.config_revision,
      'schedules', coalesce((select jsonb_agg(jsonb_build_object('local_time', s.local_time,
        'days', s.days, 'target', s.target) order by s.id)
        from public.schedules s where s.device_id = d.id and s.enabled), '[]'::jsonb),
      'limits', (select to_jsonb(l) from public.limits l where l.device_id = d.id));
  end if;
  return jsonb_build_object('server_epoch', extract(epoch from now())::bigint, 'config', settings,
    'command', (select to_jsonb(c) || jsonb_build_object('expires_epoch',
      extract(epoch from c.created_at + interval '20 seconds')::bigint)
      from public.commands c where c.device_id = d.id and c.status = 'pending'
      order by c.created_at, c.id limit 1));
end $$;

create function public.brisa_report(p_command uuid, p_target jsonb, p_source text, p_timer timestamptz,
  p_error text, p_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare equipment uuid; current_status text;
begin
  select id into equipment from public.devices where node_id = (select auth.uid());
  if not found then raise exception 'Equipo sin vincular' using errcode = '42501'; end if;
  if p_command is not null then
    select status into current_status from public.commands where id = p_command and device_id = equipment for update;
    if not found then raise exception 'Orden ajena' using errcode = '42501'; end if;
    if current_status <> 'pending' then return; end if;
    update public.commands set status = case when p_error is null then 'sent' else 'failed' end,
      error = left(p_error, 250), sent_at = case when p_error is null then p_at end where id = p_command;
  end if;
  if p_error is null then
    insert into public.device_state(device_id, command_id, target, source, timer_ends_at, occurred_at)
    values (equipment, p_command, p_target, p_source, p_timer, p_at)
    on conflict (device_id) do update set target = excluded.target, source = excluded.source,
      event_id = gen_random_uuid(), command_id = excluded.command_id,
      occurred_at = excluded.occurred_at, timer_ends_at = excluded.timer_ends_at
    where public.device_state.occurred_at <= excluded.occurred_at;
  end if;
end $$;

create function public.brisa_telemetry(p_samples jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare equipment uuid;
begin
  select id into equipment from public.devices where node_id = (select auth.uid());
  if not found then raise exception 'Equipo sin vincular' using errcode = '42501'; end if;
  if jsonb_array_length(p_samples) > 60 then raise exception 'Lote demasiado grande'; end if;
  insert into public.telemetry(device_id, ts, room_c, room_rh_pct, supply_c)
    select equipment, ts, room_c, room_rh_pct, supply_c
    from jsonb_to_recordset(p_samples) as s(ts timestamptz, room_c real, room_rh_pct real, supply_c real)
    on conflict do nothing;
end $$;
revoke all on function public.brisa_poll(bigint, boolean),
  public.brisa_report(uuid,jsonb,text,timestamptz,text,timestamptz), public.brisa_telemetry(jsonb)
  from public, anon, authenticated;
grant execute on function public.brisa_poll(bigint, boolean),
  public.brisa_report(uuid,jsonb,text,timestamptz,text,timestamptz), public.brisa_telemetry(jsonb) to authenticated;

alter publication supabase_realtime add table public.devices, public.commands, public.device_state, public.telemetry;

create function public.brisa_history(p_device uuid, p_days integer)
returns table("from" timestamptz, "to" timestamptz, room_c real, supply_c real)
language sql stable security invoker set search_path = '' as $$
  with span as (
    select case p_days when 1 then interval '30 minutes'
      when 7 then interval '3 hours' else interval '12 hours' end as step
  )
  select date_bin(span.step, t.ts, '2000-01-01 00:00+00'::timestamptz) as bucket,
    date_bin(span.step, t.ts, '2000-01-01 00:00+00'::timestamptz) + span.step,
    avg(t.room_c)::real, avg(t.supply_c)::real
  from public.telemetry t cross join span
  where p_days in (1, 7, 30) and t.device_id = p_device and t.ts >= now() - make_interval(days => p_days)
  group by bucket, span.step order by bucket
$$;
revoke all on function public.brisa_history(uuid, integer) from public, anon, authenticated;
grant execute on function public.brisa_history(uuid, integer) to authenticated;

