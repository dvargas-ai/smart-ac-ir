-- 003 · Espera abierta (long polling) para que las órdenes lleguen antes al ESP32.
-- Claude, 2026-12-20. Antes el ESP32 preguntaba cada 2 s y una orden esperaba
-- en Supabase de 0 a 2 s (mediana medida: 1,63 s entre crear la orden y emitirla).
-- Con brisa_wait la consulta queda abierta hasta p_wait_ms (máx. 5 s) y responde
-- en cuanto aparece una orden o cambia la configuración.
-- brisa_poll no cambia: un firmware sin este cambio sigue funcionando igual.
create or replace function public.brisa_wait(p_revision bigint, p_heartbeat boolean, p_wait_ms integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare equipment uuid; applied bigint; result jsonb; deadline timestamptz;
begin
  select id, applied_revision into equipment, applied
    from public.devices where node_id = (select auth.uid());
  if not found then raise exception 'Equipo sin vincular' using errcode = '42501'; end if;
  result := public.brisa_poll(p_revision, p_heartbeat);
  -- No se espera si hay algo que entregar o si brisa_poll escribió en devices:
  -- esa fila quedaría bloqueada y retrasaría el guardado de horarios desde la app.
  if p_heartbeat or applied is distinct from p_revision or
     jsonb_typeof(result -> 'command') <> 'null' or jsonb_typeof(result -> 'config') <> 'null' then
    return result;
  end if;
  deadline := clock_timestamp() + make_interval(secs => least(greatest(coalesce(p_wait_ms, 0), 0), 5000) / 1000.0);
  while clock_timestamp() < deadline loop
    perform pg_sleep(0.2);
    if exists (select 1 from public.commands where device_id = equipment and status = 'pending') or
       exists (select 1 from public.devices where id = equipment and config_revision is distinct from p_revision) then
      result := public.brisa_poll(p_revision, false);
      exit;
    end if;
  end loop;
  -- now() quedó fijo al inicio de la transacción; el reloj del ESP32 recibe la hora actual.
  return jsonb_set(result, '{server_epoch}', to_jsonb(extract(epoch from clock_timestamp())::bigint));
end $$;
revoke all on function public.brisa_wait(bigint, boolean, integer) from public, anon, authenticated;
grant execute on function public.brisa_wait(bigint, boolean, integer) to authenticated;
