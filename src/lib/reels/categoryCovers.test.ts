import { describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
vi.mock('@napi-rs/canvas', () => ({ createCanvas: vi.fn(), loadImage: vi.fn(), GlobalFonts: { registerFromPath: vi.fn() } }))
const { coverFamilyFor, coverLayoutFor, COVER_FAMILIES } = await import('./categoryCovers')

describe('KATEGORİ KAPAKLARI', () => {
  it('kategoriden kapak ailesi', () => {
    expect(coverFamilyFor({ categoryId: 'spor', breaking: true })).toBe('sondakika')
    expect(coverFamilyFor({ categoryId: 'yerel-asayis' })).toBe('asayis')
    expect(coverFamilyFor({ categoryId: 'futbol' })).toBe('spor')
    expect(coverFamilyFor({ categoryId: 'ekonomi' })).toBe('ekonomi')
    expect(coverFamilyFor({ categoryId: 'kultur-sanat' })).toBe('magazin')
    expect(coverFamilyFor({ categoryId: 'saglik' })).toBe('saglik')
    expect(coverFamilyFor({ categoryId: 'siyaset' })).toBe('siyaset')
    expect(coverFamilyFor({ categoryId: 'dunya' })).toBe('dunya')
    expect(coverFamilyFor({ categoryId: 'teknoloji' })).toBe('teknoloji')
    expect(coverFamilyFor({ categoryId: 'egitim' })).toBe('egitim')
    expect(coverFamilyFor({ categoryId: 'yerel-yasam' })).toBe('yasam')
    expect(coverFamilyFor({ categoryId: 'yerel-haber' })).toBe('yerel')
    expect(coverFamilyFor({ categoryId: null })).toBe('yerel')
  })
  it('düzen haber kimliğine bağlı: aynı haber aynı, haberler arasında ikisi de çıkar', () => {
    expect(coverLayoutFor('abc123')).toBe(coverLayoutFor('abc123'))
    const set = new Set(Array.from({ length: 40 }, (_, i) => coverLayoutFor(`haber-${i}`)))
    expect(set.size).toBe(2)
  })
  it('12 aile', () => expect(COVER_FAMILIES).toHaveLength(12))
})
