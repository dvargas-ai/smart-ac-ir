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

/** Misma regla que el backend local: 4 °C o más de diferencia es en marcha; 2 °C o menos, en reposo. */
export function estimateCompressor(room: number | null, supply: number | null): 'idle' | 'active' | 'unknown' {
  if (room == null || supply == null) return 'unknown'
  const delta = room - supply
  return delta >= 4 ? 'active' : delta <= 2 ? 'idle' : 'unknown'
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
        client.from('telemetry').select().eq('device_id', d.id).order('ts', { ascending: false }).limit(1).maybeSingle(),
      ])
      const order = checked(commands) as Command | null
      const report = checked(sent) as (NonNullable<Snapshot['sent']> & { command_id: string | null }) | null
      const sample = checked(telemetry)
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
          stale: Date.now() - Date.parse(sample.ts) > 120_000, estimated_compressor: estimateCompressor(sample.room_c, sample.supply_c) } : null,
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
    if (route === '/settings' && method === 'GET') return { room_name: d.name, electricity_rate_usd_per_kwh: null }
    if (route === '/history' && method === 'GET') {
      const period = new URLSearchParams(path.split('?')[1]).get('period')
      const days = period === 'month' ? 30 : period === 'week' ? 7 : 1
      const rows = checked(await client.rpc('brisa_history', { p_device: d.id, p_days: days })) as
        Pick<HistoryRecord['items'][number], 'from' | 'to' | 'room_c' | 'supply_c'>[]
      return { timezone: config.timezone, items: rows.map(row => ({ ...row,
        target_c: null, coverage_pct: null, compressor_duty_pct: null, energy: null })),
        summary: { observed_seconds: 0, estimated_usage_hours: null, previous_week_usage_hours: null,
          energy: null, cost: null, compressor_duty_pct: null } } satisfies HistoryRecord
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

