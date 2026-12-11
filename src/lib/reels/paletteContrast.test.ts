/**
 * OKUNURLUK (9 Ara 2026, araştırma raporu): video renklerinin üstünde beyaz yazı durur.
 * Her vurgu rengi WCAG AA (normal metin) eşiğini, yani beyazla en az 4.5:1 kontrastı sağlamalı.
 */
import { describe, expect, it } from 'vitest'
import { STYLE_ACCENT } from './reelTheme'
import { categoryLook, LOOK_LABEL, type CategoryLookId } from './categoryLook'

const lum = (hex: string) => {
  const h = hex.replace('#', '')
  const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!
}
const onWhite = (hex: string) => 1.05 / (lum(hex) + 0.05)

describe('video vurgu renkleri beyaz yazıyla okunur (≥ 4.5:1)', () => {
  it.each(Object.entries(STYLE_ACCENT))('tarz %s', (_k, hex) => {
    expect(onWhite(hex)).toBeGreaterThanOrEqual(4.5)
  })
  it.each(Object.keys(LOOK_LABEL) as CategoryLookId[])('kategori %s', (id) => {
    const look = categoryLook({ categoryId: id, breaking: id === 'sondakika' })
    expect(onWhite(look.accent)).toBeGreaterThanOrEqual(4.5)
  })
})
