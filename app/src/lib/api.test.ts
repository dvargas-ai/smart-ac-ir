import { describe, expect, it } from 'vitest'
import { decodeRule, decodeTarget, encodeRule, encodeTarget, localDate, orderStatus, type Order, type Snapshot } from './api'
import { roundTimerHours } from './timer'

const target = { power: true, target_c: 24, mode: 'cool', fan: 'medium', extras: { eco: true, mute: true } } as const

describe('Contrato de Brisa', () => {
  it('redondea la duración personalizada al tramo de media hora más cercano', () => {
    expect(['2.1', '2.3', '2,25', '0,1', '9'].map(roundTimerHours)).toEqual([120, 150, 150, 30, 480])
    expect(['', '0', '-2', '2h', '1e2', '2,3.5'].map(roundTimerHours)).toEqual(Array(6).fill(null))
  })
  it('convierte las velocidades y filtra extras no admitidos', () => {
    const state = decodeTarget(target)
    expect(state.fan).toBe('med')
    expect(encodeTarget(state, ['eco'])).toEqual({ ...target, extras: { eco: true } })
  })

  it('conserva los días ISO y el identificador de revisión', () => {
    const rule = decodeRule({ id: 'rule', label: 'Dormir', enabled: true, days: [1, 7], local_time: '22:00',
      target, next_run_at: '2026-12-15T03:00:00Z' })
    expect(rule.days).toEqual([1, 0])
    expect(encodeRule(rule, 3)).toMatchObject({ expected_revision: 3, days: [1, 7] })
    expect(localDate(Date.parse('2026-12-15T03:00:00Z'))).toBe('2026-12-14')
  })

  it('distingue entrega, evidencia térmica y reportes posteriores', () => {
    const command: Order = { command_id: 'order', target, delivery: 'sent', sent_event_id: 'event',
      effect: 'waiting', created_at: '2026-12-14T21:00:00Z' }
    const sent: Snapshot['sent'] = { event_id: 'event', target, source: 'app', occurred_at: command.created_at }
    expect(orderStatus(command, sent)).toBe('sent')
    expect(orderStatus({ ...command, effect: 'detected' }, sent)).toBe('verified')
    expect(orderStatus({ ...command, effect: 'inconclusive' }, sent)).toBe('unconfirmed')
    expect(orderStatus({ ...command, effect: 'not_applicable' }, sent)).toBe('reported')
    expect(orderStatus({ ...command, delivery: 'timed_out' }, sent)).toBe('error')
    expect(orderStatus(command, { ...sent, event_id: 'remote' })).toBe('idle')
  })
})
