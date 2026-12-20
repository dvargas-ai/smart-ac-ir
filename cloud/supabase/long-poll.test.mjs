import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { test } from 'node:test'

// brisa_wait (003): espera abierta sin órdenes, respuesta inmediata con una orden
// o con pulso, y solo para el nodo vinculado. La llegada de una orden durante la
// espera necesita dos conexiones y se comprueba en Supabase con el ESP32 real.
test('brisa_wait espera, entrega y respeta permisos', async () => {
  const db = new PGlite()
  const owner = '00000000-0000-0000-0000-000000000001'
  const node = '00000000-0000-0000-0000-000000000002'
  const other = '00000000-0000-0000-0000-000000000003'
  const device = '00000000-0000-0000-0000-000000000004'
  const command = '00000000-0000-0000-0000-000000000005'
  async function session(id, role = 'authenticated') {
    await db.exec(`reset role; set role ${role}`)
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id])
  }
  async function timed(sql) {
    const started = Date.now()
    const value = (await db.query(sql)).rows[0].poll
    return { value, ms: Date.now() - started }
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

    await session(node)
    // Primera consulta: revisión distinta, devuelve la configuración sin esperar.
    const first = await timed('select brisa_wait(0,false,800) as poll')
    assert.ok(first.ms < 400, `primera consulta tardó ${first.ms} ms`)
    const revision = Number(first.value.config.revision)
    // Revisión ya aplicada y sin órdenes: espera el tiempo pedido.
    await db.query(`select brisa_poll(${revision},false)`)
    const idle = await timed(`select brisa_wait(${revision},false,800) as poll`)
    assert.ok(idle.ms >= 700, `sin órdenes respondió en ${idle.ms} ms`)
    assert.equal(idle.value.command, null)
    assert.ok(Number(idle.value.server_epoch) > 1700000000)
    // Con pulso no espera, para no bloquear la fila del equipo.
    const heartbeat = await timed(`select brisa_wait(${revision},true,800) as poll`)
    assert.ok(heartbeat.ms < 400, `con pulso tardó ${heartbeat.ms} ms`)
    // El tope es de 5 s aunque se pida más (aquí solo se comprueba que no falla con un valor negativo).
    const negative = await timed(`select brisa_wait(${revision},false,-5) as poll`)
    assert.ok(negative.ms < 400)

    await session(owner)
    await db.query('insert into commands(id,device_id,payload) values($1,$2,\'{"target":{"power":true}}\')', [command, device])
    await assert.rejects(db.query(`select brisa_wait(${revision},false,800)`))
    await session(node)
    const pending = await timed(`select brisa_wait(${revision},false,800) as poll`)
    assert.ok(pending.ms < 400, `con orden pendiente tardó ${pending.ms} ms`)
    assert.equal(pending.value.command.id, command)

    await session(other)
    await assert.rejects(db.query(`select brisa_wait(${revision},false,800)`))
    await session('', 'anon')
    await assert.rejects(db.query(`select brisa_wait(${revision},false,800)`))
  } finally {
    await db.close()
  }
})
