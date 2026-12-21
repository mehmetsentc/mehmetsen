import { describe, expect, it } from 'vitest'
import { newsFactsFrom } from '../automation/match'
import { newsScopeMatchReasonFor, newsScopeProblemFor, type AccountPublishScope } from './publishScope'

const base = (o: Partial<AccountPublishScope>): AccountPublishScope => ({
  geo: { kind: 'any' },
  storyGeo: { kind: 'any' },
  allCategories: true,
  categoryIds: [],
  storyAllCategories: true,
  storyCategoryIds: [],
  formats: ['post', 'story'],
  manualAccess: 'managers',
  updatedAt: 1,
  updatedBy: 'x',
  ...o,
} as AccountPublishScope)

describe('UI-OS-1 Reels hedef uygunluk gerekçesi (kural değil, yalnız gösterim)', () => {
  const trabzonSpor = newsFactsFrom('n1', { citySlug: 'trabzon', categoryId: 'spor' })

  it('kendi il hesabı: konum ve kategori gerekçesi', () => {
    const s = base({ geo: { kind: 'provinces', citySlugs: ['trabzon'] } })
    expect(newsScopeProblemFor(s, trabzonSpor, 'post')).toBeNull()
    const r = newsScopeMatchReasonFor(s, trabzonSpor, 'post')
    expect(r).toMatch(/Konum: Trabzon/)
    expect(r).toMatch(/Kategori: tümü/)
    expect(r).not.toMatch(/varsayılan/)
  })

  it('kayıtlı kapsamı olmayan başka il hesabı hikâyede «tüm haberler» + varsayılan kapsam der', () => {
    const s = base({ geo: { kind: 'provinces', citySlugs: ['eskisehir'] }, storyGeo: { kind: 'any' }, updatedAt: null })
    expect(newsScopeProblemFor(s, trabzonSpor, 'story')).toBeNull()
    expect(newsScopeMatchReasonFor(s, trabzonSpor, 'story')).toMatch(/Konum: tüm haberler.*varsayılan kapsam/)
    // gönderide aynı hesap uygun değil — kural değişmedi
    expect(newsScopeProblemFor(s, trabzonSpor, 'post')?.code).toBe('outside_location')
  })

  it('kategori sınırlı hesap: eşleşen kategoriyi adlandırır', () => {
    const s = base({ allCategories: false, categoryIds: ['spor'] })
    expect(newsScopeProblemFor(s, trabzonSpor, 'post')).toBeNull()
    expect(newsScopeMatchReasonFor(s, trabzonSpor, 'post')).toMatch(/Kategori: /)
  })
})
