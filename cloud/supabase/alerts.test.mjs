import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { test } from 'node:test'

test('006 avisa del control, del aire encendido y de la sonda, sin repetir', async () => {
  const db = new PGlite()
  const [owner, node, other, device] = [1, 2, 3, 4].map(n => `00000000-0000-0000-0000-00000000000${n}`)
  const session = async (user, role = 'authenticated') => {
    await db.exec(`reset role; set role ${role}`)
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [user])
  }
  const report = (target, source = 'remote', minutesAgo = 0) => db.query(
    "select brisa_report(null, $1, $2, null, null, now() - make_interval(mins => $3))", [JSON.stringify(target), source, minutesAgo])
  const reading = (minutesAgo, room, rh, supply) => db.query('select brisa_telemetry($1)', [JSON.stringify([
    { ts: new Date(Date.now() - minutesAgo * 60_000).toISOString(), room_c: room, room_rh_pct: rh, supply_c: supply }])])
  const as = async (work) => { await db.exec('reset role'); const rows = (await db.query(work)).rows; await session(node); return rows }
  const alerts = kind => as(`select * from alerts where kind = '${kind}' order by updated_at`)
  const reset = () => as('delete from telemetry')
  try {
    await db.exec(`
      create role authenticated; create role anon; create role service_role; create schema auth; create schema net;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable
        as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to authenticated, anon;
      create publication supabase_realtime;
      alter default privileges in schema public grant all on tables to anon, authenticated;
      create table net.calls(url text, body jsonb, headers jsonb);
      create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}',
        timeout_milliseconds int default 2000) returns bigint language plpgsql security definer
        as $$ begin insert into net.calls values (url, body, headers); return 1; end $$;
    `)
    for (const name of ['001_brisa', '002_telemetry_guard', '003_long_poll', '004_state_history', '005_usage', '006_alerts', '007_detected_state', '008_stopped_rule']) {
      const sql = await readFile(new URL(`migrations/${name}.sql`, import.meta.url), 'utf8')
      await db.exec(sql.replace(/^create extension .*pg_net.*$/m, '')) // PGlite no trae pg_net: arriba hay una copia de prueba.
    }
    await db.query('insert into auth.users values ($1),($2),($3)', [owner, node, other])
    await db.query("insert into devices(id, owner_id, node_id, name) values($1,$2,$3,'Dormitorio')", [device, owner, node])
    const on = { power: true, mode: 'cool', target_c: 24, fan: 'auto' }

    // Control físico: cinco toques seguidos, un aviso con el antes y el después.
    await session(node)
    await report(on, 'app', 20)
    assert.equal((await alerts('remote')).length, 0)
    for (const target_c of [25, 26, 27, 28, 29]) await report({ ...on, target_c })
    const [remote, ...rest] = await alerts('remote')
    assert.equal(rest.length, 0)
    assert.deepEqual([remote.detail.from.target_c, remote.detail.to.target_c, remote.revision], [24, 29, 5])
    assert.equal((await as('select * from net.calls')).length, 0) // Nadie pidió avisos: no se llama a nada.

    // Apagado, pero la salida sigue fría.
    await as('delete from alerts')
    await as("update device_state set occurred_at = now() - interval '60 minutes'")
    await report({ ...on, power: false }, 'schedule', 10)
    for (const m of [3, 2, 1, 0]) await reading(m, 25, 50, 8)
    assert.equal((await alerts('running')).length, 0) // Recién apagado: todavía no.
    await as("update device_state set occurred_at = now() - interval '40 minutes'")
    await reset()
    for (const [m, supply] of [[4, 13], [3, 15], [2, 13], [1, 13]]) await reading(m, 25, 50, supply)
    assert.equal((await alerts('running')).length, 0) // Dos lecturas frías no bastan.
    await reading(0, 25, 50, 12.4)
    await reading(-0.5, 25, 50, 12.1)
    const running = await alerts('running')
    assert.equal(running.length, 1)
    assert.equal(running[0].detail.supply_c, 12.4)

    // El estado se iguala con la sonda, sin tocar el aire y sin repetir el aviso.
    const state = async () => (await as('select * from device_state'))[0]
    let now = await state()
    assert.deepEqual([now.source, now.target.power, now.target.mode], ['sensor', true, 'cool'])
    assert.ok(Date.now() - now.occurred_at < 6 * 60_000) // Desde que empezó a salir frío.
    assert.equal((await as('select * from commands')).length, 0)
    assert.equal((await as("select * from state_history where source = 'sensor'")).length, 1)
    // Compresor en pausa: 30 min sin frío y el cuarto casi igual. Sigue encendido.
    const idle = async (rise, rh, supply = 0) => {
      await reset()
      await as("update device_state set occurred_at = now() - interval '2 hours'")
      for (let m = 29; m >= 0; m--) await reading(m, 26 + rise * (29 - m) / 29, 55 + rh * (29 - m) / 29, 25.5 + rise * (29 - m) / 29 - (m === 12 ? supply : 0))
    }
    await idle(0.6, 3)
    assert.equal((await state()).target.power, true)
    await idle(1.5, 9, 6) // El compresor arrancó un momento.
    assert.equal((await state()).target.power, true)
    // Lo apagaron sin que Brisa lo oyera: el cuarto se calienta y se humedece.
    await idle(1.5, 9)
    now = await state()
    assert.deepEqual([now.source, now.target.power], ['sensor', false])
    assert.ok(Date.now() - now.occurred_at > 20 * 60_000) // Con la hora en que dejó de enfriar.
    assert.equal((await alerts('stopped')).length, 1)
    // Con objetivo conocido de 26° y el cuarto a 27,5° puede ser una pausa normal.
    await report({ ...on, target_c: 26 }, 'app')
    await idle(1.5, 9)
    assert.equal((await state()).target.power, true)
    // La noche del 28: cuarto ya caliente tras un corte de luz, casi sin subir.
    const night = async (minutes, target_c, row) => {
      await reset()
      await report({ ...on, target_c }, 'app')
      await as("update device_state set occurred_at = now() - interval '7 hours'")
      await reading(minutes + 1, 27.5, 66, 9)
      for (let m = minutes; m >= 0; m--) await reading(m, ...row((minutes - m) / minutes))
      return (await state()).target.power
    }
    assert.equal(await night(35, 24, x => [27.5 + 0.3 * x, 67 + 3 * x, 27.2]), false)
    now = await state()
    assert.ok(Math.abs(Date.now() - now.occurred_at - 35 * 60_000) < 90_000) // Desde la última salida fría.
    // La sonda en el piso y el cuarto todavía enfriándose: sigue encendido.
    assert.equal(await night(35, 22, x => [27.5 - 2.5 * x, 70 - 12 * x, 26 - 1.5 * x]), true)
    // Poco sobre el objetivo puede ser una pausa; tras una hora, ya no.
    assert.equal(await night(45, 26, () => [27.5, 67, 27.2]), true)
    assert.equal(await night(64, 26, () => [27.5, 67, 27.2]), false)
    // Objetivo más alto que el cuarto: no enfriar es lo normal.
    assert.equal(await night(64, 29, () => [27.5, 67, 27.2]), true)
    await report({ ...on, target_c: 22 }, 'app')
    await idle(1.5, 9)
    assert.equal((await state()).target.power, false)
    await as("delete from alerts where kind <> 'running'")

    // Sonda caída: el cuarto baja 2 °C y se seca, y la sonda sigue igual que el cuarto.
    await reset()
    for (let m = 18; m >= 0; m--) await reading(m, 27.4 - (18 - m) * 0.11, 73 - (18 - m), 25.5)
    assert.equal((await alerts('probe')).length, 1)
    // Lo mismo con la sonda en su sitio no avisa.
    await as("delete from alerts where kind = 'probe'")
    await reset()
    for (let m = 18; m >= 0; m--) await reading(m, 27.4 - (18 - m) * 0.11, 73 - (18 - m), m > 16 ? 25 : 9)
    assert.equal((await alerts('probe')).length, 0)
    // Lecturas viejas que llegan tras un corte tampoco.
    await reset()
    await as('delete from alerts')
    for (let m = 60; m >= 40; m--) await reading(m, 27.4 - (60 - m) * 0.11, 73 - (60 - m), 25.5)
    assert.equal((await as('select * from alerts')).length, 0)

    // Con un teléfono suscrito se llama a la función una vez por versión y se entrega una sola vez.
    await as(`insert into push_config(url, gateway_key, public_key, private_jwk) values ('https://x/functions/v1/brisa-push', 'anon', 'pub', '{"d":"secreto"}')`)
    await session(owner)
    const phone = ['https://push.example/abc', 'p'.repeat(87), 'a'.repeat(22)]
    await db.query('insert into push_subscriptions(endpoint, p256dh, auth) values ($1,$2,$3)', phone)
    await session(node)
    await report({ ...on, target_c: 20 })
    await report({ ...on, target_c: 21 })
    const calls = await as('select * from net.calls')
    assert.equal(calls.length, 2)
    assert.equal(calls[0].headers.Authorization, 'Bearer anon')
    const id = calls[0].body.id
    const claim = async () => { await session('', 'service_role'); return (await db.query('select brisa_claim_alert($1) c', [id])).rows[0].c }
    const first = await claim()
    assert.equal(first.alert.detail.to.target_c, 21)
    assert.deepEqual([first.phones.length, first.silent, first.keys.public], [1, false, 'pub'])
    assert.equal(await claim(), null)
    // Horas de silencio y avisos desactivados.
    await as(`insert into preferences(device_id, quiet_on, quiet_from, quiet_to) values ('${device}', true, '00:00', '23:59:59')`)
    await as('update alerts set revision = revision + 1')
    assert.equal((await claim()).silent, true)
    await as('update preferences set notify_remote = false')
    await as('update alerts set revision = revision + 1')
    assert.equal(await claim(), null)

    // Un fallo al avisar no pierde el reporte del equipo.
    await as('drop function net.http_post')
    await as('delete from alerts')
    await report({ ...on, target_c: 30 })
    assert.equal((await as('select target from device_state'))[0].target.target_c, 30)
    assert.equal((await as('select * from alerts')).length, 1)

    // Permisos.
    await session(owner)
    assert.equal((await db.query('select * from alerts')).rows.length, 1)
    await db.query('update alerts set read_at = now()')
    for (const sql of ["update alerts set detail = '{}'", 'delete from alerts', 'select * from push_config',
      `select brisa_claim_alert('${id}')`]) await assert.rejects(db.query(sql), sql)
    await session(other)
    assert.equal((await db.query('select * from alerts')).rows.length, 0)
    assert.equal((await db.query('select * from push_subscriptions')).rows.length, 0)
    await assert.rejects(db.query('insert into push_subscriptions(endpoint, p256dh, auth) values ($1,$2,$3)', ['https://y', ...phone.slice(1)]))
    await session('', 'anon')
    for (const table of ['alerts', 'push_subscriptions', 'push_config']) await assert.rejects(db.query(`select * from ${table}`))
  } finally { await db.close() }
})
