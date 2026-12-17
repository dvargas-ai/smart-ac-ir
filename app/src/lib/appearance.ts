export const ACCENTS = {
  brisa: { label: 'Brisa', swatch: '#7fe3f0', light: '#0a7486' },
  blue: { label: 'Azul', swatch: '#91bdff', light: '#1853a4' },
  red: { label: 'Rojo', swatch: '#ff8b91', light: '#a52b35' },
  green: { label: 'Verde', swatch: '#78deb2', light: '#17643b' },
  purple: { label: 'Morado', swatch: '#ccb1fa', light: '#6240a5' },
  pink: { label: 'Rosa', swatch: '#f3aad8', light: '#953067' },
} as const

export type Accent = keyof typeof ACCENTS

export type Appearance = {
  theme: 'dark' | 'light' | 'system'
  accent: Accent | 'custom'
  customColor: string
  glass: number
}

export const APPEARANCE_KEY = 'brisa-appearance'
export const DEFAULT_APPEARANCE: Appearance = { theme: 'dark', accent: 'brisa', customColor: ACCENTS.brisa.swatch, glass: 50 }

const HEX_COLOR = /^#[a-f0-9]{6}$/i

export function parseAppearance(raw: string | null): Appearance {
  try {
    const value: Partial<Record<keyof Appearance, unknown>> | null = JSON.parse(raw ?? 'null')
    if (!value || typeof value !== 'object') return DEFAULT_APPEARANCE

    return {
      theme: value.theme === 'light' || value.theme === 'system' ? value.theme : DEFAULT_APPEARANCE.theme,
      accent: value.accent === 'custom' ? 'custom'
        : typeof value.accent === 'string' && Object.hasOwn(ACCENTS, value.accent)
        ? value.accent as Accent : DEFAULT_APPEARANCE.accent,
      customColor: typeof value.customColor === 'string' && HEX_COLOR.test(value.customColor)
        ? value.customColor.toLowerCase() : DEFAULT_APPEARANCE.customColor,
      glass: typeof value.glass === 'number' && Number.isFinite(value.glass)
        ? Math.min(100, Math.max(0, Math.round(value.glass))) : DEFAULT_APPEARANCE.glass,
    }
  } catch {
    return DEFAULT_APPEARANCE
  }
}

function channels(hex: string): number[] {
  return [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16))
}

export function luminance(hex: string): number {
  const [red, green, blue] = channels(hex).map((channel) => {
    const value = channel / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return red * 0.2126 + green * 0.7152 + blue * 0.0722
}

export function accentForTheme(accent: Appearance['accent'], customColor: string, dark: boolean): string {
  if (accent !== 'custom') return dark ? ACCENTS[accent].swatch : ACCENTS[accent].light

  const text = luminance(dark ? '#05080f' : '#ffffff')
  const contrast = (color: string) => {
    const background = luminance(color)
    return (Math.max(text, background) + 0.05) / (Math.min(text, background) + 0.05)
  }
  if (contrast(customColor) >= 4.5) return customColor

  const values = channels(customColor)
  const target = dark ? 255 : 0
  let low = 0
  let high = 100
  const mix = (percent: number) => '#' + values.map((value) =>
    Math.round(value + (target - value) * percent / 100).toString(16).padStart(2, '0'),
  ).join('')
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if (contrast(mix(middle)) >= 4.5) high = middle
    else low = middle + 1
  }
  return mix(high)
}
