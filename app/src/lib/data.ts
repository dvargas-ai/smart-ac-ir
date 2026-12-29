/**
 * Deterministic 30-day simulation of the bedroom: a hot Guayaquil room, a
 * non-inverter cooling-only split, and nightly usage with a sleep-mode bump.
 * Feeds charts, aggregates and the CSV export so every number is coherent.
 */
export const STEP = 5 * 60 * 1000
export const NOW = new Date(2026, 2, 11, 23, 12).getTime() // miércoles 11 mar 2026, 23:12
const DAYS = 30
const N = DAYS * 288

export const COMP_KW = 1.15 // nominal compressor draw (12 000 BTU, non-inverter)
export const FAN_KW = 0.06
export const ENERGY_UNC = { lo: 0.86, hi: 1.15 } // p10 / p90 multipliers

export interface Sample {
  t: number
  room: number
  hum: number
  outlet: number
  outdoor: number
  target: number | null
  power: boolean
  on: boolean
}

function mulberry32(a: number) {
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function simulate(): Sample[] {
  const r = mulberry32(11)
  const start = NOW - (N - 1) * STEP
  const days: Record<string, { start: number; tgt: number; hot: number }> = {}
  days[new Date(NOW).toDateString()] = { start: 22 + 40 / 60, tgt: 24, hot: 0.4 }
  const dayOf = (t: number) => {
    const k = new Date(t).toDateString()
    if (!days[k]) days[k] = { start: 22.2 + r() * 0.9, tgt: r() < 0.28 ? 23 : 24, hot: (r() - 0.5) * 2.2 }
    return days[k]
  }
  let room = 28.4
  let outlet = 28.6
  let hum = 66
  let on = false
  const out: Sample[] = []
  for (let i = 0; i < N; i++) {
    const t = start + i * STEP
    const d = new Date(t)
    const h = d.getHours() + d.getMinutes() / 60
    const dj = dayOf(t)
    const prev = dayOf(t - 86400000)
    const outdoor = 27.4 + dj.hot * 0.7 + 3.7 * Math.sin(((h - 9) / 24) * 2 * Math.PI) + (r() - 0.5) * 0.3
    const wd = d.getDay()
    let power = false
    let target: number | null = null
    if (h >= dj.start) {
      power = true
      target = dj.tgt + (h - dj.start > 2 ? 1 : 0)
    } else if (h < 6.5) {
      power = true
      target = prev.tgt + (h + 24 - prev.start > 2 ? 1 : 0)
    } else if ((wd === 0 || wd === 6) && h >= 13.5 && h < 16.5) {
      power = true
      target = 23
    }
    const eq = 0.6 * outdoor + 0.4 * 29.5 + 0.8
    room += (eq - room) * 0.03
    if (power && target !== null) {
      if (room > target + 0.4) on = true
      else if (room < target - 0.6) on = false
    } else on = false
    if (on) room -= 0.2
    room += (r() - 0.5) * 0.04
    const oT = on ? 12.6 + (room - 24) * 0.35 : power ? room - 0.8 : room + 0.4
    outlet += (oT - outlet) * (on ? 0.55 : 0.3)
    const hT = on ? 54 : power ? 60 : 67 + (outdoor < 26 ? 4 : 0)
    hum += (hT - hum) * 0.12 + (r() - 0.5) * 0.6
    out.push({ t, room, hum, outlet, outdoor, target, power, on })
  }
  // Align the tail with the live reading shown in the app (27,1 °C / 13,8 °C / 62 %).
  const K = 40
  const last = out[out.length - 1]
  const dR = 27.1 - last.room
  const dO = 13.8 - last.outlet
  const dH = 62 - last.hum
  for (let j = 0; j < K; j++) {
    const s = out[out.length - K + j]
    const w = j / (K - 1)
    s.room += dR * w
    s.outlet += dO * w
    s.hum += dH * w
  }
  return out
}

export const SAMPLES = simulate()

export interface Pt {
  t: number
  room: number
  outlet: number
  target: number | null
  powerUnknown?: boolean
  on: number
}

function agg(s: Sample[], size: number): Pt[] {
  const res: Pt[] = []
  for (let i = 0; i < s.length; i += size) {
    const c = s.slice(i, i + size)
    const tg = c.filter((x) => x.target !== null)
    res.push({
      t: c[0].t,
      room: c.reduce((a, x) => a + x.room, 0) / c.length,
      outlet: c.reduce((a, x) => a + x.outlet, 0) / c.length,
      target: tg.length >= c.length / 2 ? tg.reduce((a, x) => a + (x.target as number), 0) / tg.length : null,
      on: c.filter((x) => x.on).length / c.length,
    })
  }
  return res
}

export type Range = 'day' | 'week' | 'month'
export const SERIES: Record<Range, Pt[]> = {
  day: agg(SAMPLES.slice(-288), 1),
  week: agg(SAMPLES.slice(-7 * 288), 12),
  month: agg(SAMPLES, 48),
}

export interface Summary {
  onH: number
  powerH: number
  kwh: number
  duty: number
}
const summarize = (s: Sample[]): Summary => {
  const on = s.filter((x) => x.on).length
  const pw = s.filter((x) => x.power).length
  return {
    onH: (on * 5) / 60,
    powerH: (pw * 5) / 60,
    kwh: (on * 5 * COMP_KW) / 60 + (pw * 5 * FAN_KW) / 60,
    duty: pw ? on / pw : 0,
  }
}

export const RANGE_SUMMARY: Record<Range, Summary> = {
  day: summarize(SAMPLES.slice(-288)),
  week: summarize(SAMPLES.slice(-7 * 288)),
  month: summarize(SAMPLES),
}

export interface DayStat extends Summary {
  date: number
}
export const DAILY: DayStat[] = (() => {
  const groups = new Map<string, Sample[]>()
  for (const s of SAMPLES) {
    const k = new Date(s.t).toDateString()
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k)!.push(s)
  }
  return [...groups.values()].slice(1).map((g) => ({ date: g[0].t, ...summarize(g) }))
})()

