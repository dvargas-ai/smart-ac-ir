import { expect, it } from 'vitest'
import { ACCENTS, accentForTheme, DEFAULT_APPEARANCE, luminance, parseAppearance } from './appearance'

it('recupera el aspecto guardado y descarta valores inválidos', () => {
  expect(parseAppearance('{"theme":"light","accent":"purple","glass":83}')).toEqual({
    ...DEFAULT_APPEARANCE, theme: 'light', accent: 'purple', glass: 83,
  })
  expect(parseAppearance('{"theme":"system","accent":"constructor","glass":200}')).toEqual({
    ...DEFAULT_APPEARANCE, theme: 'system', glass: 100,
  })
  expect(parseAppearance('{"glass":-5}').glass).toBe(0)
  expect(parseAppearance(null)).toEqual(DEFAULT_APPEARANCE)
  expect(parseAppearance('{')).toEqual(DEFAULT_APPEARANCE)
})

it('mantiene el contraste del texto sobre los botones de acento en ambos temas', () => {
  for (const { swatch, light } of Object.values(ACCENTS)) {
    expect((luminance(swatch) + 0.05) / (luminance('#05080f') + 0.05)).toBeGreaterThanOrEqual(4.5)
    expect(1.05 / (luminance(light) + 0.05)).toBeGreaterThanOrEqual(4.5)
  }
})

it('conserva el color personalizado y valida lo guardado', () => {
  expect(parseAppearance('{"accent":"custom","customColor":"#00FAE7"}')).toMatchObject({
    accent: 'custom', customColor: '#00fae7',
  })
  expect(parseAppearance('{"accent":"custom","customColor":"invalid"}').customColor).toBe(DEFAULT_APPEARANCE.customColor)
})

it('ajusta solo el contraste necesario del color personalizado para los controles', () => {
  expect(accentForTheme('custom', '#00fae7', true)).toBe('#00fae7')
  expect(accentForTheme('custom', '#123456', false)).toBe('#123456')
  for (const color of ['#000000', '#ffffff', '#ff0000', '#2222ee']) {
    const dark = accentForTheme('custom', color, true)
    const light = accentForTheme('custom', color, false)
    expect((luminance(dark) + 0.05) / (luminance('#05080f') + 0.05)).toBeGreaterThanOrEqual(4.5)
    expect(1.05 / (luminance(light) + 0.05)).toBeGreaterThanOrEqual(4.5)
  }
})
