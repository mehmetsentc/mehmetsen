import { describe, expect, it } from 'vitest'
import { PROVINCE_PLATES, konumLabel, plateLabel, resolveKonumPlace } from './konumLook'
import { TURKEY_PROVINCE_PATHS } from '@/constants/turkeyProvincePaths'

describe('Konum şablonu — il çözümleme', () => {
  it('81 ilin hepsinin plakası var ve tekrar etmiyor', () => {
    const slugs = TURKEY_PROVINCE_PATHS.map((p) => p.slug)
    expect(slugs).toHaveLength(81)
    for (const s of slugs) expect(PROVINCE_PLATES[s], s).toBeGreaterThan(0)
    const plates = Object.values(PROVINCE_PLATES)
    expect(new Set(plates).size).toBe(81)
    expect(Math.max(...plates)).toBe(81)
  })

  it('il adını bulur', () => {
    const k = resolveKonumPlace('Gaziantep')!
    expect(k.slug).toBe('gaziantep')
    expect(k.plate).toBe(27)
    expect(k.district).toBeNull()
    expect(resolveKonumPlace('İstanbul')!.plate).toBe(34)
    expect(resolveKonumPlace('ŞANLIURFA')!.slug).toBe('sanliurfa')
  })

  it('ilçe adından ili bulur', () => {
    const k = resolveKonumPlace('Şehitkamil')!
    expect(k.slug).toBe('gaziantep')
    expect(k.district).toBe('Şehitkamil')
    expect(konumLabel(k)).toBe('GAZİANTEP · ŞEHİTKAMİL')
    expect(resolveKonumPlace('Kadıköy, İstanbul')!.slug).toBe('istanbul')
  })

  it('eski adlar ve bulunamayan yer', () => {
    expect(resolveKonumPlace('Antep')!.slug).toBe('gaziantep')
    expect(resolveKonumPlace('Urfa')!.plate).toBe(63)
    expect(resolveKonumPlace('Berlin')).toBeNull()
    expect(resolveKonumPlace(null)).toBeNull()
    expect(konumLabel(null)).toBe('TÜRKİYE')
  })

  it('plaka iki haneli', () => {
    expect(plateLabel(6)).toBe('06')
    expect(plateLabel(81)).toBe('81')
  })
})
