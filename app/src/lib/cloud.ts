import { createClient } from '@supabase/supabase-js'
import type { DeviceInfo, HistoryRecord, Order, Revision, ScheduleRecord, Snapshot, Target } from './api'

export const cloudMode = import.meta.env.VITE_DATA_SOURCE === 'supabase'
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const cloud = cloudMode && url && key ? createClient(url, key) : null

type Device = { id: string; name: string; owner_id: string; config_revision: number;
  applied_revision: number | null; last_seen: string | null; firmware_version: string | null }
type Command = { id: string; payload: { target: Target }; created_at: string; status: 'pending' | 'sent' | 'failed' }
const extras = ['swing_vertical', 'eco', 'turbo', 'sleep', 'display']
const DEFAULT_RATE = 0.1
const recentDevice = new WeakMap<NonNullable<typeof cloud>, { userId: string; device: Device; readAt: number }>()

export function cloudOrder(row: Command): Order {
  return {
    command_id: row.id, target: row.payload.target, created_at: row.created_at,
    delivery: row.status === 'failed' ? 'dispatch_failed'
      : row.status === 'pending' && Date.now() - Date.parse(row.created_at) > 20_000 ? 'timed_out' : row.status,
    effect: 'not_applicable', sent_event_id: null,
  }
}
export function cloudDevice(d: Device): DeviceInfo {
  const seen = d.last_seen ? Date.parse(d.last_seen) : 0
  return {
    device_id: d.id, name: d.name, adapter: 'lan', online: Date.now() - seen < 120_000, last_seen_at: d.last_seen,
    firmware_version: d.firmware_version, model: 'Longtime CS-12H', protocol: 'TCL112AC',
    protocol_confirmed: true, sensors: [], rssi_dbm: null, uptime_s: null, capabilities: { extras },
  }
}

type Reading = { ts: string; room_c: number | null; supply_c: number | null }

/**
 * Misma regla que brisa_usage (009). La salida sigue fría un rato después de parar, así que manda si baja o sube.
 * `readings`: de la más nueva a la más vieja. Si la última no lo aclara, vale la anterior que sí.
 */
export function estimateCompressor(readings: Reading[]): 'idle' | 'active' | 'unknown' {
  for (const [i, { ts, room_c, supply_c }] of readings.entries()) {
    if (room_c == null || supply_c == null) return 'unknown'
    const before = readings[i + 1]
    const fresh = !before || before.room_c == null || before.supply_c == null || Date.parse(ts) - Date.parse(before.ts) > 90_000
    const change = fresh ? 0 : supply_c - before.supply_c!
    if (room_c - supply_c <= 2 || change >= 1.5) return 'idle'
    if (change <= -1 || (Math.abs(change) < 0.5 && room_c - supply_c >= 10)) return 'active'
    if (fresh) return 'unknown'
  }
  return 'unknown'
}

type UsageRow = { from: string; observed_seconds: number; active_seconds: number; power: boolean | null; target_c: number | null }

/** Resume las horas enfriando. Potencia nominal de 1.082 W, con ±15 %, igual que el backend local. */
export function summarizeUsage(rows: UsageRow[], rate: number, previous: UsageRow[] = []): HistoryRecord['summary'] {
  const sum = (list: UsageRow[], key: 'observed_seconds' | 'active_seconds') => list.reduce((total, row) => total + row[key], 0)
  const observed = sum(rows, 'observed_seconds')
  const active = sum(rows, 'active_seconds')
  const range = (value: number, unit: string) => ({ value, low: value * 0.85, high: value * 1.15, unit })
  const kwh = active / 3600 * 1.082
  return {
    observed_seconds: observed,
    estimated_usage_hours: observed ? active / 3600 : null,
    // Con menos de seis días medidos, la comparación engañaría.
    previous_week_usage_hours: sum(previous, 'observed_seconds') >= 6 * 86_400 ? sum(previous, 'active_seconds') / 3600 : null,
    energy: observed ? range(kwh, 'kWh') : null,
    cost: observed && rate > 0 ? range(kwh * rate, 'USD') : null,
    compressor_duty_pct: observed ? active / observed * 100 : null,
  }
}

