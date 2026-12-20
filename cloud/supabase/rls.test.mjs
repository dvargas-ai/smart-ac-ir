import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { test } from 'node:test'

test('RLS separa dueño, nodo, tercero y sesión anónima', async () => {
  const db = new PGlite()
  const owner = '00000000-0000-0000-0000-000000000001'
  const node = '00000000-0000-0000-0000-000000000002'
  const other = '00000000-0000-0000-0000-000000000003'
  const device = '00000000-0000-0000-0000-000000000004'
  const command = '00000000-0000-0000-0000-000000000005'
  const schedule = '00000000-0000-0000-0000-000000000006'
  async function session(id, role = 'authenticated') {
    await db.exec(`reset role; set role ${role}`)
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id])
  }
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
    `)
    for (const migration of ['001_brisa.sql', '002_telemetry_guard.sql', '003_long_poll.sql']) {
      await db.exec(await readFile(new URL(`migrations/${migration}`, import.meta.url), 'utf8'))
    }
    await db.query('insert into auth.users values ($1),($2),($3)', [owner, node, other])
    await db.query("insert into devices(id, owner_id, node_id, name) values($1,$2,$3,'Dormitorio')", [device, owner, node])
    await session(owner)
    const enqueue = 'insert into commands(id,device_id,payload) values($1,$2,\'{"target":{"power":true}}\')'
    await db.query(enqueue, [command, device])
    await db.query("insert into schedules values ($1,$2,'Noche',true,'21:00',array[7],'{}')", [schedule, device])
    const config = await db.query('select config_revision from devices')
    assert.equal(Number(config.rows[0].config_revision), 2)
    await assert.rejects(db.query("update commands set status='sent'"))
    await assert.rejects(db.query('select brisa_poll(0,true)'))
    await session(other)
    for (const table of ['devices', 'commands', 'device_state', 'telemetry', 'schedules', 'limits']) {
      const result = await db.query(`select * from ${table}`)
      assert.equal(result.rows.length, 0)
    }
    await assert.rejects(db.query(enqueue, [other, device]))
    await assert.rejects(db.query('select brisa_poll(0,true)'))
    await session(node)
    await assert.rejects(db.query(enqueue, [other, device]))
    await assert.rejects(db.query('insert into limits(device_id) values($1)', [device]))
    assert.equal((await db.query('delete from schedules returning id')).rows.length, 0)
    const pending = (await db.query('select brisa_poll(0,true) as poll')).rows[0].poll
    assert.equal(pending.command.id, command)
    assert.deepEqual(pending.config.schedules[0].days, [7])
    await assert.rejects(db.query("select brisa_report($1,'{}','app',null,null,now())", [other]))
    await db.query("select brisa_report($1,'{}','app',null,null,now())", [command])
    // Una muestra válida (hace 1 min) y otra con el reloj adelantado un día, que se descarta.
    const now = Date.now()
    await db.query('select brisa_telemetry($1)', [JSON.stringify([
      { ts: new Date(now - 60_000).toISOString(), room_c: 25 },
      { ts: new Date(now + 86_400_000).toISOString(), room_c: 99 },
    ])])
    assert.equal((await db.query('select * from device_state')).rows.length, 0)
    assert.equal((await db.query('select * from telemetry')).rows.length, 0)
    await session(owner)
    assert.equal((await db.query('select status from commands')).rows[0].status, 'sent')
    assert.equal((await db.query('select source from device_state')).rows[0].source, 'app')
    const samples = (await db.query('select room_c from telemetry')).rows
    assert.equal(samples.length, 1)
    assert.equal(samples[0].room_c, 25)
    await session('', 'anon')
    await assert.rejects(db.query('select * from devices'))
    await assert.rejects(db.query('select brisa_poll(0,true)'))
  } finally {
    await db.close()
  }
})

