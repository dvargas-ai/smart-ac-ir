import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { accentForTheme, APPEARANCE_KEY, DEFAULT_APPEARANCE, parseAppearance, type Appearance } from './lib/appearance'
import { COMP_SINCE_MIN, NOW } from './lib/data'
import type { Unit } from './lib/format'
import { useLiveStore } from './lib/liveStore'

export type Mode = 'cool' | 'dry' | 'fan'
export type Fan = 'auto' | 'low' | 'med' | 'high'
export type Tab = 'control' | 'status' | 'history' | 'schedules' | 'device' | 'settings'
export type View = 'app' | 'onboarding' | 'style'

export interface Ac {
  power: boolean
  target: number
  mode: Mode
  fan: Fan
  swingV: boolean
  swingH: boolean
  eco: boolean
  turbo: boolean
  sleep: boolean
  ifeel: boolean
  light: boolean
  mute: boolean
  gentle: boolean
  timerEnd: number | null
}

export type SendStatus = 'idle' | 'pending' | 'sending' | 'reported' | 'sent' | 'verified' | 'unconfirmed' | 'error'
export interface SendState {
  status: SendStatus
  at: number | null
  sent: Ac
  via: 'app' | 'remote' | 'scene' | 'schedule' | 'timer' | 'safety' | 'sensor'
}

export interface Demo {
  offline: boolean
  unconfirmed: boolean
  emptyHistory: boolean
  netError: boolean
}

export interface Settings extends Appearance {
  room: string
  unit: Unit
  price: number
  notif: Record<string, boolean>
  quiet: { on: boolean; from: string; to: string }
}

export interface Rule {
  id: string
  name: string
  time: string
  days: number[]
  action: 'on' | 'off'
  target: number
  mode: Mode
  fan: Fan
  sleep: boolean
  eco: boolean
  enabled: boolean
  nextAt?: number | null
}

export interface Limits {
  minOn: boolean
  min: number
  autoOffOn: boolean
  hours: number
}

export interface Toast {
  id: number
  tone: 'ok' | 'warn' | 'bad' | 'info'
  title: string
  body?: string
  action?: { label: string; fn: () => void }
}

export const LABEL_MODE: Record<Mode, string> = { cool: 'Frío', dry: 'Seco', fan: 'Ventilador' }
export const LABEL_FAN: Record<Fan, string> = { auto: 'Auto', low: 'Baja', med: 'Media', high: 'Alta' }

const INITIAL: Ac = {
  power: true,
  target: 24,
  mode: 'cool',
  fan: 'auto',
  swingV: true,
  swingH: false,
  eco: false,
  turbo: false,
  sleep: false,
  ifeel: false,
  light: false,
  mute: false,
  gentle: false,
  timerEnd: null,
}

const RULES: Rule[] = [
  { id: 'r1', name: 'Noches entre semana', time: '22:30', days: [1, 2, 3, 4, 5], action: 'on', target: 24, mode: 'cool', fan: 'auto', sleep: true, eco: false, enabled: true },
  { id: 'r2', name: 'Despertar', time: '06:30', days: [0, 1, 2, 3, 4, 5, 6], action: 'off', target: 24, mode: 'cool', fan: 'auto', sleep: false, eco: false, enabled: true },
  { id: 'r3', name: 'Siesta de fin de semana', time: '14:00', days: [0, 6], action: 'on', target: 25, mode: 'cool', fan: 'low', sleep: false, eco: true, enabled: false },
  { id: 'r4', name: 'Viernes y sábado', time: '23:15', days: [5, 6], action: 'on', target: 24, mode: 'cool', fan: 'auto', sleep: true, eco: false, enabled: true },
]

function describe(a: Ac) {
  const parts = [`${a.target} °C`, LABEL_MODE[a.mode], `ventilador ${LABEL_FAN[a.fan].toLowerCase()}`]
  if (a.turbo) parts.push('Turbo')
  if (a.eco) parts.push('Eco')
  if (a.sleep) parts.push('Sueño')
  return parts.join(' · ')
}

