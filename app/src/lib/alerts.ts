import { useEffect, useSyncExternalStore } from 'react'
import type { Target } from './api'
import { cloud } from './cloud'
import { num } from './format'

export type AlertKind = 'remote' | 'running' | 'stopped' | 'probe'
export type AlertRecord = {
  id: string; kind: AlertKind; occurred_at: string; read_at: string | null
  detail: { from?: Target | null; to?: Target; supply_c?: number; room_c?: number; room_drop_c?: number; room_rise_c?: number }
}
export type AlertPreferences = {
  notify_remote: boolean; notify_running: boolean; notify_probe: boolean
  quiet_on: boolean; quiet_from: string; quiet_to: string
}
export const DEFAULT_ALERTS: AlertPreferences = { notify_remote: true, notify_running: true, notify_probe: true,
  quiet_on: false, quiet_from: '22:00', quiet_to: '07:00' }

const MODE: Record<string, string> = { cool: 'Frío', dry: 'Seco', fan: 'Ventilador' }
const FAN: Record<string, string> = { auto: 'Auto', low: 'Baja', medium: 'Media', high: 'Alta' }

export function alertTitle({ kind, detail }: AlertRecord) {
  if (kind === 'running') return 'El aire parece encendido'
  if (kind === 'stopped') return 'El aire parece apagado'
  if (kind === 'probe') return 'Revisa la sonda'
  return detail.to?.power ? 'Cambio con el control remoto' : 'Apagado con el control remoto'
}

/** Antes y después de un cambio con el control; solo las filas que cambiaron. */
export function alertChanges({ detail: { from, to } }: AlertRecord) {
  if (!to) return []
  const rows = (target: Target) => [
    ['Aire', target.power ? 'Encendido' : 'Apagado'],
    ['Modo', MODE[target.mode] ?? target.mode],
    ['Temperatura', target.mode === 'fan' ? '—' : `${target.target_c}°`],
    ['Ventilador', FAN[target.fan] ?? target.fan],
  ]
  const before = from ? rows(from) : null
  return rows(to).map(([label, after], i) => ({ label, before: before?.[i][1] ?? null, after }))
    .filter((row, i) => row.before !== row.after && (to.power || i === 0))
}

export function alertText({ kind, detail }: AlertRecord) {
  if (kind === 'running') return `Brisa lo tenía apagado, pero el aire de salida estaba a ${num(detail.supply_c ?? 0, 1)}°. Alguien lo encendió sin que Brisa lo oyera, o la orden de apagar no llegó. Ya quedó como encendido; la temperatura elegida no se sabe hasta el próximo cambio.`
  if (kind === 'stopped') return `Brisa lo tenía encendido, pero en media hora no salió aire frío y el cuarto subió ${num(detail.room_rise_c ?? 0, 1)}°. Seguramente lo apagaron sin que Brisa lo oyera. Ya quedó como apagado.`
  if (kind === 'probe') return `El cuarto bajó ${num(detail.room_drop_c ?? 0, 1)}° en pocos minutos, pero la sonda seguía a ${num(detail.supply_c ?? 0, 1)}°. Mira si se salió de la rejilla del aire. Mientras tanto, las horas de uso no se cuentan bien.`
  return 'Brisa oyó la señal del control y actualizó el estado.'
}

let state: { items: AlertRecord[]; open: string | null } = { items: [], open: null }
const listeners = new Set<() => void>()
const set = (patch: Partial<typeof state>) => { state = { ...state, ...patch }; listeners.forEach(run => run()) }
const subscribe = (run: () => void) => { listeners.add(run); return () => { listeners.delete(run) } }
export const useAlerts = () => useSyncExternalStore(subscribe, () => state)

async function load() {
  if (!cloud) return
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString()
  const { data } = await cloud.from('alerts').select('id,kind,occurred_at,read_at,detail')
    .gte('occurred_at', since).order('occurred_at', { ascending: false }).limit(20)
  if (data) set({ items: data as AlertRecord[] })
}

export function openAlert(id: string) { set({ open: id }) }
export function closeAlert() {
  const id = state.open
  set({ open: null, items: state.items.map(item => item.id === id ? { ...item, read_at: item.read_at ?? new Date().toISOString() } : item) })
  if (id && cloud) void cloud.from('alerts').update({ read_at: new Date().toISOString() }).eq('id', id).then(() => {})
}

