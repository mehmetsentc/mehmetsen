import { describe, expect, it } from 'vitest'
import { toggled, used } from './favorites'
import { GALLERY_ITEMS, phoneGallery } from '@/lib/reels/templateGallery'

describe('telefon şablon listeleri', () => {
  it('favori eklenir ve çıkarılır; son kullanılan başa gelir, yinelenmez', () => {
    expect(toggled(['a'], 'b')).toEqual(['b', 'a'])
    expect(toggled(['b', 'a'], 'b')).toEqual(['a'])
    expect(used(['a', 'b'], 'b')).toEqual(['b', 'a'])
    expect(used(Array.from({ length: 20 }, (_, i) => `t${i}`), 'x')).toHaveLength(12)
  })
  it('sekmeler gerçek şablon döner; arama sekmeyi aşar', () => {
    const s = { query: '', suggested: ['d_spor'] as never, favorites: ['d_yerel', 'silinmis'] }
    expect(phoneGallery(GALLERY_ITEMS, 'onerilen', s).map((x) => x.id)).toEqual(['d_spor', 'auto'])
    expect(phoneGallery(GALLERY_ITEMS, 'favori', s).map((x) => x.id)).toEqual(['d_yerel'])
    expect(phoneGallery(GALLERY_ITEMS, 'yerel', s).map((x) => x.id)).toContain('d_yerel')
    expect(phoneGallery(GALLERY_ITEMS, 'spor', s).length).toBeGreaterThan(5)
    expect(phoneGallery(GALLERY_ITEMS, 'tumu', s)).toHaveLength(GALLERY_ITEMS.length)
    expect(phoneGallery(GALLERY_ITEMS, 'spor', { ...s, query: 'deprem' }).some((x) => x.id === 'd_deprem')).toBe(true)
  })
})
