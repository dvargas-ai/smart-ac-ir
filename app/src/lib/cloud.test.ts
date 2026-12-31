import { afterEach, describe, expect, it, vi } from 'vitest'
import { cloud, cloudRequest, estimateCompressor } from './cloud'
import type { Order, Snapshot } from './api'

const target = { power: true, target_c: 24, mode: 'cool', fan: 'auto', extras: {} }
const now = Date.parse('2026-12-16T15:00:00Z')

function mockClient(lastSeen = now) {
  const table = (data: unknown) => {
    const query = { eq: vi.fn(), select: vi.fn(), order: vi.fn(), limit: vi.fn(), insert: vi.fn(),
      single: vi.fn().mockResolvedValue({ data }), maybeSingle: vi.fn().mockResolvedValue({ data }) }
    for (const method of [query.eq, query.select, query.order, query.limit, query.insert]) method.mockReturnValue(query)
    return query
  }
  const commands = table({ id: 'command', status: 'pending', payload: { target }, created_at: new Date(now).toISOString() })
  const tables: Record<string, ReturnType<typeof table>> = {
    commands, device_state: table(null), telemetry: table([]),
    devices: table({ id: 'equipment', owner_id: 'owner', config_revision: 2, applied_revision: 1,
      last_seen: new Date(lastSeen).toISOString() }),
  }
  tables.telemetry.limit.mockResolvedValue({ data: [] })
  const client = {
    auth: { getSession: vi.fn().mockResolvedValue({ data: { session: { user: { id: 'owner' } } } }) },
    from: vi.fn((name: string) => tables[name]),
  }
  return { client: client as unknown as NonNullable<typeof cloud>, commands, devices: tables.devices }
}

/** Una lectura por minuto, escritas de la más vieja a la más nueva. */
const readings = (supply: (number | null)[], room = 26.1) => supply.map((supply_c, i) => ({
  ts: new Date(now + i * 60_000).toISOString(), room_c: room, supply_c })).reverse()

it('sigue un ciclo real del compresor aunque la salida siga fría al parar', () => {
  // 30 de diciembre de 2026: para a las 17:23 y vuelve a las 17:26.
  const cycle = [7.36, 12.72, 17.34, 18.68, 17.19, 11.25, 8.41]
  expect(cycle.map((_, i) => estimateCompressor(readings(cycle.slice(0, i + 1)))))
    .toEqual(['active', 'idle', 'idle', 'idle', 'active', 'active', 'active'])
})

it('no adivina el compresor sin datos claros', () => {
  expect(estimateCompressor([])).toBe('unknown')
  expect(estimateCompressor(readings([null]))).toBe('unknown')
  expect(estimateCompressor(readings([18]))).toBe('unknown')
  expect(estimateCompressor(readings([27.5]))).toBe('idle')
  expect(estimateCompressor(readings([8, null, 18]))).toBe('unknown')
  const [last, , old] = readings([8, 0, 18])
  expect(estimateCompressor([last, old])).toBe('unknown') // hubo un corte entre las dos
})

describe('adaptador Supabase', () => {
  afterEach(() => vi.restoreAllMocks())

  it('muestra pedido pendiente y no inventa emisión ni mediciones', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(now)
    const { client, devices } = mockClient()
    const status = await cloudRequest<Snapshot>('/status', 'GET', undefined, undefined, client)
    expect(devices.eq).toHaveBeenCalledWith('owner_id', 'owner')
    expect(status.desired?.delivery).toBe('pending')
    expect(status.sent).toBeNull()
    expect(status.measured).toBeNull()
    expect(status.configuration.sync_status).toBe('pending')
  })

  it('encola al equipo seleccionado y bloquea pedidos tras dos minutos sin pulso', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(now)
    const payload = { command_id: 'command', target }
    const online = mockClient()
    const order = await cloudRequest<Order>('/commands', 'POST', payload, undefined, online.client)
    expect(order.delivery).toBe('pending')
    expect(online.commands.insert).toHaveBeenCalledWith({ id: 'command', device_id: 'equipment', payload: { target } })
    const offline = mockClient(now - 120_001)
    await expect(cloudRequest('/commands', 'POST', payload, undefined, offline.client)).rejects.toThrow('sin conexión')
    expect(offline.commands.insert).not.toHaveBeenCalled()
  })

  it('reutiliza la selección reciente solo para la misma cuenta y vuelve a consultar cuando vence', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now)
    const { client, devices } = mockClient()
    const payload = { command_id: 'command', target }
    await cloudRequest('/status', 'GET', undefined, undefined, client)
    await cloudRequest('/commands', 'POST', payload, undefined, client)
    expect(devices.maybeSingle).toHaveBeenCalledTimes(1)

    clock.mockReturnValue(now + 10_001)
    await cloudRequest('/commands', 'POST', payload, undefined, client)
    expect(devices.maybeSingle).toHaveBeenCalledTimes(2)

    vi.mocked(client.auth.getSession).mockResolvedValueOnce({
      data: { session: { user: { id: 'other' } } }, error: null,
    } as Awaited<ReturnType<typeof client.auth.getSession>>)
    await cloudRequest('/commands', 'POST', payload, undefined, client)
    expect(devices.maybeSingle).toHaveBeenCalledTimes(3)
    expect(devices.eq).toHaveBeenLastCalledWith('owner_id', 'other')
  })
})

