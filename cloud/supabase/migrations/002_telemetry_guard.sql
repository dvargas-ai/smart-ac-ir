-- 002 · Filtro de fechas para la telemetría (preparado para la Fase 2).
-- Hallado en la revisión de Claude (2026-12-17): brisa_telemetry aceptaba
-- marcas de tiempo futuras o muy viejas. Si el reloj del ESP32 falla, esas
-- muestras ensuciarían el historial y los datos del modelo térmico.
-- Aplicar en el SQL Editor de Supabase ANTES de conectar los sensores.
create or replace function public.brisa_telemetry(p_samples jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare equipment uuid;
begin
  select id into equipment from public.devices where node_id = (select auth.uid());
  if not found then raise exception 'Equipo sin vincular' using errcode = '42501'; end if;
  if jsonb_array_length(p_samples) > 60 then raise exception 'Lote demasiado grande'; end if;
  insert into public.telemetry(device_id, ts, room_c, room_rh_pct, supply_c)
    select equipment, ts, room_c, room_rh_pct, supply_c
    from jsonb_to_recordset(p_samples) as s(ts timestamptz, room_c real, room_rh_pct real, supply_c real)
    -- Solo muestras de los últimos 2 días y, como mucho, 5 minutos en el futuro (desfase de reloj).
    where ts between now() - interval '2 days' and now() + interval '5 minutes'
    on conflict do nothing;
end $$;
revoke all on function public.brisa_telemetry(jsonb) from public, anon, authenticated;
grant execute on function public.brisa_telemetry(jsonb) to authenticated;
