import type { Rule } from '../store'

/**
 * Una "rutina" junta en una sola tarjeta un horario de Encender y uno de Apagar.
 * En el dispositivo siguen siendo dos horarios independientes (el ESP32 no cambia):
 * se agrupan por nombre. Puede tener solo encendido, solo apagado o ambos.
 */
export interface Routine {
  key: string
  name: string
  on?: Rule
  off?: Rule
}

/** Agrupa horarios con el mismo nombre en rutinas (un Encender + un Apagar como máximo). */
export function groupRoutines(rules: Rule[]): Routine[] {
  const out: Routine[] = []
  for (const r of rules) {
    const slot = out.find((g) => g.name === r.name && !g[r.action])
    if (slot) slot[r.action] = r
    else out.push({ key: r.id, name: r.name, [r.action]: r })
  }
  return out
}

const toMinutes = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

/** ¿El apagado cae al día siguiente? (p. ej. encender 22:00 y apagar 06:00). */
export function offIsNextDay(onTime: string, offTime: string) {
  return toMinutes(offTime) <= toMinutes(onTime)
}

/** Corre los días una posición (0 = domingo … 6 = sábado). */
export function shiftDays(days: number[], by: 1 | -1) {
  return [...new Set(days.map((d) => (d + by + 7) % 7))].sort((a, b) => a - b)
}

/** Días "de la rutina": los del encendido; si solo hay apagado, los del apagado. */
export function routineDays(g: Routine) {
  if (g.on) return g.on.days
  return g.off?.days ?? []
}
