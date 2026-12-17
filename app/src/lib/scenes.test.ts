import { describe, expect, it } from 'vitest'
import { activeScene, sceneMatches } from './scenes'
import type { Ac } from '../store'

const base: Ac = { power: true, target: 18, mode: 'cool', fan: 'high', swingV: false, swingH: false, eco: false, turbo: true,
  sleep: false, ifeel: false, light: true, mute: false, gentle: false, timerEnd: null }
const fast = { power: true, mode: 'cool', target: 18, fan: 'high', turbo: true, eco: false, sleep: false } as const
const air = { power: true, mode: 'fan', target: 16, fan: 'med', turbo: false, eco: false } as const

describe('escenas activas', () => {
  it('reconoce la escena que coincide', () => {
    expect(activeScene(base, [{ id: 'fast', patch: fast }])).toBe('fast')
  })
  it('se apaga si el usuario cambia la temperatura', () => {
    expect(sceneMatches({ ...base, target: 20 }, fast)).toBe(false)
  })
  it('ninguna escena está activa con el aire apagado', () => {
    expect(sceneMatches({ ...base, power: false }, fast)).toBe(false)
  })
  it('en modo Ventilador ignora la temperatura', () => {
    expect(sceneMatches({ ...base, mode: 'fan', fan: 'med', turbo: false, target: 27 }, air)).toBe(true)
  })
})
