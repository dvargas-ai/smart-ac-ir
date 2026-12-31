import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { test } from 'node:test'

test('005 suma las horas enfriando y guarda la tarifa solo para el dueño', async () => {
  const db = new PGlite()
  const id = n => `00000000-0000-0000-0000-00000000000${n}`
  const [owner, node, other, device] = [1, 2, 3, 4].map(id)
  const migrate = async name => db.exec(await readFile(new URL(`migrations/${name}`, import.meta.url), 'utf8'))
  const session = async (user, role = 'authenticated') => {
    await db.exec(`reset role; set role ${role}`)
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [user])
  }
  // Una lectura por minuto desde hace `from` minutos: `count` lecturas con esas temperaturas.
  const samples = (from, count, room, supply) => db.query(
    `insert into telemetry(device_id, ts, room_c, supply_c)
     select $1, now() - make_interval(mins => $2::int - i), $4, $5 from generate_series(0, $3::int - 1) i`, [device, from, count, room, supply])
  const usage = async days => (await db.query('select * from brisa_usage($1, $2)', [device, days])).rows
  const minutes = (rows, key) => Math.round(rows.reduce((sum, row) => sum + row[key], 0) / 60)
  try {
    await db.exec(`
      create role authenticated; create role anon; create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable
        as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to authenticated, anon;
      create publication supabase_realtime;
      alter default privileges in schema public grant all on tables to anon, authenticated;
    `)
    for (const name of ['001_brisa.sql', '002_telemetry_guard.sql', '003_long_poll.sql', '004_state_history.sql', '005_usage.sql']) await migrate(name)
    await db.query('insert into auth.users values ($1),($2),($3)', [owner, node, other])
    await db.query("insert into devices(id, owner_id, node_id, name) values($1,$2,$3,'Dormitorio')", [device, owner, node])
    await db.exec('alter table telemetry disable trigger all')
    await samples(600, 60, 27, 8)      // 60 min enfriando
    await samples(540, 10, 27, 24)     // 10 dudosos: siguen como enfriando
    await samples(530, 60, 27, 26)     // 60 en reposo
    await samples(470, 10, 27, 24)     // 10 dudosos: siguen en reposo
    await samples(300, 31, 27, 24)     // tras un corte, dudosos: no se sabe, no cuentan
    await samples(200, 31, 27, null)   // sin sonda: no cuentan
    await samples(100, 31, 27, 8)      // 30 min enfriando
    await samples(60 * 24 * 9, 61, 27, 8) // hace nueve días: 60 min
    await db.query(`insert into state_history values
      (gen_random_uuid(), $1, now() - interval '11 hours', 'app', '{"power":true,"mode":"cool","target_c":22}', null),
      (gen_random_uuid(), $1, now() - interval '3 hours', 'app', '{"power":false,"mode":"cool","target_c":22}', null)`, [device])

    await session(owner)
    const day = await usage(1)
    assert.equal(minutes(day, 'active_seconds'), 100)
    assert.equal(minutes(day, 'observed_seconds'), 169) // 100 + 69: la última antes del corte no suma
    assert.equal(day[0].target_c, 22)
    assert.equal(day.at(-1).power, false)
    assert.equal(day.at(-1).target_c, null)
    const from = (await db.query('select "from" from brisa_history($1, 1)', [device])).rows.map(row => +row.from)
    assert.deepEqual(day.map(row => +row.from), from)
    assert.equal(minutes(await usage(7), 'active_seconds'), 100)
    assert.equal(minutes(await usage(14), 'active_seconds'), 160)
    assert.equal((await usage(3)).length, 0)

    await db.query("insert into preferences values ($1, 'Cuarto', 0.095)", [device])
    await db.query('update preferences set electricity_rate_usd_per_kwh = 0.105')
    await assert.rejects(db.query('update preferences set electricity_rate_usd_per_kwh = -1'))
    await session(other)
    assert.equal((await usage(1)).length, 0)
    assert.equal((await db.query('select * from preferences')).rows.length, 0)
    await assert.rejects(db.query("insert into preferences values ($1, 'X', 1)", [device]))
    await session('', 'anon')
    await assert.rejects(usage(1))
    await assert.rejects(db.query('select * from preferences'))

    // 009: los minutos fríos tras parar el compresor ya no cuentan como trabajo.
    await db.exec('reset role; truncate telemetry')
    await migrate('009_compressor_rule.sql')
    const cycle = [7.36, 12.72, 17.34, 18.68, 17.19, 11.25, 8.41] // real: trabaja 4 de 7 minutos
    await db.query(`insert into telemetry(device_id, ts, room_c, supply_c)
      select $1, now() - make_interval(mins => 300 - i), 26.1, ($2::real[])[i % 7 + 1] from generate_series(0, 70) i`, [device, cycle])
    await samples(200, 31, 27, 20)     // tras un corte, sin señal clara: no cuenta
    await samples(150, 31, 27, 26.5)   // 30 min en reposo
    await samples(100, 31, 27, null)   // sin sonda: no cuenta
    await samples(60, 31, 27, 8)       // 30 min trabajando
    await session(owner)
    const cycles = await usage(1)
    assert.equal(minutes(cycles, 'active_seconds'), 70)
    assert.equal(minutes(cycles, 'observed_seconds'), 130)
    assert.deepEqual(cycles.map(row => +row.from), (await db.query('select "from" from brisa_history($1, 1)', [device])).rows.map(row => +row.from))
    await session(other)
    assert.equal((await usage(1)).length, 0)
    await session('', 'anon')
    await assert.rejects(usage(1))

    // Un mes completo, una lectura por minuto, debe resolverse rápido.
    await db.exec('reset role; truncate telemetry')
    await samples(43_000, 43_000, 27, 8)
    await session(owner)
    const started = performance.now()
    assert.equal(minutes(await usage(30), 'active_seconds'), 42_999)
    console.log(`mes completo: ${Math.round(performance.now() - started)} ms`)
  } finally { await db.close() }
})
