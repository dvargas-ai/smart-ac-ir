// brisa-push · Supabase Edge Function. Manda los avisos de Brisa al teléfono (Web Push).
// GET  → clave pública para suscribir un teléfono. La primera vez crea el par de claves.
// POST → {"id": "<aviso>"}: envía ese aviso una sola vez. Lo llama la base de datos.
// Se despliega con «Verify JWT» encendido. Además, quien la llame solo puede pedir un aviso pendiente
// por su UUID, y la respuesta nunca incluye datos del aviso.
// Sin dependencias: RFC 8291 (cifrado), RFC 8188 (aes128gcm) y RFC 8292 (VAPID) con WebCrypto.

type Phone = { endpoint: string; p256dh: string; auth: string }
type Target = { power?: boolean; mode?: string; target_c?: number; fan?: string }
type Alert = { id: string; kind: 'remote' | 'running' | 'stopped' | 'probe'; occurred_at: string; revision: number
  detail: { to?: Target; supply_c?: number; room_c?: number } }
type Claim = { alert: Alert; silent: boolean; keys: { public: string; jwk: JsonWebKey } | null; phones: Phone[] }

const utf8 = new TextEncoder()
const url64 = (data: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(data)))
  .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
const bytes = (text: string) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))
const join = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((size, part) => size + part.length, 0))
  let at = 0
  for (const part of parts) { out.set(part, at); at += part.length }
  return out
}
const ecdh = { name: 'ECDH', namedCurve: 'P-256' }

async function hkdf(secret: Uint8Array, salt: Uint8Array, info: Uint8Array, length: number) {
  const key = await crypto.subtle.importKey('raw', secret as BufferSource, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: info as BufferSource }, key, length * 8))
}

export async function encrypt(text: string, phone: Phone, pair?: CryptoKeyPair, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const sender = pair ?? await crypto.subtle.generateKey(ecdh, true, ['deriveBits']) as CryptoKeyPair
  const senderPublic = new Uint8Array(await crypto.subtle.exportKey('raw', sender.publicKey))
  const phonePublic = bytes(phone.p256dh)
  const phoneKey = await crypto.subtle.importKey('raw', phonePublic, ecdh, false, [])
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: phoneKey }, sender.privateKey, 256))
  const secret = await hkdf(shared, bytes(phone.auth), join(utf8.encode('WebPush: info\0'), phonePublic, senderPublic), 32)
  const key = await crypto.subtle.importKey('raw',
    await hkdf(secret, salt, utf8.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt'])
  const iv = await hkdf(secret, salt, utf8.encode('Content-Encoding: nonce\0'), 12)
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(utf8.encode(text), new Uint8Array([2]))))
  return join(salt, new Uint8Array([0, 0, 16, 0, senderPublic.length]), senderPublic, body)
}

export async function vapid(endpoint: string, keys: { public: string; jwk: JsonWebKey }, subject: string) {
  const part = (value: unknown) => url64(utf8.encode(JSON.stringify(value)))
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })}`
  const key = await crypto.subtle.importKey('jwk', { ...keys.jwk, key_ops: ['sign'] }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, utf8.encode(unsigned))
  return `vapid t=${unsigned}.${url64(signature)}, k=${keys.public}`
}

const MODE: Record<string, string> = { cool: 'Frío', dry: 'Seco', fan: 'Ventilador' }
const FAN: Record<string, string> = { auto: 'automático', low: 'bajo', medium: 'medio', high: 'alto' }
const degrees = (value?: number) => `${(value ?? 0).toFixed(1).replace('.', ',')}°`

/** Una línea clara y sin adornos; el detalle completo se lee al abrir la app. */
export function wording({ kind, detail }: Alert) {
  if (kind === 'remote') {
    const to = detail.to ?? {}
    return { title: to.power ? 'Cambio con el control remoto' : 'Apagado con el control remoto',
      body: to.power ? [MODE[to.mode ?? ''], to.mode === 'fan' ? '' : `${to.target_c}°`, `ventilador ${FAN[to.fan ?? ''] ?? to.fan}`]
        .filter(Boolean).join(' · ') : 'Toca para ver los detalles.' }
  }
  if (kind === 'running') return { title: 'El aire parece encendido',
    body: `Brisa no oyó el cambio, pero la salida está a ${degrees(detail.supply_c)}.` }
  if (kind === 'stopped') return { title: 'El aire parece apagado', body: 'Brisa no oyó el cambio, pero la salida dejó de enfriar.' }
  return { title: 'Revisa la sonda', body: 'El cuarto se enfría, pero la sonda no lo nota.' }
}

function database() {
  const base = Deno.env.get('SUPABASE_URL')!
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!).default
  return async (path: string, method = 'GET', body?: unknown, prefer = '') => {
    const response = await fetch(`${base}/rest/v1/${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body),
      headers: { apikey: key, ...(key.startsWith('eyJ') ? { authorization: `Bearer ${key}` } : {}),
        'content-type': 'application/json', ...(prefer ? { prefer } : {}) } })
    if (!response.ok) throw new Error(`Base de datos: ${response.status}`)
    const text = await response.text()
    return text ? JSON.parse(text) : null
  }
}

async function publicKey() {
  const db = database()
  const read = async () => (await db('push_config?select=public_key'))[0]?.public_key as string | undefined
  const saved = await read()
  if (saved) return saved
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair
  const { kty, crv, x, y, d } = await crypto.subtle.exportKey('jwk', pair.privateKey)
  await db('push_config?on_conflict=id', 'POST', { url: `${Deno.env.get('SUPABASE_URL')}/functions/v1/brisa-push`,
    gateway_key: Deno.env.get('SUPABASE_ANON_KEY'),
    public_key: url64(await crypto.subtle.exportKey('raw', pair.publicKey)), private_jwk: { kty, crv, x, y, d } },
  'resolution=ignore-duplicates')
  return await read()
}

async function deliver(id: string) {
  const db = database()
  const claim = await db('rpc/brisa_claim_alert', 'POST', { p_id: id }) as Claim | null
  if (!claim?.keys) return
  const { alert, keys, silent } = claim
  // Las siguientes versiones de una ráfaga reemplazan el aviso sin volver a sonar.
  const message = JSON.stringify({ id: alert.id, kind: alert.kind, at: alert.occurred_at,
    silent: silent || alert.revision > 1, ...wording(alert) })
  await Promise.all(claim.phones.map(async phone => {
    const response = await fetch(phone.endpoint, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000),
      body: await encrypt(message, phone) as BodyInit, headers: {
        authorization: await vapid(phone.endpoint, keys, 'https://brisa-ac.pages.dev'),
        'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream',
        ttl: '43200', urgency: 'high', topic: alert.id.replaceAll('-', '') } })
    // 404 o 410: el teléfono retiró el permiso o desinstaló la app.
    if (response.status === 404 || response.status === 410) {
      await db(`push_subscriptions?endpoint=eq.${encodeURIComponent(phone.endpoint)}`, 'DELETE')
    } else if (!response.ok) console.error('Servicio de avisos:', response.status)
  }).map(job => job.catch(error => console.error('Envío fallido:', error.message))))
}

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info' }
Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    if (request.method === 'GET') return Response.json({ public_key: await publicKey() }, { headers: cors })
    const { id } = await request.json()
    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) return new Response(null, { status: 400 })
    await deliver(id)
    return new Response(null, { status: 204 })
  } catch (error) {
    console.error((error as Error).message)
    return new Response(null, { status: 500, headers: cors })
  }
})
