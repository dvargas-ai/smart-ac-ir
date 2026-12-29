import { useCallback, useEffect, useRef, useState } from 'react'
import {
  decodeRule, decodeTarget, encodeRule, encodeTarget, localDate, orderStatus, request, useDeviceConnection,
  type EstimateRange, type LimitRecord, type Order, type PreferenceRecord, type ScheduleIndex, type Snapshot,
} from './api'
import { LIMIT_OFF_MIN, LIMIT_OFF_MINUTES } from './limits'
import { readDismissedRemote, saveDismissedRemote } from './notice'
import type { Ac, Limits, Rule, SendState, Settings, Toast } from '../store'

// Quién cambió el aire después del último pedido de la app (ver la tabla events en Supabase).
const OTHER_SOURCES = ['remote', 'schedule', 'timer', 'safety', 'sensor']
import { cloudMode } from './cloud'

const OFF = decodeTarget({ power: false, target_c: 24, mode: 'cool', fan: 'auto', extras: {} })
type Draft = { value: Ac; token: number; timer?: number | null }
type Sleep = 'cold' | 'good' | 'hot' | null

export function useLiveStore(enabled: boolean, clock: number, toast: (notice: Omit<Toast, 'id'>) => void) {
  const { snapshot, connection, refresh, accept } = useDeviceConnection(enabled)
  const [draft, setDraft] = useState<Draft | null>(null)
  const pending = useRef<Draft | null>(null)
  const token = useRef(0)
  const debounce = useRef<number | undefined>(undefined)
  const flush = useRef<(() => void) | null>(null)
  const [delivery, setDelivery] = useState<SendState['status'] | null>(null)
  const [schedules, setSchedules] = useState<ScheduleIndex | null>(null)
  const [storedLimits, setStoredLimits] = useState<LimitRecord | null>(null)
  const [prefs, setPrefs] = useState<Partial<Settings>>({})
  const [sleepAnswer, setSleepLocal] = useState<Sleep>(null)
  const [estimate, setEstimate] = useState<EstimateRange | null>(null)
  const [dismissedRemote, setDismissedRemote] = useState(readDismissedRemote)
  const busyConfig = useRef(false)
  const prefsTimer = useRef<number | undefined>(undefined)
  const prefsRef = useRef<Partial<Settings>>({})

  const revision = snapshot?.configuration.desired_revision
  const day = localDate(clock, snapshot?.configuration.timezone)
  const offline = connection !== 'online' || !snapshot?.device.online
  const canCommand = !offline && snapshot?.configuration.sync_status === 'applied'
  const extras = snapshot?.device.capabilities.extras ?? []
  const report = snapshot?.sent
  const order = snapshot?.desired
  const measured = snapshot?.measured
  const sent = report ? decodeTarget(report.target, report.timer_ends_at)
    : extras.includes('display') && snapshot?.device.adapter === 'lan' ? { ...OFF, light: true } : OFF
  const desired = order && (!cloudMode || !['dispatch_failed', 'timed_out', 'rejected'].includes(order.delivery))
    ? decodeTarget(order.target, report?.timer_ends_at) : null
  if (desired && snapshot?.device.adapter === 'lan' && order?.target.extras.display === undefined) {
    desired.light = sent.light
  }
  const remoteIsNewer = !!report && report.source !== 'app' && (!order || report.occurred_at >= order.created_at)
  const ac = draft?.value ?? (remoteIsNewer ? sent : desired ?? sent)
  const rules = schedules?.items.map(decodeRule) ?? []
  // "Desactivado" se guarda con valores que el equipo ya entiende (sin reprogramarlo):
  // mínimo 16 °C (el del aire) y apagado automático a los 7 días (el máximo permitido).
  const storedMin = storedLimits?.min_target_c ?? 18
  const storedMinutes = storedLimits?.max_continuous_minutes ?? 480
  const limits: Limits = { minOn: storedMin > LIMIT_OFF_MIN, min: storedMin > LIMIT_OFF_MIN ? storedMin : 18,
    autoOffOn: storedMinutes < LIMIT_OFF_MINUTES, hours: storedMinutes < LIMIT_OFF_MINUTES ? storedMinutes / 60 : 8 }
  const fresh = measured ? Math.max(0, (clock - Date.parse(measured.sampled_at ?? measured.received_at)) / 1000) : 0
  const lastSeen = snapshot?.device.last_seen_at

  useEffect(() => {
    if (!enabled || connection !== 'online') return
    const controller = new AbortController()
    void request<PreferenceRecord>('/settings', 'GET', undefined, controller.signal).then(value => {
      const next = { room: value.room_name, price: Number(value.electricity_rate_usd_per_kwh ?? 0) }
      prefsRef.current = next
      setPrefs(next)
    }).catch(() => {})
    return () => controller.abort()
  }, [enabled, connection])
  const reloadConfig = useCallback(async (signal?: AbortSignal) => {
    const [index, limit] = await Promise.all([
      request<ScheduleIndex>('/schedules', 'GET', undefined, signal),
      request<LimitRecord>('/limits', 'GET', undefined, signal),
    ])
    setSchedules(index)
    setStoredLimits(limit)
  }, [])
  useEffect(() => {
    if (!enabled || connection !== 'online' || !revision) return
    const controller = new AbortController()
    void reloadConfig(controller.signal).catch(() => {})
    return () => controller.abort()
  }, [enabled, connection, revision, snapshot?.configuration.sync_status, reloadConfig])
  useEffect(() => {
    if (!enabled || connection !== 'online') return
    const controller = new AbortController()
    void request<{ rating: 'cold' | 'comfortable' | 'hot' | null }>(`/sleep-feedback/${day}`, 'GET', undefined, controller.signal)
      .then(value => setSleepLocal(value.rating === 'comfortable' ? 'good' : value.rating)).catch(() => {})
    return () => controller.abort()
  }, [enabled, connection, day])
  useEffect(() => {
    if (!enabled || offline || !ac.power || ac.mode === 'fan') {
      setEstimate(null)
      return
    }
    const controller = new AbortController()
    void request<{ estimate: EstimateRange | null }>(`/predictions/time-to-target?target_c=${ac.target}`, 'GET', undefined, controller.signal)
      .then(result => setEstimate(result.estimate)).catch(() => { if (!controller.signal.aborted) setEstimate(null) })
    return () => controller.abort()
  }, [enabled, offline, ac.power, ac.mode, ac.target, measured?.sampled_at, report?.event_id])
  // Si se bloquea el teléfono o se sale de la app durante la espera, la orden sale ya.
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flush.current?.() }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [])
  useEffect(() => () => {
    window.clearTimeout(debounce.current)
    window.clearTimeout(prefsTimer.current)
  }, [])

  const warn = (reason: unknown) => toast({ tone: 'warn', title: 'No se pudo guardar el cambio',
    body: reason instanceof Error ? reason.message : 'Inténtalo de nuevo.' })

  async function submit(next: Draft) {
    setDelivery('sending')
    try {
      const order = await request<Order>('/commands', 'POST', {
        command_id: crypto.randomUUID(), target: encodeTarget(next.value, extras),
        ...(next.timer !== undefined ? { timer_minutes: next.timer } : {}),
      })
      if (next.token !== token.current) return
      await refresh()
      if (next.token === token.current) {
        if (order.delivery === 'rejected' || order.delivery === 'dispatch_failed') setDelivery('error')
        else setDelivery(null)
        pending.current = null
        setDraft(null)
      }
    } catch (reason) {
      if (next.token !== token.current) return
      setDelivery('error')
      warn(reason)
    }
  }

  function update(patch: Partial<Ac>, options: { now?: boolean; wait?: number } = {}) {
    if (!canCommand) return
    const old = pending.current
    const next: Draft = { value: { ...(old?.value ?? ac), ...patch }, token: ++token.current, timer: old?.timer }
    if ('timerEnd' in patch) {
      next.timer = patch.timerEnd ? Math.round((patch.timerEnd - clock) / 60000) : null
    }
    pending.current = next
    setDraft(next)
    setDelivery('pending')
    window.clearTimeout(debounce.current)
    const send = () => {
      window.clearTimeout(debounce.current)
      flush.current = null
      void submit(next)
    }
    if (options.now) send()
    else {
      flush.current = send
      debounce.current = window.setTimeout(send, options.wait ?? (cloudMode ? 150 : 300))
    }
  }

  async function mutateConfig(work: () => Promise<unknown>) {
    if (busyConfig.current) {
      warn(new Error('Espera a que se guarde el cambio anterior.'))
      return
    }
    busyConfig.current = true
    try {
      await work()
      await reloadConfig()
      toast({ tone: 'ok', title: 'Configuración guardada' })
    } catch (reason) {
      warn(reason)
      await reloadConfig().catch(() => {})
    } finally {
      busyConfig.current = false
    }
  }

  const setRules = (updater: (previous: Rule[]) => Rule[]) => {
    if (!schedules) return
    const updated = updater(rules)
    // Una rutina puede cambiar dos horarios a la vez (encender y apagar), así que se
    // aplican todos los cambios en orden, pidiendo la revisión vigente antes de cada uno.
    const removed = rules.filter(old => !updated.some(next => old.id === next.id))
    const changed = updated.filter(next => next !== rules.find(old => old.id === next.id))
    if (!removed.length && !changed.length) return
    void mutateConfig(async () => {
      let rev = schedules.desired_revision
      const fresh = async () => { rev = (await request<ScheduleIndex>('/schedules', 'GET')).desired_revision }
      for (const [i, old] of removed.entries()) {
        if (i > 0) await fresh()
        await request(`/schedules/${old.id}?expected_revision=${rev}`, 'DELETE')
      }
      for (const [i, next] of changed.entries()) {
        if (i > 0 || removed.length) await fresh()
        const existing = rules.some(old => old.id === next.id)
        await request(existing ? `/schedules/${next.id}` : '/schedules', existing ? 'PUT' : 'POST', encodeRule(next, rev))
      }
    })
  }
  const setLimits = (value: Limits) => {
    if (!storedLimits) return
    void mutateConfig(() => request('/limits', 'PUT', {
      expected_revision: storedLimits.desired_revision, min_target_c: value.minOn ? value.min : LIMIT_OFF_MIN,
      max_continuous_minutes: value.autoOffOn ? Math.round(value.hours * 60) : LIMIT_OFF_MINUTES,
    }))
  }
  const savePreferences = (patch: Partial<Settings>, fallback: Settings) => {
    if (patch.room === undefined && patch.price === undefined) return
    const next = { ...prefsRef.current, ...patch }
    prefsRef.current = next
    setPrefs(next)
    window.clearTimeout(prefsTimer.current)
    prefsTimer.current = window.setTimeout(() => void request('/settings', 'PUT', {
      room_name: next.room?.trim() || fallback.room, electricity_rate_usd_per_kwh: next.price ?? fallback.price,
    }).catch(warn), 450)
  }
  const setSleepAnswer = (answer: Sleep) => {
    if (!answer) return
    void request(`/sleep-feedback/${day}`, 'PUT', { rating: answer === 'good' ? 'comfortable' : answer })
      .then(() => setSleepLocal(answer)).catch(warn)
  }
  const simulateRemote = () => {
    void request<Snapshot>('/simulation/remote', 'POST', encodeTarget({ ...ac, power: true, target: 22, fan: 'high' }, extras))
      .then(accept).catch(warn)
  }
  const testIr = async () => {
    const response = await request<Order>('/commands', 'POST', { command_id: crypto.randomUUID(), target: encodeTarget(sent, extras) })
    for (let attempt = 0; attempt < 11; attempt++) {
      const order = attempt === 0 ? response : await request<Order>(`/commands/${response.command_id}`)
      if (order.delivery === 'sent') return order.command_id
      if (order.delivery !== 'pending') break
      await new Promise(resolve => window.setTimeout(resolve, 1000))
    }
    throw new Error('El dispositivo no notificó la emisión.')
  }

  return {
    snapshot, connection, canCommand, refreshConnection: () => refresh(), hasReading: measured?.room_c != null,
    demo: { offline, unconfirmed: order?.effect === 'inconclusive', netError: connection === 'offline', emptyHistory: !measured },
    ac, desired: draft?.value ?? desired, update, transmit: () => update({}, { now: true }),
    send: { sent, at: report ? Date.parse(report.occurred_at) : null, via: remoteIsNewer && OTHER_SOURCES.includes(report.source) ? report.source as SendState['via'] : 'app',
      status: delivery ?? orderStatus(order ?? null, report ?? null) } as SendState,
    remote: remoteIsNewer && report.source === 'remote' && report.event_id !== dismissedRemote
      ? { at: Date.parse(report.occurred_at), summary: `${report.target.target_c} °C` } : null,
    setRemote: (_: null) => {
      if (!report) return
      setDismissedRemote(report.event_id)
      saveDismissedRemote(report.event_id)
    },
    simulateRemote, rules, setRules, limits, setLimits, prefs, savePreferences, sleepAnswer, setSleepAnswer,
    live: { room: measured?.room_c ?? NaN, hum: measured?.room_rh_pct ?? NaN,
      outlet: measured?.supply_c ?? NaN, outdoor: measured?.outdoor_c ?? NaN,
      compOn: measured?.estimated_compressor === 'active', compMin: 0,
      fresh: !measured && lastSeen ? Math.max(0, (clock - Date.parse(lastSeen)) / 1000) : fresh,
      stale: offline || !measured || measured.stale || fresh > 90 },
    eta: estimate ? { p50: estimate.value, lo: estimate.low, hi: estimate.high, reached: estimate.value === 0 } : null,
    testIr, saveIrFeedback: (id: string, heard: boolean) => request(`/device/ir-tests/${id}/feedback`, 'PUT', { heard_beep: heard }),
  }
}