const sumK = (a: DayStat[]) => a.reduce((x, d) => x + d.kwh, 0)
const sumH = (a: DayStat[]) => a.reduce((x, d) => x + d.powerH, 0)
export const WEEK_CMP = (() => {
  const cur = DAILY.slice(-7)
  const prev = DAILY.slice(-14, -7)
  const ck = sumK(cur)
  const pk = sumK(prev)
  return {
    kwh: ck,
    prevKwh: pk,
    pct: (ck - pk) / pk,
    hours: sumH(cur),
    prevHours: sumH(prev),
    duty: cur.reduce((x, d) => x + d.duty, 0) / cur.length,
    prevDuty: prev.reduce((x, d) => x + d.duty, 0) / prev.length,
  }
})()

export const TODAY = DAILY[DAILY.length - 1]

/** Minutes the compressor has been in its current (estimated) state at NOW. */
export const COMP_SINCE_MIN = (() => {
  const last = SAMPLES[SAMPLES.length - 1].on
  let i = SAMPLES.length - 1
  while (i > 0 && SAMPLES[i - 1].on === last) i--
  return Math.round((NOW - SAMPLES[i].t) / 60000)
})()

export function toCSV(price: number) {
  const head = 'timestamp,room_c,humidity_pct,outlet_c,outdoor_c,target_c,ac_power,compressor_on_est,energy_kwh_est,cost_usd_est'
  const rows = SAMPLES.map((s) => {
    const kwh = ((s.on ? COMP_KW : 0) + (s.power ? FAN_KW : 0)) * (5 / 60)
    const d = new Date(s.t)
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:00-05:00`
    return [
      iso,
      s.room.toFixed(2),
      s.hum.toFixed(1),
      s.outlet.toFixed(2),
      s.outdoor.toFixed(2),
      s.target ?? '',
      s.power ? 1 : 0,
      s.on ? 1 : 0,
      kwh.toFixed(4),
      (kwh * price).toFixed(5),
    ].join(',')
  })
  return [head, ...rows].join('\n')
}