/** Se monta una sola vez: carga los avisos, escucha los nuevos y abre el que se tocó en la notificación. */
export function useAlertFeed(notify: (alert: AlertRecord) => void) {
  useEffect(() => {
    if (!cloud) return
    const client = cloud
    const url = new URL(window.location.href)
    const tapped = url.searchParams.get('aviso')
    if (tapped) {
      openAlert(tapped)
      url.searchParams.delete('aviso')
      window.history.replaceState(null, '', url)
    }
    void load()
    const channel = client.channel('brisa-alerts')
      .on('postgres_changes', { schema: 'public', event: '*', table: 'alerts' }, () => { void load() }).subscribe()
    const onShow = () => { if (document.visibilityState === 'visible') void load() }
    const onMessage = async ({ data }: MessageEvent) => {
      if (data?.type !== 'brisa-open-alert' && data?.type !== 'brisa-alert') return
      await load()
      if (data.type === 'brisa-open-alert') openAlert(data.id)
      else {
        const alert = state.items.find(item => item.id === data.id)
        if (alert && alert.kind !== 'remote') notify(alert) // El del control ya sale en la pantalla Control.
      }
    }
    document.addEventListener('visibilitychange', onShow)
    navigator.serviceWorker?.addEventListener('message', onMessage)
    void renewPush()
    return () => {
      document.removeEventListener('visibilitychange', onShow)
      navigator.serviceWorker?.removeEventListener('message', onMessage)
      void client.removeChannel(channel)
    }
  }, [notify])
}

export const pushSupported = () => !!cloud && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const subscription = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null

async function save(phone: PushSubscription) {
  const { endpoint, keys } = phone.toJSON()
  const { error } = await cloud!.from('push_subscriptions').upsert({ endpoint, p256dh: keys?.p256dh, auth: keys?.auth })
  if (error) throw new Error('No se pudo registrar este teléfono.')
}
/** Si el teléfono ya aceptó avisos, confirma que Brisa conserva su registro. */
async function renewPush() {
  if (!pushSupported() || Notification.permission !== 'granted') return
  try { const phone = await subscription(); if (phone) await save(phone) } catch { /* Se intenta al abrir de nuevo. */ }
}
export async function pushEnabled() {
  return pushSupported() && Notification.permission === 'granted' && !!await subscription()
}
export async function enablePush() {
  if (await Notification.requestPermission() !== 'granted') throw new Error('El teléfono no dio permiso para mostrar avisos.')
  const registration = await navigator.serviceWorker.getRegistration()
  if (!registration) throw new Error('Cierra Brisa, ábrela de nuevo e inténtalo otra vez.')
  const { data, error } = await cloud!.functions.invoke<{ public_key: string }>('brisa-push', { method: 'GET' })
  if (error || !data?.public_key) throw new Error('El servicio de avisos no respondió.')
  await (await registration.pushManager.getSubscription())?.unsubscribe()
  const phone = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: data.public_key })
  try { await save(phone) } catch (reason) { await phone.unsubscribe(); throw reason }
}
export async function disablePush() {
  const phone = pushSupported() ? await subscription() : null
  if (!phone) return
  await cloud!.from('push_subscriptions').delete().eq('endpoint', phone.endpoint)
  await phone.unsubscribe()
}

const FIELDS = 'notify_remote,notify_running,notify_probe,quiet_on,quiet_from,quiet_to'
export async function readAlertPreferences(device: string): Promise<AlertPreferences> {
  const { data, error } = await cloud!.from('preferences').select(FIELDS).eq('device_id', device).maybeSingle()
  if (error) throw new Error('No se pudieron leer los ajustes de avisos.')
  const saved = data as AlertPreferences | null
  return saved ? { ...saved, quiet_from: saved.quiet_from.slice(0, 5), quiet_to: saved.quiet_to.slice(0, 5) } : DEFAULT_ALERTS
}
export async function saveAlertPreferences(device: string, patch: Partial<AlertPreferences>) {
  const { error } = await cloud!.from('preferences').upsert({ device_id: device, ...patch })
  if (error) throw new Error('Inténtalo de nuevo.')
}
