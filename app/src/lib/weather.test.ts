import { describe, expect, it } from 'vitest'
import { outdoorNow, parseOutdoor, weatherUrl } from './weather'

describe('temperatura exterior', () => {
  it('redondea la ubicación y no consulta sin coordenadas válidas', () => {
    const url = new URL(weatherUrl('10.123456', '-20.987654')!)
    expect(url.searchParams.get('latitude')).toBe('10.1')
    expect(url.searchParams.get('longitude')).toBe('-21.0')
    expect(weatherUrl('', '')).toBeNull()
    expect(weatherUrl(undefined, '-20')).toBeNull()
    expect(weatherUrl('95', '10')).toBeNull()
  })

  it('lee la respuesta y descarta las incompletas o absurdas', () => {
    expect(parseOutdoor({ current: { time: 1000, temperature_2m: 28.8 } })).toEqual({ celsius: 28.8, at: 1_000_000 })
    expect(parseOutdoor({ current: { time: 1000, temperature_2m: null } })).toBeNull()
    expect(parseOutdoor({ current: { time: 1000, temperature_2m: 999 } })).toBeNull()
    expect(parseOutdoor(null)).toBeNull()
  })

  it('deja de mostrar un dato viejo', () => {
    const reading = { celsius: 28.8, at: 0 }
    expect(outdoorNow(reading, 90 * 60_000)).toBe(28.8)
    expect(outdoorNow(reading, 91 * 60_000)).toBeNaN()
    expect(outdoorNow(null, 0)).toBeNaN()
  })
})