function useAppState() {
  const preview = new URLSearchParams(window.location.search).get('preview') === '1'
  const mounted = useRef(Date.now())
  const [clock, setClock] = useState(() => preview ? NOW : Date.now())
  useEffect(() => {
    const id = setInterval(() => setClock(preview ? NOW + Date.now() - mounted.current : Date.now()), 1000)
    return () => clearInterval(id)
  }, [preview])

  const [view, setView] = useState<View>('app')
  const [tab, setTab] = useState<Tab>('control')
  const [demo, setDemoState] = useState<Demo>({ offline: false, unconfirmed: false, emptyHistory: false, netError: false })
  const [ac, setAc] = useState<Ac>(INITIAL)
  const [send, setSend] = useState<SendState>({ status: 'verified', at: NOW - 32 * 60 * 1000, sent: INITIAL, via: 'schedule' })
  const [remote, setRemote] = useState<{ at: number; summary: string } | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [rules, setRules] = useState<Rule[]>(RULES)
  const [limits, setLimits] = useState<Limits>({ minOn: true, min: 20, autoOffOn: true, hours: 9 })
  const [settings, setSettingsState] = useState<Settings>(() => ({
    room: 'Dormitorio',
    unit: 'C',
    price: 0.1,
    ...readAppearance(),
    notif: { slow: true, filter: true, longOn: true, offline: true, tips: true, morning: true },
    quiet: { on: true, from: '22:30', to: '07:00' },
  }))
  const [sleepAnswer, setSleepAnswer] = useState<null | 'cold' | 'good' | 'hot'>(null)
  const [dismissed, setDismissed] = useState<string[]>([])
  const [timerPick, setTimerPick] = useState<number | null>(null)

  const acRef = useRef(ac)
  acRef.current = ac
  const demoRef = useRef(demo)
  demoRef.current = demo
  const clockRef = useRef(clock)
  clockRef.current = clock
  const timers = useRef<number[]>([])
  const debounce = useRef<number | undefined>(undefined)

  const clearTimers = () => {
    timers.current.forEach((t) => clearTimeout(t))
    timers.current = []
  }

  const toast = useCallback((t: Omit<Toast, 'id'>) => {
    const id = Date.now() + Math.random()
    setToasts((x) => [...x.slice(-1), { ...t, id }])
    setTimeout(() => setToasts((x) => x.filter((y) => y.id !== id)), t.action ? 6500 : 3800)
  }, [])
  const dismissToast = (id: number) => setToasts((x) => x.filter((y) => y.id !== id))
  const connected = useLiveStore(!preview, clock, toast)

  const transmit = useCallback(
    (via: SendState['via'] = 'app') => {
      clearTimers()
      setSend((s) => ({ ...s, status: 'sending', via }))
      timers.current.push(
        window.setTimeout(() => {
          if (demoRef.current.netError) {
            setSend((s) => ({ ...s, status: 'error' }))
            toast({
              tone: 'bad',
              title: 'No se pudo enviar el comando',
              body: 'Sin conexión con el servidor. Tu teléfono parece no tener internet.',
              action: { label: 'Reintentar', fn: () => transmit(via) },
            })
            return
          }
          setSend({ status: 'sent', at: clockRef.current, sent: acRef.current, via })
          navigator.vibrate?.(8)
          timers.current.push(
            window.setTimeout(() => {
              setSend((s) => ({ ...s, status: demoRef.current.unconfirmed ? 'unconfirmed' : 'verified' }))
            }, 4200),
          )
        }, 900),
      )
    },
    [toast],
  )

  /** User changed something: update intent immediately, send after a short pause. */
  const update = useCallback(
    (patch: Partial<Ac>, opts: { now?: boolean; wait?: number; via?: SendState['via'] } = {}) => {
      if (demoRef.current.offline) return
      setAc((a) => {
        const n = { ...a, ...patch }
        acRef.current = n
        return n
      })
      setRemote(null)
      clearTimers()
      clearTimeout(debounce.current)
      if (opts.now) transmit(opts.via)
      else {
        setSend((s) => ({ ...s, status: 'pending' }))
        debounce.current = window.setTimeout(() => transmit(opts.via), opts.wait ?? 850)
      }
    },
    [transmit],
  )

  const simulateRemote = () => {
    clearTimers()
    const n: Ac = { ...acRef.current, power: true, target: 22, fan: 'high', turbo: true, eco: false, sleep: false, mode: 'cool' }
    setAc(n)
    setSend({ status: 'verified', at: clockRef.current, sent: n, via: 'remote' })
    setRemote({ at: clockRef.current, summary: describe(n) })
    setTab('control')
  }

  const setDemo = (p: Partial<Demo>) => setDemoState((d) => ({ ...d, ...p }))
  const setSettings = (p: Partial<Settings>) => setSettingsState((s) => ({ ...s, ...p }))

  // Theme
  const [sysDark, setSysDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true)
  useEffect(() => {
    const m = window.matchMedia('(prefers-color-scheme: dark)')
    const h = (e: MediaQueryListEvent) => setSysDark(e.matches)
    m.addEventListener('change', h)
    return () => m.removeEventListener('change', h)
  }, [])
  const dark = settings.theme === 'system' ? sysDark : settings.theme === 'dark'
  const { theme, accent, customColor, glass } = settings
  useLayoutEffect(() => {
    const root = document.documentElement
    root.classList.toggle('light', !dark)
    root.toggleAttribute('data-custom-accent', accent !== 'brisa')
    root.style.setProperty('--accent-choice', accentForTheme(accent, customColor, dark))
    if (accent === 'custom') root.style.setProperty('--accent-picked', customColor)
    else root.style.removeProperty('--accent-picked')
    root.style.setProperty('--glass-level', String(glass / 100))
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#05080f' : '#e8ecf3')
  }, [dark, accent, customColor, glass])

  useEffect(() => {
    try {
      localStorage.setItem(APPEARANCE_KEY, JSON.stringify({ theme, accent, customColor, glass }))
    } catch {
      // El aspecto se puede cambiar aunque el navegador bloquee el almacenamiento.
    }
  }, [theme, accent, customColor, glass])

  // Live readings (device reports every 10 s)
  const elapsedMin = (clock - NOW) / 60000
  const cooling = send.sent.power && send.sent.mode !== 'fan'
  const live = useMemo(() => {
    if (demo.offline) {
      return { room: 27.4, hum: 63, outlet: 14.6, outdoor: 26.8, compOn: true, compMin: COMP_SINCE_MIN - 47, fresh: 47 * 60, stale: true }
    }
    const room = cooling ? Math.max(send.sent.target - 0.3, 27.1 - elapsedMin * 0.03) : 27.1 + elapsedMin * 0.01
    return {
      room,
      hum: 62 - (cooling ? elapsedMin * 0.05 : 0),
      outlet: cooling ? 13.8 + Math.sin(elapsedMin) * 0.1 : Math.min(room + 0.3, 13.8 + elapsedMin * 2),
      outdoor: 25.8,
      compOn: cooling && room > send.sent.target - 0.6,
      compMin: COMP_SINCE_MIN + elapsedMin,
      fresh: Math.floor(((clock - NOW) / 1000) % 10) + 2,
      stale: false,
    }
  }, [demo.offline, cooling, elapsedMin, send.sent.target, clock])

  /** Time to reach target: cooling-rate model, p50 with p10–p90 interval (minutes). */
  const eta = useMemo(() => {
    const gap = live.room - ac.target
    if (!ac.power || ac.mode === 'fan') return null
    if (gap <= 0.2) return { reached: true as const, p50: 0, lo: 0, hi: 0 }
    const rate = (ac.turbo ? 4.4 : ac.eco ? 3.0 : 3.6) / 60 // °C per minute
    const p50 = gap / rate
    return { reached: false as const, p50, lo: p50 * 0.74, hi: p50 * 1.42 }
  }, [live.room, ac.target, ac.power, ac.mode, ac.turbo, ac.eco])

  const presentation = {
    clock,
    view,
    setView,
    tab,
    setTab,
    demo,
    setDemo,
    ac,
    update,
    send,
    transmit,
    remote,
    setRemote,
    simulateRemote,
    toasts,
    toast,
    dismissToast,
    rules,
    setRules,
    limits,
    setLimits,
    settings,
    setSettings,
    dark,
    live,
    eta,
    sleepAnswer,
    setSleepAnswer,
    dismissed,
    dismiss: (id: string) => setDismissed((d) => [...d, id]),
    describe,
    timerPick,
    setTimerPick,
  }
  return {
    ...presentation, preview,
    snapshot: connected.snapshot, connection: connected.connection, hasReading: preview || connected.hasReading,
    canCommand: preview ? !demo.offline : connected.canCommand, refreshConnection: connected.refreshConnection,
    desired: preview ? ac : connected.desired, testIr: connected.testIr, saveIrFeedback: connected.saveIrFeedback,
    ...(preview ? {} : {
      demo: connected.demo, ac: connected.ac, update: connected.update, send: connected.send, transmit: connected.transmit,
      remote: connected.remote, setRemote: connected.setRemote, simulateRemote: connected.simulateRemote,
      rules: connected.rules, setRules: connected.setRules, limits: connected.limits, setLimits: connected.setLimits,
      settings: { ...settings, ...connected.prefs },
      setSettings: (patch: Partial<Settings>) => {
        setSettings(patch)
        connected.savePreferences(patch, settings)
      },
      live: connected.live, eta: connected.eta, sleepAnswer: connected.sleepAnswer, setSleepAnswer: connected.setSleepAnswer,
    }),
  }
}

export type AppState = ReturnType<typeof useAppState>
const Ctx = createContext<AppState | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const s = useAppState()
  return <Ctx.Provider value={s}>{children}</Ctx.Provider>
}

export function useApp() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useApp outside provider')
  return c
}

function readAppearance(): Appearance {
  try {
    return parseAppearance(localStorage.getItem(APPEARANCE_KEY))
  } catch {
    return DEFAULT_APPEARANCE
  }
}

/** Next execution time (ms) for an enabled rule after `from`. */
export function nextRun(r: Rule, from: number) {
  const [hh, mm] = r.time.split(':').map(Number)
  for (let k = 0; k < 8; k++) {
    const d = new Date(from)
    d.setDate(d.getDate() + k)
    d.setHours(hh, mm, 0, 0)
    if (d.getTime() > from && r.days.includes(d.getDay())) return d.getTime()
  }
  return null
}
