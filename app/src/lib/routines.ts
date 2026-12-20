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

/** Minutos entre encender y apagar (si apaga al día siguiente, cruza la medianoche). */
export function routineSpan(onTime: string, offTime: string) {
  return (toMinutes(offTime) - toMinutes(onTime) + 1440) % 1440 || 1440
}

const DAY_FULL = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const DAY_ABBR = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

/** Los días en palabras: "Todos los días", "Lunes a viernes", "Lun, Mié y Vie"… */
export function daysText(days: number[]) {
  const d = [...new Set(days)]
  if (d.length === 7) return 'Todos los días'
  if (d.length === 5 && [1, 2, 3, 4, 5].every((x) => d.includes(x))) return 'Lunes a viernes'
  if (d.length === 2 && d.includes(0) && d.includes(6)) return 'Fines de semana'
  if (d.length === 1) return DAY_FULL[d[0]]
  const names = [1, 2, 3, 4, 5, 6, 0].filter((x) => d.includes(x)).map((x) => DAY_ABBR[x])
  return names.length ? `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}` : 'Sin días'
}
