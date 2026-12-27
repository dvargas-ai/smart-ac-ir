import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import Icon from './Icon'
import { toU, num, type Unit } from '../lib/format'

const MIN = 16
const MAX = 31
const C = 160
const R = 138
const SPAN = 270

const ang = (v: number) => -135 + ((v - MIN) / (MAX - MIN)) * SPAN
const pt = (a: number, r = R) => {
  const rad = (a * Math.PI) / 180
  return { x: C + r * Math.sin(rad), y: C - r * Math.cos(rad) }
}
const arc = (a1: number, a2: number, r = R) => {
  const p1 = pt(a1, r)
  const p2 = pt(a2, r)
  return `M ${p1.x} ${p1.y} A ${r} ${r} 0 ${a2 - a1 > 180 ? 1 : 0} 1 ${p2.x} ${p2.y}`
}

export default function Dial({
  target: committed,
  room,
  unit,
  power,
  disabled,
  minLimit,
  onChange,
  onStep,
  modeLabel,
  inactiveReason,
  onLimit,
}: {
  target: number
  room: number
  unit: Unit
  power: boolean
  disabled?: boolean
  minLimit: number
  /** Al soltar el anillo: valor definitivo, se envía una sola vez. */
  onChange: (v: number) => void
  /** Botones + y − o teclado: pueden llegar varios toques seguidos. */
  onStep: (v: number) => void
  modeLabel: string
  inactiveReason?: string
  onLimit?: () => void
}) {
  const svg = useRef<SVGSVGElement>(null)
  // Mientras se arrastra, la temperatura solo cambia en pantalla: cada orden hace pitar al aire.
  // El ref guarda el valor vigente porque soltar puede ocurrir antes del siguiente render.
  const dragging = useRef<number | null>(null)
  const [preview, setPreview] = useState<number | null>(null)
  const live = power && !disabled && !inactiveReason
  const target = live && preview !== null ? preview : committed
  const clamp = (v: number) => {
    if (v < minLimit) {
      onLimit?.()
      return minLimit
    }
    return Math.min(MAX, v)
  }

  const fromPointer = (e: PointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    const s = 320 / r.width
    const dx = (e.clientX - r.left) * s - C
    const dy = (e.clientY - r.top) * s - C
    let a = (Math.atan2(dx, -dy) * 180) / Math.PI
    if (a > 135 || a < -135) a = a > 0 ? (a < 180 ? 135 : -135) : -135
    if (Math.abs(a) > 135) a = Math.sign(a) * 135
    const v = Math.round(MIN + ((a + 135) / SPAN) * (MAX - MIN))
    const c = clamp(v)
    if (c !== dragging.current) {
      navigator.vibrate?.(4)
      dragging.current = c
      setPreview(c)
    }
  }

  const endDrag = (send: boolean) => {
    const value = dragging.current
    dragging.current = null
    setPreview(null)
    if (send && live && value !== null && value !== committed) onChange(value)
  }

  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    if (!live) return
    const r = svg.current!.getBoundingClientRect()
    const s = 320 / r.width
    const d = Math.hypot((e.clientX - r.left) * s - C, (e.clientY - r.top) * s - C)
    if (d < 96) return // only the ring is draggable; center stays free for scrolling
    dragging.current = committed
    ;(e.target as Element).setPointerCapture?.(e.pointerId)
    fromPointer(e)
  }

  const onKey = (e: KeyboardEvent) => {
    if (!live) return
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') onStep(clamp(target + 1))
    if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') onStep(clamp(target - 1))
  }

  const tA = ang(target)
  const hasRoom = Number.isFinite(room)
  const rA = hasRoom ? ang(Math.min(MAX, Math.max(MIN, room))) : 0
  const hp = pt(tA)
  const rp = pt(rA)
  const ticks = []
  for (let i = 0; i <= (MAX - MIN) * 2; i++) {
    const v = MIN + i / 2
    const a = ang(v)
    const major = i % 2 === 0
    const p1 = pt(a, major ? 110 : 114)
    const p2 = pt(a, 122)
    const inBand = live && v >= Math.min(target, room) && v <= Math.max(target, room)
    const locked = v < minLimit
    ticks.push(
      <line
        key={i}
        x1={p1.x}
        y1={p1.y}
        x2={p2.x}
        y2={p2.y}
        stroke={inBand ? 'url(#dialBand)' : 'currentColor'}
        strokeOpacity={inBand ? 1 : locked ? 0.12 : major ? 0.38 : 0.2}
        strokeWidth={major ? 2 : 1.4}
        strokeLinecap="round"
      />,
    )
  }
  const fanMode = !!inactiveReason
  const big = Math.round(toU(target, unit))

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[330px] select-none">
      <svg
        ref={svg}
        viewBox="0 0 320 320"
        className={`h-full w-full touch-none overflow-visible text-fg outline-none ${live ? 'cursor-grab active:cursor-grabbing' : ''}`}
        role="slider"
        tabIndex={live ? 0 : -1}
        aria-label="Temperatura objetivo"
        aria-valuemin={MIN}
        aria-valuemax={MAX}
        aria-valuenow={target}
        aria-valuetext={`${big} grados`}
        aria-disabled={!live}
        onPointerDown={onDown}
        onPointerMove={(e) => dragging.current !== null && fromPointer(e)}
        onPointerUp={() => endDrag(true)}
        onPointerCancel={() => endDrag(false)}
        onKeyDown={onKey}
      >
        <defs>
          <linearGradient id="dialBand" gradientUnits="userSpaceOnUse" x1={hp.x} y1={hp.y} x2={rp.x} y2={rp.y}>
            <stop offset="0" stopColor="var(--accent)" />
            <stop offset="1" stopColor="var(--warm)" />
          </linearGradient>
          <radialGradient id="dialCore" cx="50%" cy="42%" r="60%">
            <stop offset="0" stopColor="var(--fg)" stopOpacity="0.07" />
            <stop offset="1" stopColor="var(--fg)" stopOpacity="0" />
          </radialGradient>
          {/* El halo necesita margen incluso cuando la manija roza el borde del dial. */}
          <filter id="glow" filterUnits="userSpaceOnUse" x="-32" y="-32" width="384" height="384">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>
        <circle cx={C} cy={C} r={100} fill="url(#dialCore)" />
        {ticks}
        {/* Track */}
        <path d={arc(-135, 135)} stroke="currentColor" strokeOpacity={0.1} strokeWidth={6} fill="none" strokeLinecap="round" />
        {/* Safety-locked range */}
        {minLimit > MIN && (
          <path d={arc(-135, ang(minLimit) - 3)} stroke="currentColor" strokeOpacity={0.28} strokeWidth={2} strokeDasharray="2 5" fill="none" strokeLinecap="round" />
        )}
        {live && Math.abs(room - target) > 0.15 && (
          <>
            <path d={arc(Math.min(tA, rA), Math.max(tA, rA))} stroke="url(#dialBand)" strokeWidth={10} fill="none" strokeLinecap="round" opacity={0.35} filter="url(#glow)" />
            <path d={arc(Math.min(tA, rA), Math.max(tA, rA))} stroke="url(#dialBand)" strokeWidth={6} fill="none" strokeLinecap="round" />
          </>
        )}
        {/* Measured room temperature */}
        {hasRoom && <g opacity={power ? 1 : 0.5}>
          <circle cx={rp.x} cy={rp.y} r={9} fill="var(--warm)" opacity={0.25} />
          <circle cx={rp.x} cy={rp.y} r={5} fill="var(--warm)" stroke="var(--bg)" strokeWidth={2} />
        </g>}
        {/* Target handle */}
        {!fanMode && (
          <g style={{ transition: 'transform .25s' }}>
            {live && <circle cx={hp.x} cy={hp.y} r={22} fill="var(--accent)" opacity={0.25} filter="url(#glow)" />}
            <circle cx={hp.x} cy={hp.y} r={16} fill={live ? '#fff' : 'var(--bg)'} stroke={live ? 'none' : 'currentColor'} strokeOpacity={0.4} strokeWidth={2} />
            <circle cx={hp.x} cy={hp.y} r={4.5} fill={live ? 'var(--accent)' : 'currentColor'} fillOpacity={live ? 1 : 0.4} />
          </g>
        )}
      </svg>

      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-4">
        {fanMode ? (
          <>
            <Icon name="fan" size={56} stroke={1.2} className="text-fg2" />
            <div className="mt-3 text-[20px] font-medium">Ventilador</div>
            <div className="mt-1 max-w-[150px] text-center text-[13px] leading-snug text-fg3">{inactiveReason}</div>
          </>
        ) : (
          <>
            <span className="label">{power ? 'Objetivo' : 'Apagado'}</span>
            <div
              className={`tnum mt-1 flex items-start font-[200] leading-[0.9] tracking-[-0.06em] transition-colors ${power ? 'text-fg' : 'text-fg3'}`}
              style={{ fontSize: 108 }}
              aria-live="polite"
            >
              {big}
              <span className="ml-0.5 mt-2 text-[44px] font-[200] tracking-normal">°</span>
            </div>
            <div className="mt-2 text-[14px] text-fg2">{power ? modeLabel : 'Toca encender para enviar'}</div>
          </>
        )}
      </div>

      <div className="pointer-events-none absolute left-1/2 top-[89%] grid w-[65%] min-w-[12rem] max-w-full -translate-x-1/2 -translate-y-1/2 grid-cols-[3.5rem_minmax(0,1fr)_3.5rem] items-center gap-x-2">
        <div className="col-start-2 row-start-1 text-center">
          {hasRoom && <div className="tnum text-[17px] font-medium leading-none text-warm">{num(toU(room, unit), 1)}°</div>}
          <div className="mt-1 text-balance text-xs leading-tight text-fg2">{hasRoom ? 'Ahora' : 'Sin lectura ambiente'}</div>
        </div>
        {!fanMode && (
          <>
            <button
              type="button"
              aria-label="Bajar un grado"
              disabled={!live}
              onClick={() => onStep(clamp(target - 1))}
              className="glass pointer-events-auto col-start-1 row-start-1 flex h-14 w-14 items-center justify-center rounded-full text-fg transition active:scale-90 disabled:opacity-35"
            >
              <Icon name="minus" size={24} stroke={2} />
            </button>
            <button
              type="button"
              aria-label="Subir un grado"
              disabled={!live || target >= MAX}
              onClick={() => onStep(clamp(target + 1))}
              className="glass pointer-events-auto col-start-3 row-start-1 flex h-14 w-14 items-center justify-center rounded-full text-fg transition active:scale-90 disabled:opacity-35"
            >
              <Icon name="plus" size={24} stroke={2} />
            </button>
          </>
        )}
      </div>
    </div>
  )
}
