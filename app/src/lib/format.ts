export type Unit = 'C' | 'F'

export const toU = (c: number, u: Unit) => (u === 'C' ? c : (c * 9) / 5 + 32)
export const dU = (c: number, u: Unit) => (u === 'C' ? c : (c * 9) / 5)

export const num = (n: number, d = 1) =>
  n.toLocaleString('es-EC', { minimumFractionDigits: d, maximumFractionDigits: d })

/** Temperature with unit conversion, e.g. "27,1°" */
export const T = (c: number, u: Unit, d = 1) => Number.isFinite(c) ? `${num(toU(c, u), d)}°` : '—'
/** Target temperature (integer steps) */
export const TT = (c: number, u: Unit) => `${Math.round(toU(c, u))}°`

export const usd = (n: number, d = 2) => `$${num(n, d)}`

export const pad = (n: number) => String(n).padStart(2, '0')
export const hm = (ms: number) => {
  const d = new Date(ms)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export const ago = (sec: number) => {
  const s = Math.max(0, Math.round(sec))
  if (s < 60) return `hace ${s} s`
  if (s < 3600) return `hace ${Math.round(s / 60)} min`
  const h = Math.floor(s / 3600)
  const m = Math.round((s % 3600) / 60)
  return m ? `hace ${h} h ${m} min` : `hace ${h} h`
}

export const dur = (min: number) => {
  const m = Math.max(0, Math.round(min))
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  const r = m % 60
  return r ? `${h} h ${r} min` : `${h} h`
}

export const DAYS_SHORT = ['D', 'L', 'M', 'M', 'J', 'V', 'S']
export const DAYS_NAME = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
export const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

export const dateShort = (ms: number) => {
  const d = new Date(ms)
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}
