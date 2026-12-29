import { useEffect, useRef, useState } from 'react'
import { AlertHost, AlertInvite } from './components/Alerts'
import Icon from './components/Icon'
import Logo from './components/Logo'
import { Glass, LiquidIndicator, Segmented, SheetHost, Toggle } from './components/ui'
import { useAlerts } from './lib/alerts'
import { cloud } from './lib/cloud'
import { hm } from './lib/format'
import Control from './screens/Control'
import ConnectionSetup from './screens/ConnectionSetup'
import Device from './screens/Device'
import History from './screens/History'
import Onboarding from './screens/Onboarding'
import Schedules from './screens/Schedules'
import Settings from './screens/Settings'
import Status from './screens/Status'
import StyleGuide from './screens/StyleGuide'
import { AppProvider, useApp, type Settings as S, type Tab } from './store'

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'control', label: 'Control', icon: 'dial' },
  { id: 'status', label: 'Estado', icon: 'pulse' },
  { id: 'history', label: 'Historial', icon: 'chart' },
  { id: 'schedules', label: 'Horarios', icon: 'calendar' },
  { id: 'device', label: 'Equipo', icon: 'puck' },
]
const SETUP_KEY = 'brisa-connection-intro'

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  )
}

function Shell() {
  const s = useApp()
  if (s.view === 'style') return <StyleGuide />
  const preview = new URLSearchParams(window.location.search).get('preview') === '1'
  if (!preview) return <AppViewport />

  return (
    <div className="relative min-h-dvh lg:flex lg:items-center lg:justify-center lg:gap-12 lg:p-8">
      <div aria-hidden className="pointer-events-none fixed inset-0 hidden lg:block">
        <div className="anim-drift absolute -right-60 -top-60 h-[700px] w-[700px] rounded-full opacity-20 blur-[140px]" style={{ background: 'var(--atmo-warm)' }} />
        <div className="anim-drift2 absolute -bottom-60 -left-40 h-[640px] w-[640px] rounded-full opacity-20 blur-[140px]" style={{ background: 'var(--atmo-cool)' }} />
      </div>
      <Presenter />
      <AppViewport preview />
      <Notes />
    </div>
  )
}

function AppViewport({ preview = false }: { preview?: boolean }) {
  const s = useApp()
  const [sheetHost, setSheetHost] = useState<HTMLDivElement | null>(null)
  const [setupComplete, setSetupComplete] = useState(() => {
    try { return localStorage.getItem(SETUP_KEY) === 'done' }
    catch { return false }
  })
  const showSetup = !preview && (!setupComplete || s.view === 'onboarding' || (!s.snapshot && s.connection === 'offline'))
  function finishSetup() {
    try { localStorage.setItem(SETUP_KEY, 'done') }
    catch { /* La conexión sigue disponible durante esta sesión. */ }
    setSetupComplete(true)
    s.setView('app')
    s.setTab('control')
  }
  return (
    <main className={preview
      ? 'relative h-dvh w-full lg:h-[874px] lg:w-[402px] lg:shrink-0 lg:rounded-[62px] lg:bg-[#0b0d12] lg:p-[10px] lg:[--screen-top:54px] lg:[--toast-top:58px] lg:[--onboarding-top:64px] lg:[--nav-bottom:20px]'
      : 'relative h-dvh overflow-hidden bg-bg'}>
      <div className={preview ? 'relative h-full overflow-hidden bg-bg lg:rounded-[52px]' : 'absolute inset-0'}>
        <Atmosphere />
      </div>
      <div className={preview ? 'absolute inset-0 overflow-hidden lg:inset-[10px] lg:rounded-[52px]' : 'relative mx-auto h-full max-w-xl overflow-hidden'}>
        <SheetHost.Provider value={sheetHost}>
          {preview && <StatusBar />}
          {showSetup ? <ConnectionSetup onContinue={finishSetup}
            onBack={setupComplete && s.view === 'onboarding' ? () => s.setView('app') : undefined} />
            : preview && s.view === 'onboarding' ? <Onboarding /> : <Screens />}
          {cloud && !preview && !showSetup && <><AlertHost /><AlertInvite /></>}
          <Toasts />
        </SheetHost.Provider>
        <div ref={setSheetHost} className="pointer-events-none absolute inset-0 z-[80]" />
      </div>
    </main>
  )
}

