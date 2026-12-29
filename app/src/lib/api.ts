import { useCallback, useEffect, useRef, useState } from 'react'
import type { Ac, Rule, SendStatus } from '../store'
import { cloudMode, cloudRequest, subscribeCloud } from './cloud'

export const apiPath = '/api/v1'

export interface Target {
  power: boolean
  target_c: number
  mode: Ac['mode']
  fan: 'auto' | 'low' | 'medium' | 'high'
  extras: Record<string, boolean>
}

export interface Order {
  command_id: string
  target: Target
  delivery: 'pending' | 'sent' | 'rejected' | 'dispatch_failed' | 'timed_out'
  effect: 'waiting' | 'detected' | 'inconclusive' | 'not_applicable'
  sent_event_id: string | null
  created_at: string
}

export interface DeviceInfo {
  device_id: string
  name?: string
  adapter: 'mqtt' | 'simulated' | 'lan'
  online: boolean
  last_seen_at: string | null
  rssi_dbm: number | null
  uptime_s: number | null
  firmware_version: string | null
  model: string | null
  protocol: string | null
  protocol_confirmed: boolean
  sensors?: string[]
  capabilities: { extras: string[] }
}

export interface Snapshot {
  server_time: string
  desired: Order | null
  sent: { event_id: string; source: string; occurred_at: string; target: Target; timer_ends_at?: string | null } | null
  measured: {
    sampled_at: string | null
    received_at: string
    room_c: number | null
    room_rh_pct: number | null
    supply_c: number | null
    outdoor_c?: number | null
    stale: boolean
    estimated_compressor: 'idle' | 'active' | 'unknown'
  } | null
  device: DeviceInfo
  configuration: Revision
}

export interface Revision {
  desired_revision: number
  applied_revision: number | null
  sync_status: 'pending' | 'applied' | 'rejected'
  timezone: string
}

export interface ScheduleRecord {
  id: string
  label: string
  enabled: boolean
  local_time: string
  days: number[]
  target: Target
  next_run_at: string | null
}

export type ScheduleIndex = Revision & { items: ScheduleRecord[] }
export type LimitRecord = Revision & { min_target_c: number; max_continuous_minutes: number }
export type PreferenceRecord = { room_name: string; electricity_rate_usd_per_kwh: string | null }
export type EstimateRange = { value: number; low: number; high: number; unit: string }
export type HistoryRecord = {
  timezone: string
  items: {
    from: string; to: string; room_c: number | null; supply_c: number | null; target_c: number | null; power?: boolean | null;
    coverage_pct: number | null; compressor_duty_pct: number | null; energy: EstimateRange | null
  }[]
  summary: {
    observed_seconds: number; estimated_usage_hours: number | null; previous_week_usage_hours: number | null;
    energy: EstimateRange | null; cost: EstimateRange | null; compressor_duty_pct: number | null
  }
}

export async function request<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  if (cloudMode) return cloudRequest<T>(path, method, body, signal)
  const result = await fetch(apiPath + path, {
    method, cache: 'no-store', signal: signal ?? AbortSignal.timeout(8000),
    ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }),
  })
  if (!result.ok) {
    const data = await result.json().catch(() => null)
    throw new Error(data?.message ?? 'No se pudo contactar a Brisa.')
  }
  return await result.json() as T
}

const extras = {
  swingV: 'swing_vertical', swingH: 'swing_horizontal', eco: 'eco', turbo: 'turbo', sleep: 'sleep',
  ifeel: 'i_feel', light: 'display', mute: 'mute', gentle: 'gentle_wind',
} as const

export function encodeTarget(ac: Ac, allowed: string[]): Target {
  return {
    power: ac.power, target_c: ac.target, mode: ac.mode, fan: ac.fan === 'med' ? 'medium' : ac.fan,
    extras: Object.fromEntries(Object.entries(extras).filter(([, name]) => allowed.includes(name))
      .map(([field, name]) => [name, ac[field as keyof typeof extras]])),
  }
}

export function decodeTarget(target: Target, timer: string | null = null): Ac {
  const features = Object.fromEntries(Object.entries(extras).map(([field, name]) => [field, !!target.extras[name]]))
  return {
    ...(features as Pick<Ac, keyof typeof extras>), power: target.power, target: target.target_c, mode: target.mode,
    fan: target.fan === 'medium' ? 'med' : target.fan, timerEnd: timer ? Date.parse(timer) : null,
  }
}

export function orderStatus(order: Order | null, sent: Snapshot['sent']): SendStatus {
  if (!order) return 'idle'
  if (order.delivery === 'pending') return 'sending'
  if (order.delivery !== 'sent') return 'error'
  if (order.sent_event_id !== sent?.event_id) return 'idle'
  if (order.effect === 'detected') return 'verified'
  if (order.effect === 'inconclusive') return 'unconfirmed'
  return order.effect === 'waiting' ? 'sent' : 'reported'
}

