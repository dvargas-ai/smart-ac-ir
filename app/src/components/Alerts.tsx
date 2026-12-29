import { useCallback, useEffect, useState } from 'react'
import { alertChanges, alertText, alertTitle, closeAlert, DEFAULT_ALERTS, disablePush, enablePush, openAlert, pushEnabled,
  pushSupported, readAlertPreferences, saveAlertPreferences, useAlertFeed, useAlerts, type AlertPreferences, type AlertRecord } from '../lib/alerts'
import { DAYS_NAME, hm } from '../lib/format'
import { useApp } from '../store'
import Icon from './Icon'
import { Btn, Glass, Row, SectionLabel, Sheet, Toggle } from './ui'

const INVITE_KEY = 'brisa-push-invite'

const ICON = { remote: 'remote', running: 'snow', stopped: 'power', probe: 'thermo' }
const TONE = { remote: 'text-ice', running: 'text-warn', stopped: 'text-warn', probe: 'text-warn' }

function when(iso: string) {
  const date = new Date(iso)
  const day = (offset: number) => new Date(Date.now() - offset * 86_400_000).toDateString()
  const label = date.toDateString() === day(0) ? 'Hoy' : date.toDateString() === day(1) ? 'Ayer' : DAYS_NAME[date.getDay()]
  return `${label}, ${hm(date.getTime())}`
}

