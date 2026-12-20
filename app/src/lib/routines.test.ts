import { describe, expect, it } from 'vitest'
import { daysText, groupRoutines, offIsNextDay, routineSpan, shiftDays } from './routines'
import type { Rule } from '../store'

const rule = (id: string, name: string, action: 'on' | 'off', time = '22:00'): Rule => ({
  id, name, time, days: [1, 2], action, target: 24, mode: 'cool', fan: 'auto', sleep: false, eco: false, enabled: true,
})

describe('rutinas', () => {
  it('junta encender y apagar con el mismo nombre', () => {
    const g = groupRoutines([rule('a', 'Noche', 'on'), rule('b', 'Noche', 'off', '06:00'), rule('c', 'Tarde', 'on')])
    expect(g).toHaveLength(2)
    expect(g[0].on?.id).toBe('a')
    expect(g[0].off?.id).toBe('b')
    expect(g[1].off).toBeUndefined()
  })
  it('no mezcla dos encendidos con el mismo nombre', () => {
    expect(groupRoutines([rule('a', 'X', 'on'), rule('b', 'X', 'on')])).toHaveLength(2)
  })
  it('detecta el apagado al día siguiente', () => {
    expect(offIsNextDay('22:00', '06:00')).toBe(true)
    expect(offIsNextDay('14:00', '18:00')).toBe(false)
  })
  it('corre los días y pasa de sábado a domingo', () => {
    expect(shiftDays([5, 6], 1)).toEqual([0, 6])
    expect(shiftDays([0], -1)).toEqual([6])
  })
  it('calcula cuánto dura la rutina, también pasando la medianoche', () => {
    expect(routineSpan('21:00', '06:30')).toBe(570)
    expect(routineSpan('16:30', '16:32')).toBe(2)
    expect(routineSpan('08:00', '08:00')).toBe(1440)
  })
  it('escribe los días en palabras', () => {
    expect(daysText([0, 1, 2, 3, 4, 5, 6])).toBe('Todos los días')
    expect(daysText([1, 2, 3, 4, 5])).toBe('Lunes a viernes')
    expect(daysText([6, 0])).toBe('Fines de semana')
    expect(daysText([0])).toBe('Domingo')
    expect(daysText([5, 1, 3])).toBe('Lun, Mié y Vie')
  })
})
