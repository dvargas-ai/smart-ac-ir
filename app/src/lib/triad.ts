import type { Ac, SendState } from '../store'

/** Compara solo lo que el aire recibe por infrarrojo (no la luz del panel ni el temporizador). */
export function sameOrder(a: Ac, b: Ac) {
  return a.power === b.power && a.target === b.target && a.mode === b.mode && a.fan === b.fan &&
    a.turbo === b.turbo && a.eco === b.eco && a.sleep === b.sleep
}

/**
 * Texto bajo "Pedido". Compara lo que pediste en la app con lo último enviado;
 * si no coinciden porque otra fuente cambió el aire después, lo dice.
 */
export function orderNote(desired: Ac | null, sent: Ac, via: SendState['via']) {
  if (!desired) return 'sin órdenes'
  if (sameOrder(desired, sent)) return 'igual a enviado'
  if (via === 'remote') return 'cambiado con el control'
  if (via === 'schedule') return 'cambiado por un horario'
  if (via === 'timer') return 'cambiado por el temporizador'
  if (via === 'sensor') return 'cambió sin avisar'
  if (via === 'safety') return 'cambiado por un límite'
  return 'distinto de enviado'
}