function Atmosphere() {
  const { ac, live, demo, view } = useApp()
  const warmth = view === 'onboarding' ? 0.35 : ac.power && ac.mode !== 'fan' && Number.isFinite(live.room)
    ? Math.max(0, Math.min(1, (live.room - ac.target) / 4)) : 0.12
  const cool = view === 'onboarding' ? 0.6 : ac.power ? 0.35 + (1 - warmth) * 0.4 : 0.12
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden transition-[filter] duration-700 ${demo.offline ? 'grayscale' : ''}`}>
      <div className="absolute inset-0" style={{ background: 'var(--atmo-base)' }} />
      <div className="anim-drift absolute -right-[40%] -top-[18%] h-[62%] w-[120%] rounded-full blur-[70px] transition-opacity duration-1000" style={{ background: 'radial-gradient(closest-side, var(--atmo-warm), transparent)', opacity: 0.12 + warmth * 0.5 }} />
      <div className="anim-drift2 absolute -left-[45%] top-[30%] h-[55%] w-[110%] rounded-full blur-[80px] transition-opacity duration-1000" style={{ background: 'radial-gradient(closest-side, var(--atmo-cool), transparent)', opacity: cool * 0.55 }} />
      <div className="absolute -bottom-[20%] left-[-10%] h-[50%] w-[120%] rounded-full opacity-50 blur-[90px]" style={{ background: 'radial-gradient(closest-side, var(--atmo-deep), transparent)' }} />
    </div>
  )
}

function StatusBar() {
  const { clock } = useApp()
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-[60] hidden h-[54px] items-center justify-between px-8 pt-1 lg:flex">
      <span className="tnum text-[16px] font-semibold">{hm(clock)}</span>
      <span className="absolute left-1/2 top-[11px] h-[35px] w-[122px] -translate-x-1/2 rounded-full bg-black" />
      <span className="flex items-center gap-1.5">
        <span className="flex items-end gap-[2px]">
          {[5, 7, 9, 11].map((h) => (
            <span key={h} className="w-[3px] rounded-sm bg-fg" style={{ height: h }} />
          ))}
        </span>
        <Icon name="wifi" size={16} stroke={2.2} />
        <span className="ml-0.5 flex h-[12px] w-[25px] items-center rounded-[4px] border border-fg/40 p-[1.5px]">
          <span className="h-full w-[70%] rounded-[2px] bg-fg" />
        </span>
      </span>
    </div>
  )
}

function Screens() {
  const s = useApp()
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 })
  }, [s.tab])
  const Screen = { control: Control, status: Status, history: History, schedules: Schedules, device: Device, settings: Settings }[s.tab]
  return (
    <>
      <div ref={scroller} className="no-scrollbar absolute inset-0 overflow-y-auto overscroll-contain pb-[calc(10rem+env(safe-area-inset-bottom))] pt-[var(--screen-top,max(env(safe-area-inset-top),12px))]">
        <div key={s.tab} className="anim-settle">
          <Screen />
        </div>
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-36 bg-gradient-to-t from-bg via-bg/70 to-transparent" />
      <TabBar />
    </>
  )
}

function TabBar() {
  const s = useApp()
  const idx = TABS.findIndex((t) => t.id === s.tab)
  const [animate, setAnimate] = useState(false)
  const unread = useAlerts().items.some(alert => !alert.read_at)
  return (
    <nav aria-label="Navegación principal" className="glass absolute inset-x-4 bottom-[var(--nav-bottom,max(env(safe-area-inset-bottom),14px))] z-40 flex h-[68px] rounded-[34px] p-1.5">
      {idx >= 0 && <LiquidIndicator index={idx} count={TABS.length} animate={animate} navigation />}
      {TABS.map((t) => {
        const active = s.tab === t.id
        const badge = t.id === 'status' && (s.preview ? !s.dismissed.includes('slow') && !s.demo.emptyHistory : unread)
        const offBadge = t.id === 'device' && s.demo.offline
        return (
          <button
            key={t.id}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => {
              if (!active) setAnimate(true)
              s.setTab(t.id)
            }}
            className={`relative z-10 flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[28px] transition-colors ${active ? 'text-fg' : 'text-fg3'}`}
          >
            <span className="relative">
              <Icon name={t.icon} size={23} stroke={active ? 2 : 1.7} />
              {(badge || offBadge) && <span className={`absolute -right-1 -top-0.5 h-2 w-2 rounded-full ring-2 ring-[var(--bg)] ${offBadge ? 'bg-bad' : 'bg-warn'}`} />}
            </span>
            <span className="relative text-[10.5px] font-medium">{t.label}</span>
          </button>
        )
      })}
    </nav>
  )
}

function Toasts() {
  const { toasts, dismissToast } = useApp()
  const tone = { ok: 'text-ok bg-ok/14', warn: 'text-warn bg-warn/14', bad: 'text-bad bg-bad/14', info: 'text-ice bg-ice/14' }
  const icon = { ok: 'check', warn: 'alert', bad: 'cloudOff', info: 'ir' }
  return (
    <div className="pointer-events-none absolute inset-x-3 top-[var(--toast-top,max(env(safe-area-inset-top),10px))] z-[70] space-y-2" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="glass glass-strong anim-rise pointer-events-auto flex items-center gap-3 rounded-[24px] p-3 pr-2">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${tone[t.tone]}`}>
            <Icon name={icon[t.tone]} size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold leading-snug">{t.title}</div>
            {t.body && <div className="text-[12.5px] leading-snug text-fg2">{t.body}</div>}
          </div>
          {t.action ? (
            <button
              type="button"
              onClick={() => {
                dismissToast(t.id)
                t.action!.fn()
              }}
              className="h-11 shrink-0 rounded-full bg-fg px-4 text-[13.5px] font-semibold text-onfg"
            >
              {t.action.label}
            </button>
          ) : (
            <button type="button" aria-label="Cerrar aviso" onClick={() => dismissToast(t.id)} className="flex h-11 w-11 shrink-0 items-center justify-center text-fg3">
              <Icon name="x" size={16} />
            </button>
          )}
        </div>
      ))}
    </div>
  )
}