/** Aviso completo. Se abre desde la notificación o desde Estado. */
export function AlertHost() {
  const { toast, ac, send, live, update, setRemote, demo } = useApp()
  const { items, open } = useAlerts()
  const notify = useCallback((alert: AlertRecord) => toast({ tone: 'warn', title: alertTitle(alert),
    action: { label: 'Ver', fn: () => openAlert(alert.id) } }), [toast])
  useAlertFeed(notify)
  const alert = items.find(item => item.id === open)
  if (!alert) return null
  const close = () => {
    if (alert.kind === 'remote') setRemote(null)
    closeAlert()
  }
  const changes = alertChanges(alert)
  const cold = alert.kind === 'running' && ac.power && send.via === 'sensor' && !live.stale && live.outlet < 14
  return (
    <Sheet open onClose={close} title={alertTitle(alert)} footer={
      <div className="flex gap-2">
        {cold && <Btn variant="primary" icon="power" className="flex-1" disabled={demo.offline}
          onClick={() => { update({ power: false }, { now: true }); close() }}>Apagar el aire</Btn>}
        <Btn variant={cold ? 'glass' : 'primary'} className="flex-1" onClick={close}>{cold ? 'Dejarlo así' : 'Entendido'}</Btn>
      </div>
    }>
      <div className={`flex items-center gap-2 text-[13px] ${TONE[alert.kind]}`}>
        <Icon name={ICON[alert.kind]} size={16} /> <span className="tnum">{when(alert.occurred_at)}</span>
      </div>
      <p className="mt-3 text-[15px] leading-relaxed text-fg2">{alertText(alert)}</p>
      {changes.length > 0 && (
        <dl className="mt-4 divide-y divide-line rounded-[20px] bg-fg/[0.05] px-4">
          {changes.map(row => (
            <div key={row.label} className="flex min-h-12 items-center justify-between gap-3 text-[15px]">
              <dt className="text-fg2">{row.label}</dt>
              <dd className="tnum flex items-center gap-2">
                {row.before && <><span className="text-fg3">{row.before}</span><Icon name="chevR" size={14} className="text-fg3" /></>}
                <span className="font-medium">{row.after}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
    </Sheet>
  )
}

/** La primera vez en cada teléfono, y solo si puede recibir avisos y nadie ha decidido todavía. */
export function AlertInvite() {
  const { toast } = useApp()
  const { open: alertOpen } = useAlerts()
  const [show, setShow] = useState(() => {
    try { return pushSupported() && Notification.permission === 'default' && !localStorage.getItem(INVITE_KEY) } catch { return false }
  })
  const [busy, setBusy] = useState(false)
  function done() {
    try { localStorage.setItem(INVITE_KEY, 'done') } catch { /* Se volverá a preguntar. */ }
    setShow(false)
  }
  async function accept() {
    setBusy(true)
    try {
      await enablePush()
      toast({ tone: 'ok', title: 'Avisos activados', body: 'Llegarán aunque Brisa esté cerrada.' })
    } catch (reason) {
      toast({ tone: 'warn', title: 'No se activaron los avisos', body: `${reason instanceof Error ? reason.message : ''} Puedes intentarlo en Ajustes.`.trim() })
    }
    done()
  }
  return (
    <Sheet open={show && !alertOpen} onClose={done} title="¿Quieres recibir avisos?" footer={
      <div className="flex gap-2">
        <Btn variant="primary" icon="bell" className="flex-1" disabled={busy} onClick={() => void accept()}>Activar</Btn>
        <Btn className="flex-1" disabled={busy} onClick={done}>Ahora no</Btn>
      </div>
    }>
      <p className="text-[15px] leading-relaxed text-fg2">Brisa te avisa en este teléfono, aunque esté cerrada, cuando alguien cambia el aire con el control o algo no cuadra.</p>
      <p className="mt-3 text-[14px] text-fg3">Puedes cambiarlo cuando quieras en Ajustes.</p>
    </Sheet>
  )
}

export function AlertList() {
  const { items } = useAlerts()
  if (!items.length) return <Glass className="p-4 text-sm text-fg2">Sin avisos en los últimos 7 días.</Glass>
  return (
    <Glass className="overflow-hidden">
      {items.slice(0, 5).map((alert, i, list) => (
        <Row key={alert.id} icon={ICON[alert.kind]} tone={TONE[alert.kind]} title={alertTitle(alert)} sub={when(alert.occurred_at)}
          last={i === list.length - 1} onClick={() => openAlert(alert.id)}
          right={alert.read_at ? undefined : <span role="img" aria-label="Sin leer" className="h-2 w-2 rounded-full bg-accent" />} />
      ))}
    </Glass>
  )
}

export function AlertSettings() {
  const { snapshot, toast } = useApp()
  const device = snapshot?.device.device_id
  const [on, setOn] = useState(false)
  const [busy, setBusy] = useState(false)
  const [prefs, setPrefs] = useState<AlertPreferences>(DEFAULT_ALERTS)
  const supported = pushSupported()
  const blocked = supported && Notification.permission === 'denied'
  useEffect(() => { void pushEnabled().then(setOn) }, [])
  useEffect(() => { if (device) void readAlertPreferences(device).then(setPrefs).catch(() => {}) }, [device])

  async function toggle(next: boolean) {
    setBusy(true)
    try {
      await (next ? enablePush() : disablePush())
      setOn(next)
      if (next) toast({ tone: 'ok', title: 'Avisos activados', body: 'Llegarán aunque Brisa esté cerrada.' })
    } catch (reason) {
      toast({ tone: 'warn', title: 'No se activaron los avisos', body: reason instanceof Error ? reason.message : undefined })
    } finally { setBusy(false) }
  }
  function change(patch: Partial<AlertPreferences>) {
    if (!device) return
    const before = prefs
    setPrefs({ ...prefs, ...patch })
    void saveAlertPreferences(device, patch).catch((reason: Error) => {
      setPrefs(before)
      toast({ tone: 'warn', title: 'No se guardó el cambio', body: reason.message })
    })
  }
  const kinds = [
    ['notify_remote', 'remote', 'Cambios con el control remoto', 'Qué cambió y a qué hora'],
    ['notify_running', 'snow', 'Cambios que Brisa no oyó', 'Los deduce de la sonda'],
    ['notify_probe', 'thermo', 'Revisa la sonda', 'El cuarto enfría y la sonda no'],
  ] as const
  return (
    <>
      <section>
        <SectionLabel>Notificaciones</SectionLabel>
        <Glass className="overflow-hidden">
          <Row icon="bell" title="Avisos en este teléfono" last={!on}
            sub={!supported ? 'Este navegador no los permite' : blocked ? 'Bloqueados en los ajustes del teléfono' : 'Llegan aunque Brisa esté cerrada'}
            right={<Toggle label="Avisos en este teléfono" checked={on} disabled={busy || !supported || (blocked && !on)} onChange={v => void toggle(v)} />} />
          {on && kinds.map(([key, icon, title, sub], i) => (
            <Row key={key} icon={icon} title={title} sub={sub} last={i === kinds.length - 1}
              right={<Toggle label={title} checked={prefs[key]} onChange={v => change({ [key]: v })} />} />
          ))}
        </Glass>
      </section>
      {on && <section>
        <SectionLabel>Horas de silencio</SectionLabel>
        <Glass className="overflow-hidden">
          <Row icon="moon" title="Silenciar de noche" sub="Los avisos llegan sin sonido" last={!prefs.quiet_on}
            right={<Toggle label="Silenciar de noche" checked={prefs.quiet_on} onChange={v => change({ quiet_on: v })} />} />
          {prefs.quiet_on && <div className="grid grid-cols-2 gap-2 p-3">
            {(['quiet_from', 'quiet_to'] as const).map(key => (
              <label key={key} className="rounded-[16px] bg-fg/[0.05] px-3 py-2">
                <span className="label">{key === 'quiet_from' ? 'Desde' : 'Hasta'}</span>
                <input type="time" value={prefs[key]} onChange={event => { if (event.target.value) change({ [key]: event.target.value }) }}
                  className="tnum mt-0.5 block h-9 w-full bg-transparent text-[20px] font-light outline-none [&::-webkit-calendar-picker-indicator]:opacity-40" />
              </label>
            ))}
          </div>}
        </Glass>
      </section>}
    </>
  )
}
