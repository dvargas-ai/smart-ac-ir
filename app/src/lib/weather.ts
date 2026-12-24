import { useEffect, useState } from 'react'

// Temperatura de la calle, según el modelo meteorológico de Open-Meteo (sin clave).
// Las coordenadas van en .env, redondeadas a la zona: nunca la dirección exacta.
const REFRESH_MS = 15 * 60_000
const MAX_AGE_MS = 90 * 60_000

export type Outdoor = { celsius: number; at: number }

export function weatherUrl(latitude: string | undefined, longitude: string | undefined): string | null {
  const lat = Number(latitude || NaN)
  const lon = Number(longitude || NaN)
  if (!(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) return null
  return `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(1)}&longitude=${lon.toFixed(1)}`
    + '&current=temperature_2m&timeformat=unixtime'
}

export function parseOutdoor(body: unknown): Outdoor | null {
  const current = (body as { current?: { time?: unknown; temperature_2m?: unknown } } | null)?.current
  if (typeof current?.time !== 'number' || typeof current.temperature_2m !== 'number') return null
  if (current.temperature_2m < -60 || current.temperature_2m > 60) return null
  return { celsius: current.temperature_2m, at: current.time * 1000 }
}

/** Un dato viejo no se muestra: es mejor "—" que una temperatura de hace horas. */
export const outdoorNow = (value: Outdoor | null, now: number) =>
  value && now - value.at <= MAX_AGE_MS ? value.celsius : NaN

export function useOutdoor(): number {
  const [value, setValue] = useState<Outdoor | null>(null)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const url = weatherUrl(import.meta.env.VITE_WEATHER_LAT, import.meta.env.VITE_WEATHER_LON)
    if (!url) return
    const controller = new AbortController()
    let loadedAt = 0
    const load = async () => {
      setNow(Date.now())
      if (document.hidden || Date.now() - loadedAt < REFRESH_MS) return
      try {
        const response = await fetch(url, { signal: controller.signal, referrerPolicy: 'no-referrer' })
        const next = response.ok ? parseOutdoor(await response.json()) : null
        if (!next) return
        loadedAt = Date.now()
        setValue(next)
      } catch { /* Sin internet se conserva el último dato hasta que caduque. */ }
    }
    void load()
    const timer = window.setInterval(() => void load(), 60_000)
    const onVisible = () => void load()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      controller.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
  return outdoorNow(value, now)
}
