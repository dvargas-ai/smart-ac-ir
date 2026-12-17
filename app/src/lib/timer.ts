export const TIMER_STEP_MINUTES = 30
export const TIMER_MAX_MINUTES = 8 * 60

export function roundTimerHours(input: string): number | null {
  const decimal = input.trim().replace(',', '.')
  if (!/^\d*\.?\d+$/.test(decimal)) return null
  const hours = Number(decimal)
  if (!Number.isFinite(hours) || hours <= 0) return null
  const minutes = Math.round(hours * 2) * TIMER_STEP_MINUTES
  return Math.min(TIMER_MAX_MINUTES, Math.max(TIMER_STEP_MINUTES, minutes))
}

export function timerLabel(minutes: number): string {
  return minutes < 60 ? `${minutes} min` : `${String(minutes / 60).replace('.', ',')} h`
}