/* Panel de presentación para recorrer pantallas y simular estados. */
function Presenter() {
  const s = useApp()
  const screens: { id: Tab; label: string }[] = [...TABS.map((t) => ({ id: t.id, label: t.label })), { id: 'settings', label: 'Ajustes' }]
  const go = (t: Tab) => {
    s.setView('app')
    s.setTab(t)
  }
  return (
    <aside className="relative hidden w-[300px] shrink-0 space-y-4 lg:block">
      <div className="flex items-center gap-3">
        <Logo size={46} />
        <div>
          <div className="text-[20px] font-semibold tracking-tight">Brisa</div>
          <div className="text-[13px] text-fg3">Control de aire acondicionado · PWA</div>
        </div>
      </div>

      <div className="glass rounded-[24px] p-2">
        <div className="label px-3 pb-1 pt-2">Pantallas</div>
        {screens.map((t) => {
          const active = s.view === 'app' && s.tab === t.id
          return (
            <button key={t.id} type="button" onClick={() => go(t.id)} className={`flex h-11 w-full items-center justify-between rounded-[14px] px-3 text-[14.5px] transition ${active ? 'bg-fg/10 text-fg' : 'text-fg2 hover:bg-fg/5'}`}>
              {t.label}
              {active && <span className="h-1.5 w-1.5 rounded-full bg-ice" />}
            </button>
          )
        })}
        <button type="button" onClick={() => s.setView('onboarding')} className={`flex h-11 w-full items-center justify-between rounded-[14px] px-3 text-[14.5px] transition ${s.view === 'onboarding' ? 'bg-fg/10 text-fg' : 'text-fg2 hover:bg-fg/5'}`}>
          Primer uso
          {s.view === 'onboarding' && <span className="h-1.5 w-1.5 rounded-full bg-ice" />}
        </button>
        <button type="button" onClick={() => s.setView('style')} className="flex h-11 w-full items-center justify-between rounded-[14px] px-3 text-[14.5px] text-fg2 hover:bg-fg/5">
          Guía de estilo <Icon name="chevR" size={16} />
        </button>
      </div>

      <div className="glass rounded-[24px] p-2">
        <div className="label px-3 pb-1 pt-2">Estados</div>
        {(
          [
            ['offline', 'Dispositivo sin conexión'],
            ['unconfirmed', 'Comando no confirmado'],
            ['emptyHistory', 'Historial vacío'],
            ['netError', 'Errores de red'],
          ] as const
        ).map(([k, l]) => (
          <div key={k} className="flex h-11 items-center justify-between pl-3 pr-1 text-[14.5px] text-fg2">
            {l}
            <Toggle label={l} checked={s.demo[k]} onChange={(v) => s.setDemo({ [k]: v })} />
          </div>
        ))}
        <button type="button" onClick={s.simulateRemote} className="mt-1 flex h-11 w-full items-center gap-2 rounded-[14px] px-3 text-[14.5px] text-ice hover:bg-fg/5">
          <Icon name="remote" size={17} /> Simular control remoto
        </button>
      </div>

      <Segmented<S['theme']>
        label="Tema"
        size="sm"
        value={s.settings.theme}
        onChange={(v) => s.setSettings({ theme: v })}
        options={[
          { value: 'dark', label: 'Noche' },
          { value: 'light', label: 'Día' },
          { value: 'system', label: 'Sistema' },
        ]}
      />
    </aside>
  )
}