function revision(d: Device): Revision {
  return { desired_revision: d.config_revision, applied_revision: d.applied_revision,
    sync_status: d.config_revision === d.applied_revision ? 'applied' : 'pending', timezone: 'America/Guayaquil' }
}

function checked<T>({ data, error }: { data: T; error: unknown }): T {
  if (error) throw new Error('Supabase no pudo completar la solicitud.')
  return data
}

export async function cloudRequest<T>(path: string, method: string, body: unknown,
  signal?: AbortSignal, client = cloud): Promise<T> {
  if (!client) throw new Error('Falta configurar Supabase.')
  signal?.throwIfAborted()
  const { data: { session } } = await client.auth.getSession()
  const user = session?.user
  if (!user) throw new Error('Inicia sesión para continuar.')
  const [route] = path.split('?')
  const cached = recentDevice.get(client)
  const mayReuse = route === '/commands' && method === 'POST' && cached?.userId === user.id
    && Date.now() - cached.readAt < 10_000
  let d: Device | null
  if (mayReuse) {
    d = cached.device
  } else {
    let query = client.from('devices').select().eq('owner_id', user.id).order('id').limit(1)
    if (signal) query = query.abortSignal(signal)
    d = checked(await query.maybeSingle()) as Device | null
    if (d) recentDevice.set(client, { userId: user.id, device: d, readAt: Date.now() })
    else recentDevice.delete(client)
  }
  if (!d) throw new Error('Tu cuenta todavía no tiene un equipo vinculado.')
  signal?.throwIfAborted()
  const config = revision(d)
  const input = body as Record<string, unknown> | undefined
  const result = async (): Promise<unknown> => {
    if (route === '/status') {
      const [commands, sent, telemetry] = await Promise.all([
        client.from('commands').select().eq('device_id', d.id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
        client.from('device_state').select().eq('device_id', d.id).maybeSingle(),
        client.from('telemetry').select().eq('device_id', d.id).order('ts', { ascending: false }).limit(40),
      ])
      const order = checked(commands) as Command | null
      const report = checked(sent) as (NonNullable<Snapshot['sent']> & { command_id: string | null }) | null
      const readings = checked(telemetry) ?? []
      const sample = readings[0]
      const desired = order ? cloudOrder(order) : null
      if (desired && report?.command_id === desired.command_id) desired.sent_event_id = report.event_id
      return {
        server_time: new Date().toISOString(), configuration: config,
        device: { ...cloudDevice(d), sensors: sample
          ? [sample.room_c != null && 'room_c', sample.room_rh_pct != null && 'room_rh_pct',
            sample.supply_c != null && 'supply_c'].filter((name): name is string => !!name) : [] },
        desired,
        sent: report,
        measured: sample ? { ...sample, sampled_at: sample.ts, received_at: sample.ts,
          stale: Date.now() - Date.parse(sample.ts) > 120_000, estimated_compressor: estimateCompressor(readings) } : null,
      } satisfies Snapshot
    }
    if (route === '/commands' && method === 'POST') {
      if (!cloudDevice(d).online) throw new Error('El equipo está sin conexión.')
      const { command_id, ...payload } = input!
      return cloudOrder(checked(await client.from('commands')
        .insert({ id: command_id, device_id: d.id, payload }).select().single()) as Command)
    }
    if (route.startsWith('/commands/')) {
      return cloudOrder(checked(await client.from('commands').select().eq('device_id', d.id)
        .eq('id', route.split('/').at(-1)).single()) as Command)
    }
    if (route.startsWith('/schedules')) {
      const table = client.from('schedules')
      if (method === 'GET') {
        const rows = checked(await table.select().eq('device_id', d.id)) as ScheduleRecord[]
        return { ...config, items: rows.map(row => ({ ...row, next_run_at: null })) }
      }
      const id = route.split('/')[2]
      if (method === 'DELETE') return checked(await table.delete().eq('device_id', d.id).eq('id', id))
      const { label, enabled, local_time, days, target } = input!
      const value = { label, enabled, local_time, days, target, device_id: d.id }
      return checked(await (method === 'POST' ? table.insert(value)
        : table.update(value).eq('device_id', d.id).eq('id', id)))
    }
    if (route === '/limits') {
      const table = client.from('limits')
      if (method === 'GET') return { ...config, min_target_c: 18, max_continuous_minutes: 480,
        ...checked(await table.select().eq('device_id', d.id).maybeSingle()) as Partial<{
          min_target_c: number; max_continuous_minutes: number
        }> | null }
      return checked(await table.upsert({ device_id: d.id, min_target_c: input!.min_target_c,
        max_continuous_minutes: input!.max_continuous_minutes }))
    }
    const preferences = async () => checked(await client.from('preferences')
      .select('room_name,electricity_rate_usd_per_kwh').eq('device_id', d.id).maybeSingle()) as
      { room_name: string | null; electricity_rate_usd_per_kwh: number } | null
    if (route === '/settings' && method === 'GET') {
      const saved = await preferences()
      return { room_name: saved?.room_name ?? d.name, electricity_rate_usd_per_kwh: String(saved?.electricity_rate_usd_per_kwh ?? DEFAULT_RATE) }
    }
    if (route === '/settings' && method === 'PUT') return checked(await client.from('preferences').upsert({ device_id: d.id,
      room_name: input!.room_name, electricity_rate_usd_per_kwh: input!.electricity_rate_usd_per_kwh }))
    if (route === '/history' && method === 'GET') {
      const period = new URLSearchParams(path.split('?')[1]).get('period')
      const days = period === 'month' ? 30 : period === 'week' ? 7 : 1
      const [history, usageResult, saved] = await Promise.all([
        client.rpc('brisa_history', { p_device: d.id, p_days: days }),
        client.rpc('brisa_usage', { p_device: d.id, p_days: days === 7 ? 14 : days }),
        preferences(),
      ])
      const rows = checked(history) as Pick<HistoryRecord['items'][number], 'from' | 'to' | 'room_c' | 'supply_c'>[]
      const usage = checked(usageResult) as UsageRow[]
      const start = rows.length ? Date.parse(rows[0].from) : 0
      const weekAgo = Date.now() - 7 * 86_400_000
      const current = usage.filter(row => Date.parse(row.from) >= start)
      const previous = days === 7 ? usage.filter(row => Date.parse(row.from) < Math.min(start, weekAgo)) : []
      const slots = new Map(current.map(row => [Date.parse(row.from), row]))
      return { timezone: config.timezone, items: rows.map(row => {
        const slot = slots.get(Date.parse(row.from))
        return { ...row, power: slot?.power ?? null, target_c: slot?.target_c ?? null, coverage_pct: null, energy: null,
          compressor_duty_pct: slot?.observed_seconds ? slot.active_seconds / slot.observed_seconds * 100 : null }
      }), summary: summarizeUsage(current, saved?.electricity_rate_usd_per_kwh ?? DEFAULT_RATE, previous) } satisfies HistoryRecord
    }
    if (route === '/telemetry.csv' && method === 'GET') {
      const fields = ['ts', 'room_c', 'room_rh_pct', 'supply_c'] as const
      const lines = [fields.join(',')]
      let last = '1970-01-01T00:00:00Z'
      for (;;) {
        const page = checked(await client.from('telemetry').select(fields.join(','))
          .eq('device_id', d.id).gt('ts', last).order('ts').limit(500)) as unknown as
          (Record<typeof fields[number], string | number | null> & { ts: string })[]
        if (page.length === 0) break
        lines.push(...page.map(row => fields.map(field => row[field] ?? '').join(',')))
        last = page[page.length - 1].ts
      }
      return lines.join('\n')
    }
    if (route.startsWith('/predictions/')) return { estimate: null }
    if (route.startsWith('/sleep-feedback/') && method === 'GET') return { rating: null }
    throw new Error('Esta función está disponible en el modo local.')
  }
  return await result() as T
}

export function subscribeCloud(refresh: () => void) {
  const client = cloud
  if (!client) return () => {}
  const channel = client.channel('brisa-state')
  for (const table of ['device_state', 'devices', 'commands', 'telemetry']) {
    channel.on('postgres_changes', { schema: 'public', event: '*', table }, refresh)
  }
  channel.subscribe()
  return () => { void client.removeChannel(channel) }
}

