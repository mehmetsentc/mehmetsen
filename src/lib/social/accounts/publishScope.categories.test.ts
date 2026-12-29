/** Kategori listesi kaydedilirken sessizce kısaltılmaz (28 Ara 2026: 40'tan sonrası düşüyordu). */
import { describe, expect, it } from 'vitest'
import { DEFAULT_CATEGORIES } from '@/constants/config'
import { newsFactsFrom } from '../automation/match'
import { SCOPE_CATEGORIES_MAX, newsScopeProblemFor, parsePublishScope, readPublishScope } from './publishScope'

const ALL_IDS = DEFAULT_CATEGORIES.map((c) => c.id)
const KIBRIS_IDS = DEFAULT_CATEGORIES.filter((c) => c.id === 'kibris-haberleri' || c.parentId === 'kibris-haberleri').map((c) => c.id)
const central = { citySlug: null, publisherId: null, ownerUid: null, central: true }
const raw = (o: Record<string, unknown>) => ({ geo: { kind: 'any' }, storyGeo: { kind: 'any' }, allCategories: false, categoryIds: ['spor'], storyAllCategories: true, storyCategoryIds: [], formats: ['post', 'story'], manualAccess: 'managers', ...o })

describe('yayın kapsamı: kategori sayısı', () => {
  it('Kıbrıs kategorilerinin tamamı gönderi ve hikâye için kaydedilir', () => {
    expect(KIBRIS_IDS.length).toBeGreaterThan(40)
    const p = parsePublishScope(raw({ categoryIds: KIBRIS_IDS, storyAllCategories: false, storyCategoryIds: KIBRIS_IDS }), ['post', 'story'])
    expect(p.ok && p.value.categoryIds).toEqual(KIBRIS_IDS)
    expect(p.ok && p.value.storyCategoryIds).toEqual(KIBRIS_IDS)
  })

  it('sitedeki bütün kategoriler tek tek seçilse de hiçbiri düşmez', () => {
    expect(SCOPE_CATEGORIES_MAX).toBeGreaterThanOrEqual(ALL_IDS.length)
    const p = parsePublishScope(raw({ categoryIds: ALL_IDS }), ['post', 'story'])
    expect(p.ok && p.value.categoryIds).toEqual(ALL_IDS)
  })

  it('kaydedilip okunan kapsamda son eklenen kategorinin haberi paylaşılabilir', () => {
    const p = parsePublishScope(raw({ categoryIds: KIBRIS_IDS }), ['post', 'story'])
    const scope = readPublishScope({ ownership: central, publishScope: p.ok ? { ...p.value, updatedAt: 1, updatedBy: 'x' } : null }, ['post', 'story'])
    for (const id of KIBRIS_IDS) expect(newsScopeProblemFor(scope, newsFactsFrom('n', { categoryId: id }), 'post'), id).toBeNull()
  })

  it('sınır aşılırsa liste kısaltılmaz, açık hata döner', () => {
    const many = Array.from({ length: SCOPE_CATEGORIES_MAX + 1 }, (_, i) => `kategori-${i}`)
    expect(parsePublishScope(raw({ categoryIds: many }), ['post', 'story'])).toMatchObject({ ok: false, field: 'categoryIds' })
    expect(parsePublishScope(raw({ storyAllCategories: false, storyCategoryIds: many }), ['post', 'story'])).toMatchObject({ ok: false, field: 'storyCategoryIds' })
  })
})
