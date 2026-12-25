-- 004 · Registro de cambios del aire.
-- Claude, 2026-12-25. device_state guarda solo el último estado y se perdían los
-- cambios hechos con el control físico, los horarios, el temporizador y los límites.
-- Desde aquí cada cambio queda con su hora y quién lo hizo. No borra ni modifica
-- datos existentes y el firmware no cambia: lo llena un disparador.
create table public.state_history (
  event_id uuid primary key,
  device_id uuid not null references public.devices on delete cascade,
  occurred_at timestamptz not null,
  source text not null,
  target jsonb not null,
  timer_ends_at timestamptz
);
create index state_history_device_time on public.state_history (device_id, occurred_at desc);

alter table public.state_history enable row level security;
create policy owner_read on public.state_history for select to authenticated using (
  exists (select 1 from public.devices d where d.id = device_id and d.owner_id = (select auth.uid())));
revoke all on public.state_history from public, anon, authenticated;
grant select on public.state_history to authenticated;

create function public.brisa_log_state() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.state_history(event_id, device_id, occurred_at, source, target, timer_ends_at)
    values (new.event_id, new.device_id, new.occurred_at, new.source, new.target, new.timer_ends_at)
    on conflict do nothing;
  return null;
end $$;
revoke all on function public.brisa_log_state() from public, anon, authenticated;
create trigger state_logged after insert or update on public.device_state
  for each row execute function public.brisa_log_state();

-- El registro empieza con el último estado conocido.
insert into public.state_history(event_id, device_id, occurred_at, source, target, timer_ends_at)
  select event_id, device_id, occurred_at, source, target, timer_ends_at from public.device_state
  on conflict do nothing;
