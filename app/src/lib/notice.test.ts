import { afterEach, expect, it, vi } from 'vitest'
import { readDismissedRemote, saveDismissedRemote } from './notice'

afterEach(() => vi.unstubAllGlobals())

it('recuerda el aviso cerrado al volver a abrir la app', () => {
  const saved = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  })
  expect(readDismissedRemote()).toBeNull()
  saveDismissedRemote('evento-1')
  expect(readDismissedRemote()).toBe('evento-1')
  saveDismissedRemote('evento-2')
  expect(readDismissedRemote()).toBe('evento-2')
})

it('no falla si el navegador bloquea el almacenamiento', () => {
  const blocked = () => { throw new Error('bloqueado') }
  vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })
  expect(readDismissedRemote()).toBeNull()
  expect(() => saveDismissedRemote('evento-1')).not.toThrow()
})
