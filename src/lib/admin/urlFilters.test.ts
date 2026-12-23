import { describe, expect, it } from 'vitest'
import { matchesText, partialCountLabel, patchQuery, pickOption } from './urlFilters'

describe('urlFilters', () => {
  it('pickOption: bilinmeyen ya da eksik değer varsayılana düşer', () => {
    const views = ['all', 'fix', 'same'] as const
    expect(pickOption('fix', views, 'all')).toBe('fix')
    expect(pickOption('silinsin', views, 'all')).toBe('all')
    expect(pickOption(null, views, 'all')).toBe('all')
    expect(pickOption('', views, 'all')).toBe('all')
  })

  it('patchQuery: boş değer parametreyi siler, öbür parametreler korunur', () => {
    expect(patchQuery('?filter=pending&category=spor', { q: 'deprem' })).toBe('filter=pending&category=spor&q=deprem')
    expect(patchQuery('filter=pending&q=deprem', { q: '' })).toBe('filter=pending')
    expect(patchQuery('video=1&il=izmir', { il: null, aralik: 'hafta' })).toBe('video=1&aralik=hafta')
    expect(patchQuery('', { q: null, il: undefined })).toBe('')
  })

  it('patchQuery: değişiklik yoksa aynı dizgiyi verir (gereksiz URL yazımı olmaz)', () => {
    const current = new URLSearchParams('filter=pending&q=a b').toString()
    expect(patchQuery(current, { q: 'a b' })).toBe(current)
  })

  it('matchesText: Türkçe büyük-küçük harf (İ/ı) duyarlı; boş sorgu hepsini eşler', () => {
    expect(matchesText('', 'Başlık')).toBe(true)
    expect(matchesText('  ', null, undefined)).toBe(true)
    expect(matchesText('istanbul', 'İSTANBUL Valiliği açıkladı', 'AA')).toBe(true)
    expect(matchesText('ISPARTA', 'ısparta gülü')).toBe(true)
    expect(matchesText('aa', 'Başlık', 'AA')).toBe(true)
    expect(matchesText('deprem', 'Başlık', 'AA', null)).toBe(false)
  })

  it('partialCountLabel: yalnız başka sayfa varken «N+»; sıfıra ek yazılmaz', () => {
    expect(partialCountLabel(12, false)).toBe('12')
    expect(partialCountLabel(12, true)).toBe('12+')
    expect(partialCountLabel(0, true)).toBe('0')
  })
})
