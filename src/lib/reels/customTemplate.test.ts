import { describe, expect, it } from 'vitest'
import { customPhotoBox, fillPlaceholders, isCustomTemplateId, newElement, safeZoneWarnings, sanitizeCustomTemplate, starterTemplate } from './customTemplate'
import { customChunking } from './customStyle'

describe('KENDİ ŞABLONUN (9 Ara 2026)', () => {
  it('başlangıç şablonu geçerli ve güvenli alanda', () => {
    const t = starterTemplate('c_abc12345')
    expect(sanitizeCustomTemplate(t)).toMatchObject({ id: 'c_abc12345', elements: expect.any(Array) })
    expect(safeZoneWarnings(t)).toEqual([])
    expect(customPhotoBox(t)).toMatchObject({ full: false, x: 90, y: 360 })
  })
  it('kötü veri temizlenir: tek fotoğraf kutusu, sınırlar, renk, kimlik', () => {
    const t = sanitizeCustomTemplate({
      id: 'c_abc12345',
      name: 'x'.repeat(99),
      bg: { color1: 'red', color2: '#ABCDEF' },
      elements: [
        newElement('photo', 'p1'),
        newElement('photo', 'p2'),
        { ...newElement('headline', 'h'), x: 99999, size: 900, color: 'javascript:alert(1)' },
        { kind: 'iframe', id: 'z' },
      ],
    })!
    expect(t.name.length).toBe(40)
    expect(t.bg).toEqual({ color1: '#101828', color2: '#abcdef' })
    expect(t.elements.map((e) => e.kind)).toEqual(['photo', 'headline'])
    expect(t.elements[1]).toMatchObject({ x: 1060, size: 180, color: '#ffffff' })
    expect(sanitizeCustomTemplate({ id: 'kotu id', elements: [newElement('headline', 'h')] })).toBeNull()
    expect(sanitizeCustomTemplate({ id: 'c_abc12345', elements: [newElement('photo', 'p')] })).toBeNull()
    expect(isCustomTemplateId('c_abc12345')).toBe(true)
    expect(isCustomTemplateId('../x')).toBe(false)
  })
  it('yer tutucular dolar; boş kalan ayraç silinir', () => {
    expect(fillPlaceholders('{yer} · {tarih}', { place: 'Gaziantep', dateLabel: '9 Aralık 2026' })).toBe('Gaziantep · 9 Aralık 2026')
    expect(fillPlaceholders('{yer} · {tarih}', { place: null, dateLabel: '9 Aralık 2026' })).toBe('9 Aralık 2026')
    expect(fillPlaceholders('{kategori}', { category: 'SPOR' })).toBe('SPOR')
  })
  it('fotoğraf kutusu yoksa görsel tam ekran; dar altyazı kutusu kısa gruplar', () => {
    const t = { ...starterTemplate('c_abc12345'), elements: [newElement('headline', 'h'), { ...newElement('caption', 'c'), w: 300, h: 70, size: 40 }] }
    expect(customPhotoBox(t).full).toBe(true)
    const [w, c] = customChunking(t)
    expect(w).toBeLessThanOrEqual(3)
    expect(c).toBeLessThan(20)
  })
  it('güvenli alan uyarısı: alttaki düğmelerin altına giren yazı', () => {
    const t = { ...starterTemplate('c_abc12345'), elements: [{ ...newElement('caption', 'c'), y: 1750 }] }
    expect(safeZoneWarnings(t).join(' ')).toContain('altta')
  })
})
