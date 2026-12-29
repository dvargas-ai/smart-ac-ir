import { expect, it } from 'vitest'
import { alertChanges, alertText, alertTitle, type AlertRecord } from './alerts'

const on = { power: true, target_c: 25, mode: 'cool' as const, fan: 'low' as const, extras: {} }
const alert = (kind: AlertRecord['kind'], detail: AlertRecord['detail']): AlertRecord => ({ id: '1', kind, occurred_at: '', read_at: null, detail })

it('muestra solo lo que cambió con el control', () => {
  expect(alertChanges(alert('remote', { from: on, to: { ...on, target_c: 22 } }))).toEqual([{ label: 'Temperatura', before: '25°', after: '22°' }])
  const off = alert('remote', { from: on, to: { ...on, power: false, target_c: 20 } })
  expect(alertChanges(off)).toEqual([{ label: 'Aire', before: 'Encendido', after: 'Apagado' }])
  expect(alertTitle(off)).toBe('Apagado con el control remoto')
  expect(alertChanges(alert('remote', { from: null, to: on }))).toHaveLength(4)
})
it('explica los avisos de los sensores con sus lecturas', () => {
  expect(alertText(alert('running', { supply_c: 8.34 }))).toContain('8,3°')
  expect(alertText(alert('stopped', { room_rise_c: 1.52 }))).toContain('subió 1,5°')
  expect(alertText(alert('probe', { supply_c: 24.98, room_drop_c: 1.3 }))).toMatch(/bajó 1,3°.*25,0°/)
  expect(alertChanges(alert('probe', {}))).toEqual([])
})
