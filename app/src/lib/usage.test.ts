import { expect, it } from 'vitest'
import { chartScale } from '../components/TempChart'
import { summarizeUsage } from './cloud'

const row = (hours: number, active: number) => ({ from: '2026-12-27T00:00:00Z', observed_seconds: hours * 3600,
  active_seconds: active * 3600, power: true, target_c: 24 })
const point = (room: number, outlet: number) => ({ t: 0, room, outlet, target: null, on: NaN })

it('calcula uso, ciclo, energía y costo con su rango', () => {
  const summary = summarizeUsage([row(12, 6), row(8, 2)], 0.1)
  expect(summary.estimated_usage_hours).toBe(8)
  expect(summary.compressor_duty_pct).toBe(40)
  expect(summary.energy?.value).toBeCloseTo(8.656)
  expect(summary.energy?.low).toBeCloseTo(7.358, 2)
  expect(summary.cost?.value).toBeCloseTo(0.8656)
})
it('sin lecturas no inventa ceros y no compara con una semana incompleta', () => {
  expect(summarizeUsage([], 0.1)).toMatchObject({ estimated_usage_hours: null, energy: null, cost: null, compressor_duty_pct: null })
  expect(summarizeUsage([row(1, 1)], 0.1, [row(50, 9)]).previous_week_usage_hours).toBeNull()
  expect(summarizeUsage([row(1, 1)], 0.1, [row(150, 9)]).previous_week_usage_hours).toBe(9)
  expect(summarizeUsage([row(1, 1)], 0).cost).toBeNull()
})
it('el gráfico se abre cuando la salida baja de 10°', () => {
  expect(chartScale([point(26, 24)])).toEqual({ lo: 10, hi: 32, grid: [15, 20, 25, 30] })
  expect(chartScale([point(26, 7.3)])).toMatchObject({ lo: 5, grid: [5, 10, 15, 20, 25, 30] })
  expect(chartScale([point(NaN, 3.4), point(33.5, NaN)])).toMatchObject({ lo: 0, hi: 35 })
  expect(chartScale([])).toMatchObject({ lo: 10, hi: 32 })
})