export function decodeRule(rule: ScheduleRecord): Rule {
  const target = decodeTarget(rule.target)
  return { id: rule.id, name: rule.label, time: rule.local_time.slice(0, 5), days: rule.days.map(day => day % 7),
    action: target.power ? 'on' : 'off', target: target.target, mode: target.mode, fan: target.fan,
    sleep: target.sleep, eco: target.eco, enabled: rule.enabled, nextAt: rule.next_run_at ? Date.parse(rule.next_run_at) : null }
}

export function encodeRule(rule: Rule, expected_revision: number) {
  return {
    label: rule.name, local_time: rule.time, enabled: rule.enabled, days: rule.days.map(day => day || 7),
    target: { power: rule.action === 'on', target_c: rule.target, mode: rule.mode,
      fan: rule.fan === 'med' ? 'medium' : rule.fan, extras: { sleep: rule.sleep, eco: rule.eco } },
    expected_revision,
  }
}

export function localDate(timestamp: number, timeZone = 'America/Guayaquil') {
  const fields = new Intl.DateTimeFormat('es-EC', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(timestamp)
  return ['year', 'month', 'day'].map(type => fields.find(field => field.type === type)?.value).join('-')
}

export function useDeviceConnection(enabled: boolean) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [connection, setConnection] = useState<'loading' | 'online' | 'offline'>('loading')
  const lastContact = useRef(0)
  const cloudFailures = useRef(0)
  const accept = useCallback((data: Snapshot) => {
    if (!data?.device || typeof data.server_time !== 'string') return
    lastContact.current = performance.now()
    cloudFailures.current = 0
    setSnapshot(prior => prior && prior.server_time > data.server_time ? prior : data)
    setConnection('online')
  }, [])
  const refresh = useCallback(async (signal?: AbortSignal) => {
    const started = performance.now()
    try {
      const data = await request<Snapshot>('/status', 'GET', undefined, signal)
      if (!data?.device || typeof data.server_time !== 'string') throw new Error('Respuesta de Brisa inválida.')
      if (!signal?.aborted) accept(data)
    } catch (error) {
      if ((!signal?.aborted || signal.reason?.name === 'TimeoutError') && lastContact.current <= started) {
        if (!cloudMode || lastContact.current === 0 || ++cloudFailures.current >= 2) {
          setConnection('offline')
        }
      }
      throw error
    }
  }, [accept])
  useEffect(() => {
    if (!enabled) return
    let stopped = false
    let delay = 500
    let socket: WebSocket
    let retry: number | undefined
    let watchdog: number | undefined
    let snapshotStream = false
    let polling = false
    let refreshQueued = false
    const controller = new AbortController()
    const poll = async () => {
      if (controller.signal.aborted || (cloudMode && document.visibilityState === 'hidden')) return
      if (polling) {
        refreshQueued = cloudMode
        return
      }
      polling = true
      try {
        await refresh(AbortSignal.any([controller.signal, AbortSignal.timeout(4500)]))
      } catch {
        // La comprobación actualiza el estado y se repetirá mientras no haya WebSocket.
      } finally {
        polling = false
        if (refreshQueued) {
          refreshQueued = false
          void poll()
        }
      }
    }
    const connect = () => {
      socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${apiPath}/stream`)
      const watch = () => {
        window.clearTimeout(watchdog)
        watchdog = window.setTimeout(() => socket.close(), 7000)
      }
      watch()
      socket.onmessage = event => {
        try {
          const data = JSON.parse(event.data)
          if (data.type === 'snapshot') {
            snapshotStream = true
            accept(data.data)
            watch()
            delay = 500
          }
        } catch { /* Se conserva la última lectura válida. */ }
      }
      socket.onerror = () => socket.close()
      socket.onclose = () => {
        window.clearTimeout(watchdog)
        if (stopped) return
        snapshotStream = false
        void poll()
        retry = window.setTimeout(connect, delay)
        delay = Math.min(delay * 2, 10000)
      }
    }
    if (cloudMode) {
      const unsubscribe = subscribeCloud(() => void poll())
      const wake = () => {
        if (document.visibilityState === 'visible') void poll()
      }
      void poll()
      const heartbeat = window.setInterval(() => void poll(), 4000)
      document.addEventListener('visibilitychange', wake)
      window.addEventListener('pageshow', wake)
      window.addEventListener('online', wake)
      return () => {
        controller.abort()
        window.clearInterval(heartbeat)
        document.removeEventListener('visibilitychange', wake)
        window.removeEventListener('pageshow', wake)
        window.removeEventListener('online', wake)
        unsubscribe()
      }
    }
    connect()
    void poll()
    const fallback = window.setInterval(() => { if (!snapshotStream) void poll() }, 5000)
    return () => {
      stopped = true
      controller.abort()
      window.clearInterval(fallback)
      window.clearTimeout(retry)
      window.clearTimeout(watchdog)
      socket.onclose = null
      socket.onmessage = null
      socket.close()
    }
  }, [accept, enabled, refresh])
  return { snapshot, connection, refresh, accept }
}
