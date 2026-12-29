import { useState, type PointerEvent } from 'react'
import type { Pt, Range } from '../lib/data'
import { dateShort, DAYS_NAME, hm, num, toU, type Unit } from '../lib/format'
import { useWidth } from './ui'

/** La salida baja de 10° cuando enfría: la escala se abre de 5 en 5 para que la línea no se salga. */
export function chartScale(pts: Pt[]) {
  const values = pts.flatMap(p => [p.room, p.outlet]).filter(Number.isFinite)
  const lo = Math.min(10, Math.floor(Math.min(...values) / 5) * 5)
  const hi = Math.max(32, Math.ceil(Math.max(...values)) + 1)
  const grid: number[] = []
  for (let c = lo; c <= hi; c += 5) if (c > lo || lo < 10) grid.push(c)
  return { lo, hi, grid }
}

export default function TempChart({ pts, range, unit, availableFrom = 0 }: { pts: Pt[]; range: Range; unit: Unit; availableFrom?: number }) {
  const [ref, w] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const H = 230
  const padL = 30
  const padR = 6
  const padT = 14
  const padB = 24
  const n = pts.length
  const iw = Math.max(10, w - padL - padR)
  const ih = H - padT - padB
  const { lo: LO, hi: HI, grid: gridC } = chartScale(pts)
  const X = (i: number) => padL + (i / (n - 1)) * iw
  const Y = (c: number) => padT + (1 - (c - LO) / (HI - LO)) * ih
  const step = iw / (n - 1)

  const line = (key: 'room' | 'outlet') =>
    pts
      .map((p, i) => {
        if (i < availableFrom || !Number.isFinite(p[key])) return ''
        const continues = i > availableFrom && Number.isFinite(pts[i - 1][key])
        return `${continues ? 'L' : 'M'} ${X(i).toFixed(1)} ${Y(p[key]).toFixed(1)}`
      })
      .join(' ')
  let target = ''
  pts.forEach((p, i) => {
    if (i < availableFrom || p.target === null) return
    const prev = pts[i - 1]
    const cont = i > availableFrom && prev && prev.target !== null
    target += cont ? ` L ${X(i).toFixed(1)} ${Y(prev.target!).toFixed(1)} L ${X(i).toFixed(1)} ${Y(p.target).toFixed(1)}` : ` M ${X(i).toFixed(1)} ${Y(p.target).toFixed(1)}`
  })

  const xLabels: { i: number; t: string }[] = []
  pts.forEach((p, i) => {
    const d = new Date(p.t)
    if (range === 'day' && d.getMinutes() === 0 && d.getHours() % 6 === 0) xLabels.push({ i, t: `${String(d.getHours()).padStart(2, '0')}:00` })
    if (range === 'week' && d.getHours() === 0) xLabels.push({ i, t: DAYS_NAME[d.getDay()] })
    if (range === 'month' && d.getHours() < 4 && d.getDate() % 7 === 1) xLabels.push({ i, t: dateShort(p.t) })
  })

  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect()
    const i = Math.round(((e.clientX - r.left - padL) / iw) * (n - 1))
    setHover(Math.max(availableFrom, Math.min(n - 1, i)))
  }
  const hp = hover !== null ? pts[hover] : null
  const tLabel = (t: number) => (range === 'day' ? hm(t) : range === 'week' ? `${DAYS_NAME[new Date(t).getDay()]} ${hm(t)}` : `${dateShort(t)} ${hm(t)}`)
  const f = (c: number) => num(toU(c, unit), 1)

  return (
    <div ref={ref} className="relative">
      <svg width={w} height={H} className="block touch-pan-y select-none" role="img" aria-label="Gráfico de temperatura de habitación, objetivo y salida de aire con periodos de compresor encendido">
        <defs>
          <pattern id="onHatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="var(--est)" fillOpacity="0.1" />
            <line x1="0" y1="0" x2="0" y2="6" stroke="var(--est)" strokeOpacity="0.32" strokeWidth="2" />
          </pattern>
          <pattern id="noData" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="7" stroke="var(--fg)" strokeOpacity="0.08" strokeWidth="1" />
          </pattern>
          <linearGradient id="roomFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--warm)" stopOpacity=".18" />
            <stop offset="1" stopColor="var(--warm)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* compressor-on bands (estimated) */}
        {pts.map((p, i) =>
          i >= availableFrom && p.on > 0.02 ? (
            <rect key={i} x={X(i) - step / 2} y={padT} width={step + 0.6} height={ih} fill="url(#onHatch)" opacity={Math.min(1, 0.25 + p.on)} shapeRendering="crispEdges" />
          ) : null,
        )}
        {availableFrom > 0 && (
          <>
            <rect x={padL} y={padT} width={X(availableFrom) - padL} height={ih} fill="url(#noData)" />
            <text x={(padL + X(availableFrom)) / 2} y={padT + ih / 2} textAnchor="middle" fill="var(--fg3)" style={{ font: '500 11px var(--font-mono)' }}>
              SIN DATOS AÚN
            </text>
          </>
        )}
        {gridC.map((c) => (
          <g key={c}>
            <line x1={padL} x2={w - padR} y1={Y(c)} y2={Y(c)} stroke="var(--line)" />
            <text x={padL - 6} y={Y(c) + 3.5} textAnchor="end" fill="var(--fg3)" style={{ font: '500 10px var(--font-mono)' }}>
              {Math.round(toU(c, unit))}°
            </text>
          </g>
        ))}
        {xLabels.map((l) => (
          <text key={l.i} x={X(l.i)} y={H - 6} textAnchor="middle" fill="var(--fg3)" style={{ font: '500 10px var(--font-mono)' }}>
            {l.t}
          </text>
        ))}
        {pts.slice(availableFrom).every(point => Number.isFinite(point.room)) &&
          <path d={`${line('room')} L ${X(n - 1)} ${padT + ih} L ${X(availableFrom)} ${padT + ih} Z`} fill="url(#roomFill)" />}
        <path d={line('outlet')} fill="none" stroke="var(--cold)" strokeWidth={1.4} strokeOpacity={0.85} strokeLinejoin="round" />
        <path d={target} fill="none" stroke="var(--fg)" strokeOpacity={0.7} strokeWidth={1.3} strokeDasharray="4 4" />
        <path d={line('room')} fill="none" stroke="var(--warm)" strokeWidth={2} strokeLinejoin="round" />
        {hp && hover !== null && (
          <g>
            <line x1={X(hover)} x2={X(hover)} y1={padT} y2={padT + ih} stroke="var(--fg)" strokeOpacity={0.4} />
            {Number.isFinite(hp.room) && <circle cx={X(hover)} cy={Y(hp.room)} r={4} fill="var(--warm)" stroke="var(--bg)" strokeWidth={2} />}
            {Number.isFinite(hp.outlet) && <circle cx={X(hover)} cy={Y(hp.outlet)} r={3.5} fill="var(--cold)" stroke="var(--bg)" strokeWidth={2} />}
          </g>
        )}
        <rect
          x={padL}
          y={0}
          width={iw}
          height={H}
          fill="transparent"
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={() => setHover(null)}
        />
      </svg>
      {hp && hover !== null && (
        <div
          className="glass glass-strong pointer-events-none absolute top-0 z-10 w-[172px] rounded-[16px] p-2.5 text-[12px]"
          style={{ left: Math.min(Math.max(X(hover) - 86, 0), w - 172) }}
        >
          <div className="font-mono text-[10.5px] text-fg3">{tLabel(hp.t)}</div>
          <div className="tnum mt-1 flex justify-between">
            <span className="text-fg2">Habitación</span>
            <span className="text-warm">{Number.isFinite(hp.room) ? `${f(hp.room)}°` : '—'}</span>
          </div>
          <div className="tnum flex justify-between">
            <span className="text-fg2">Objetivo</span>
            <span>{hp.target !== null ? `${Math.round(toU(hp.target, unit))}°` : hp.powerUnknown ? '—' : 'apagado'}</span>
          </div>
          <div className="tnum flex justify-between">
            <span className="text-fg2">Salida</span>
            <span className="text-cold">{Number.isFinite(hp.outlet) ? `${f(hp.outlet)}°` : '—'}</span>
          </div>
          <div className="tnum flex justify-between">
            <span className="text-fg2">Compresor</span>
            <span className="text-est">{Number.isFinite(hp.on) ? `≈ ${Math.round(hp.on * 100)} %` : '—'}</span>
          </div>
        </div>
      )}
    </div>
  )
}
