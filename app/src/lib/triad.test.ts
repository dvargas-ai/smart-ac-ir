import { describe, expect, it } from 'vitest'
import type { Ac } from '../store'
import { orderNote } from './triad'

const base: Ac = {
  power: true, target: 26, mode: 'cool', fan: 'low', swingV: false, swingH: false, eco: false, turbo: false,
  sleep: false, ifeel: false, light: false, mute: false, gentle: false, timerEnd: null,
}

describe('orderNote', () => {
  it('sin pedido', () => expect(orderNote(null, base, 'app')).toBe('sin órdenes'))
  it('igual a lo enviado aunque cambie la luz del panel', () =>
    expect(orderNote(base, { ...base, light: true }, 'app')).toBe('igual a enviado'))
  it('el control físico cambió la temperatura (26 pedido, 24 enviado)', () =>
    expect(orderNote(base, { ...base, target: 24 }, 'remote')).toBe('cambiado con el control'))
  it('un horario cambió el aire', () =>
    expect(orderNote(base, { ...base, power: false }, 'schedule')).toBe('cambiado por un horario'))
  it('pedido aún no enviado', () =>
    expect(orderNote(base, { ...base, target: 24 }, 'app')).toBe('distinto de enviado'))
})

describe('orderNote con temporizador y límites', () => {
  it('temporizador', () => expect(orderNote(base, { ...base, power: false }, 'timer')).toBe('cambiado por el temporizador'))
  it('deducido de la sonda', () => expect(orderNote(base, { ...base, power: false }, 'sensor')).toBe('cambió sin avisar'))
  it('límite de seguridad', () => expect(orderNote(base, { ...base, power: false }, 'safety')).toBe('cambiado por un límite'))
})
