const KEY = 'brisa.remote-notice.v1'

/** Último aviso del control físico que se cerró con «Entendido» en este teléfono. */
export function readDismissedRemote(): string | null {
  try { return localStorage.getItem(KEY) } catch { return null }
}

export function saveDismissedRemote(eventId: string) {
  try { localStorage.setItem(KEY, eventId) } catch { /* Sin almacenamiento, dura solo esta sesión. */ }
}
