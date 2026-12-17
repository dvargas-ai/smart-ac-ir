import type { Ac } from '../store'

/**
 * Una escena está "activa" cuando el estado del aire coincide exactamente con lo
 * que la escena aplica. Si el usuario cambia algo después (temperatura, ventilador…),
 * deja de coincidir y la escena se apaga sola: así la app nunca muestra algo falso.
 */
export function sceneMatches(ac: Ac, patch: Partial<Ac>): boolean {
  if (!ac.power || patch.power === false) return false
  return (Object.keys(patch) as (keyof Ac)[]).every((key) => {
    // En modo Ventilador la temperatura no aplica, así que no se compara.
    if (key === 'target' && patch.mode === 'fan') return true
    return ac[key] === patch[key]
  })
}

/** Devuelve el id de la primera escena activa, o null si ninguna coincide. */
export function activeScene<T extends { id: string; patch: Partial<Ac> }>(ac: Ac, scenes: readonly T[]): string | null {
  return scenes.find((sc) => sceneMatches(ac, sc.patch))?.id ?? null
}