const NOTES: Record<string, { t: string; d: string[] }> = {
  control: {
    t: 'Control',
    d: [
      'El dial muestra a la vez el objetivo (manija blanca) y la habitación medida (punto ámbar). El arco entre ambos es «lo que falta enfriar».',
      'La franja Pedido · Enviado · Medido separa la intención, lo emitido por IR y lo que dicen los sensores. La confirmación es una inferencia por la salida de aire.',
      'Los botones ± viven en el hueco inferior del dial, al alcance del pulgar.',
      'Prueba: activa «Comando no confirmado» o «Errores de red» y cambia la temperatura.',
    ],
  },
  status: {
    t: 'Estado',
    d: [
      'Todo lo estimado usa lavanda, «≈» y un rango p10–p90. El tiempo para llegar muestra la distribución completa, no solo un número.',
      'El compresor se infiere: lo decimos explícitamente y mostramos la confianza del clasificador.',
      'Las sugerencias explican su evidencia (noches comparadas y respuestas de sueño).',
    ],
  },
  history: {
    t: 'Historial',
    d: [
      'Trama diagonal lavanda = compresor encendido (estimado). En semana y mes, la intensidad codifica el ciclo de trabajo.',
      'Energía por día con bigotes de incertidumbre. Exportar CSV descarga 30 días reales de la simulación.',
      'Activa «Historial vacío» para ver qué hay disponible los primeros días.',
    ],
  },
  schedules: {
    t: 'Horarios',
    d: ['La próxima ejecución domina la pantalla.', 'Se recalca que corren en el dispositivo: sin teléfono ni servidor.', 'Límites de seguridad editables, con la honestidad de que el control físico no se puede bloquear.'],
  },
  device: { t: 'Equipo', d: ['Salud del nodo de un vistazo.', 'La prueba de IR es un diálogo: enviamos, tú confirmas el pitido.', 'Modelo y protocolo detectados, y procedencia de cada sensor.'] },
  settings: { t: 'Ajustes', d: ['Sin cuentas: solo preferencias locales.', 'Incluye un panel de estados de demostración para revisar la app en el teléfono.'] },
  onboarding: { t: 'Primer uso', d: ['Descubrimiento por mDNS en la red de casa.', 'Emparejamiento físico con el botón del dispositivo: prueba de presencia sin contraseña.', 'Cierra con la prueba de IR y la instalación como PWA.'] },
}

function Notes() {
  const s = useApp()
  const n = NOTES[s.view === 'onboarding' ? 'onboarding' : s.tab]
  return (
    <aside className="relative hidden w-[280px] shrink-0 xl:block">
      <div className="label">Notas de diseño</div>
      <div className="mt-2 text-[22px] font-semibold tracking-tight">{n.t}</div>
      <ul className="mt-4 space-y-3">
        {n.d.map((d, i) => (
          <li key={i} className="flex gap-3 text-[14px] leading-relaxed text-fg2">
            <span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-fg3" />
            {d}
          </li>
        ))}
      </ul>
    </aside>
  )
}
