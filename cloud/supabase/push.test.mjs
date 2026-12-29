import assert from 'node:assert/strict'
import { createECDH, createDecipheriv, hkdfSync, webcrypto } from 'node:crypto'
import { test } from 'node:test'

let handler
const env = { SUPABASE_URL: 'https://db.example', SUPABASE_SERVICE_ROLE_KEY: 'eyJ.clave', SUPABASE_ANON_KEY: 'eyJ.publica' }
globalThis.Deno = { env: { get: name => env[name] }, serve: work => { handler = work } }
const { encrypt, vapid, wording } = await import('./functions/brisa-push/index.ts')
const b = text => Buffer.from(text, 'base64url')

/** Lo que hace el teléfono: descifra con node:crypto, aparte del código que se prueba. */
function decrypt(message, receiver, auth) {
  const data = Buffer.from(message), salt = data.subarray(0, 16), sender = data.subarray(21, 86), body = data.subarray(86)
  const secret = Buffer.from(hkdfSync('sha256', receiver.computeSecret(sender), auth,
    Buffer.concat([Buffer.from('WebPush: info\0'), receiver.getPublicKey(), sender]), 32))
  const key = Buffer.from(hkdfSync('sha256', secret, salt, 'Content-Encoding: aes128gcm\0', 16))
  const iv = Buffer.from(hkdfSync('sha256', secret, salt, 'Content-Encoding: nonce\0', 12))
  const cipher = createDecipheriv('aes-128-gcm', key, iv).setAuthTag(body.subarray(-16))
  const plain = Buffer.concat([cipher.update(body.subarray(0, -16)), cipher.final()])
  assert.equal(plain.at(-1), 2)
  return plain.subarray(0, -1).toString()
}

test('el cifrado coincide con el ejemplo oficial del RFC 8291', async () => {
  const pub = b('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8')
  const jwk = { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') }
  const curve = { name: 'ECDH', namedCurve: 'P-256' }
  const pair = { publicKey: await webcrypto.subtle.importKey('jwk', jwk, curve, true, []),
    privateKey: await webcrypto.subtle.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, curve, true, ['deriveBits']) }
  const phone = { endpoint: '', auth: 'BTBZMqHH6r4Tts7J_aSIgg',
    p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4' }
  const message = await encrypt('When I grow up, I want to be a watermelon', phone, pair, new Uint8Array(b('DGv6ra1nlYgDCS1FRnbzlw')))
  assert.equal(Buffer.from(message).toString('base64url'),
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN')
})

test('crea sus claves una vez, envía el aviso cifrado y retira teléfonos dados de baja', async t => {
  let config = null
  const removed = [], pushes = []
  const receiver = createECDH('prime256v1'); receiver.generateKeys()
  const auth = webcrypto.getRandomValues(new Uint8Array(16))
  const phone = path => ({ endpoint: `https://push.example/${path}`, p256dh: receiver.getPublicKey('base64url'), auth: Buffer.from(auth).toString('base64url') })
  const alert = { id: '11111111-2222-3333-4444-555555555555', kind: 'running', occurred_at: '2026-12-27T01:00:00Z', revision: 1, detail: { supply_c: 8.34 } }
  let pending = true
  t.mock.method(console, 'error', () => {})
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url.startsWith('https://push.example')) {
      pushes.push({ url, init })
      return new Response(null, { status: { ok: 201, gone: 410 }[url.split('/').pop()] ?? 500 })
    }
    assert.equal(init.headers.apikey, 'eyJ.clave')
    if (url.includes('/rpc/brisa_claim_alert')) {
      const claim = pending ? { alert, silent: false, keys: { public: config.public_key, jwk: config.private_jwk }, phones: ['gone', 'roto', 'ok'].map(phone) } : null
      pending = false
      return Response.json(claim)
    }
    if (init.method === 'DELETE') { removed.push(decodeURIComponent(url.split('eq.')[1])); return new Response(null, { status: 204 }) }
    if (init.method === 'POST') { config ??= JSON.parse(init.body); return new Response(null, { status: 201 }) }
    return Response.json(config ? [{ public_key: config.public_key }] : [])
  })
  const get = async () => (await (await handler(new Request('https://f/', { method: 'GET' }))).json()).public_key
  const key = await get()
  assert.equal(b(key).length, 65)
  assert.equal(await get(), key)
  assert.equal(config.gateway_key, 'eyJ.publica')
  assert.equal(config.url, 'https://db.example/functions/v1/brisa-push')

  const post = body => handler(new Request('https://f/', { method: 'POST', body: JSON.stringify(body) }))
  assert.equal((await post({ id: 'x' })).status, 400)
  const response = await post({ id: alert.id })
  assert.equal(response.status, 204)
  assert.equal(await response.text(), '')
  assert.equal(pushes.length, 3)
  assert.deepEqual(removed, ['https://push.example/gone'])
  const { init } = pushes.find(push => push.url.endsWith('ok'))
  assert.deepEqual(JSON.parse(decrypt(init.body, receiver, auth)), { id: alert.id, kind: 'running', at: alert.occurred_at, silent: false,
    title: 'El aire parece encendido', body: 'Brisa no oyó el cambio, pero la salida está a 8,3°.' })
  assert.match(init.headers.topic, /^[A-Za-z0-9_-]{1,32}$/)

  // La firma VAPID es válida con la clave pública que recibió el teléfono.
  const [, token, k] = init.headers.authorization.match(/^vapid t=(.+), k=(.+)$/)
  assert.equal(k, key)
  const [head, claims, signature] = token.split('.')
  assert.equal(JSON.parse(b(claims)).aud, 'https://push.example')
  const verifier = await webcrypto.subtle.importKey('raw', b(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
  assert.ok(await webcrypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, verifier, b(signature), Buffer.from(`${head}.${claims}`)))
  await post({ id: alert.id })
  assert.equal(pushes.length, 3)
})

test('los textos son cortos y claros', () => {
  const remote = to => wording({ kind: 'remote', detail: { to } })
  assert.deepEqual(remote({ power: true, mode: 'cool', target_c: 25, fan: 'low' }), { title: 'Cambio con el control remoto', body: 'Frío · 25° · ventilador bajo' })
  assert.equal(remote({ power: true, mode: 'fan', target_c: 25, fan: 'auto' }).body, 'Ventilador · ventilador automático')
  assert.equal(remote({ power: false }).title, 'Apagado con el control remoto')
})
