import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { test } from 'node:test'

test('004 registra cada cambio del aire y solo lo lee el dueño', async () => {
  const db = new PGlite()
  const owner = '00000000-0000-0000-0000-000000000001'
  const node = '00000000-0000-0000-0000-000000000002'
  const other = '00000000-0000-0000-0000-000000000003'
  const device = '00000000-0000-0000-0000-000000000004'
  const migrate = async name => db.exec(await readFile(new URL(`migrations/${name}`, import.meta.url), 'utf8'))
  async function session(id, role = 'authenticated') {
    await db.exec(`reset role; set role ${role}`)
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id])
  }
  const report = (power, source, minutesAgo) => db.query(
    "select brisa_report(null, $1, $2, null, null, now() - make_interval(mins => $3))",
    [JSON.stringify({ power }), source, minutesAgo])
  try {
    await db.exec(`
      create role authenticated;
      create role anon;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable
        as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to authenticated, anon;
      create publication supabase_realtime;
      -- Supabase concede permisos por defecto a las tablas nuevas; la migración debe quitarlos.
      alter default privileges in schema public grant all on tables to anon, authenticated;
    `)
    for (const name of ['001_brisa.sql', '002_telemetry_guard.sql', '003_long_poll.sql']) await migrate(name)
    await db.query('insert into auth.users values ($1),($2),($3)', [owner, node, other])
    await db.query("insert into devices(id, owner_id, node_id, name) values($1,$2,$3,'Dormitorio')", [device, owner, node])
    await session(node)
    await report(true, 'app', 60)
    await db.exec('reset role')
    await migrate('004_state_history.sql')

    await session(node)
    await report(true, 'remote', 30)
    await report(false, 'timer', 10)
    await report(true, 'schedule', 20) // Llegó tarde: no reemplaza al último estado ni se registra.
    assert.equal((await db.query('select * from state_history')).rows.length, 0)

    await session(owner)
    const rows = (await db.query('select source, target from state_history order by occurred_at')).rows
    assert.deepEqual(rows.map(row => [row.source, row.target.power]), [['app', true], ['remote', true], ['timer', false]])
    assert.equal((await db.query('select source from device_state')).rows[0].source, 'timer')
    await assert.rejects(db.query('delete from state_history'))
    await assert.rejects(db.query("update state_history set source = 'app'"))

    await session(other)
    assert.equal((await db.query('select * from state_history')).rows.length, 0)
    await session('', 'anon')
    await assert.rejects(db.query('select * from state_history'))
  } finally {
    await db.close()
  }
})
