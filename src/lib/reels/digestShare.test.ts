import { describe, expect, it } from 'vitest'
import { digestFilterOptions, digestShareProblem, digestYouTubeMeta, filterDigestAccounts } from './digestShare'
import { digestCategories, digestTargetMatch } from './digestTargets'
import { newsFactsFrom } from '@/lib/social/automation/match'
import type { AccountPublishScope } from '@/lib/social/accounts/publishScope'

const scope = (o: Partial<AccountPublishScope> = {}) => ({ geo: { kind: 'any' }, storyGeo: { kind: 'any' }, allCategories: true, categoryIds: [], storyAllCategories: true, storyCategoryIds: [], ...o }) as unknown as AccountPublishScope
const world = ['a', 'b', 'c'].map((id) => newsFactsFrom(id, { categoryId: 'dunya', status: 'published' }))
const politics = newsFactsFrom('d', { categoryId: 'siyaset', status: 'published' })
const war = [...world, politics]

describe('gelişme haberi: ilgili hesaplar', () => {
  it('kategorisi uyan ve bütün kategorilere açık hesap ilgili, başka kategorinin hesabı değil', () => {
    expect(digestTargetMatch(scope({ allCategories: false, categoryIds: ['dunya'] }), war, 'reel').relevant).toBe(true)
    expect(digestTargetMatch(scope(), war, 'reel')).toEqual({ relevant: true, categories: [] })
    expect(digestTargetMatch(scope({ allCategories: false, categoryIds: ['spor'] }), war, 'reel').relevant).toBe(false)
    // dört haberden yalnız biri siyaset
    expect(digestTargetMatch(scope({ allCategories: false, categoryIds: ['siyaset'] }), war, 'reel').relevant).toBe(false)
  })
  it('il hesabı ili olmayan haberde ilgili değil; hikâyede hikâye kapsamı okunur', () => {
    expect(digestTargetMatch(scope({ geo: { kind: 'provinces', citySlugs: ['canakkale'] } } as never), war, 'reel').relevant).toBe(false)
    expect(digestTargetMatch(scope({ allCategories: false, categoryIds: ['spor'] }), war, 'video_story').relevant).toBe(true)
  })
  it('haberler okunamazsa süzgeç uygulanmaz', () => {
    expect(digestTargetMatch(scope({ allCategories: false, categoryIds: ['spor'] }), [], 'reel').relevant).toBeNull()
  })
  it('videodaki kategoriler en çok geçenden başlar', () => {
    const c = digestCategories([politics, ...world])
    expect(c).toHaveLength(2)
    expect(c[0]).toMatch(/Dünya/)
  })
})

describe('süzgeç', () => {
  const list = [
    { accountId: '1', relevant: true, categories: [{ id: 'dunya', label: 'Dünya' }] },
    { accountId: '2', relevant: false, categories: [{ id: 'spor', label: 'Spor' }] },
    { accountId: '3', relevant: true, categories: [] },
  ]
  it('ilgili, tümü ve kategori hesapları', () => {
    const ids = (f: string) => filterDigestAccounts(list, f).map((a) => a.accountId)
    expect(ids('ilgili')).toEqual(['1', '3'])
    expect(ids('tumu')).toEqual(['1', '2', '3'])
    expect(ids('spor')).toEqual(['2'])
    expect(digestFilterOptions(list).map((o) => `${o.label} ${o.count}`)).toEqual(['İlgili hesaplar 2', 'Tüm hesaplar 3', 'Dünya 1', 'Spor 1'])
  })
  it('aynı hesabı gösteren kategoriler tek satırda birleşir', () => {
    const c = (...l: string[]) => l.map((x) => ({ id: x, label: x }))
    const o = digestFilterOptions([{ accountId: '1', relevant: true, categories: c('Spor', 'Futbol', 'Basketbol', 'Tenis', 'Güreş') }, { accountId: '2', relevant: true, categories: c('Spor') }])
    expect(o.map((x) => `${x.label} ${x.count}`)).toEqual(['Tüm hesaplar 2', 'Futbol, Basketbol, Tenis +1 1', 'Spor 2'])
  })
  it('ilgisiz hesap yoksa «İlgili hesaplar» gösterilmez', () => {
    expect(digestFilterOptions([{ accountId: '1', relevant: null }])).toEqual([{ id: 'tumu', label: 'Tüm hesaplar', count: 1 }])
  })
})

describe('YouTube', () => {
  it('3 dakikaya kadar Short, uzunu normal video; başlıkta tarih', () => {
    const d = { title: 'İran', caption: 'İran · 2 Ocak 2027\n\n10.30 · Haber', seconds: 101 }
    expect(digestYouTubeMeta(d)).toMatchObject({ title: 'İran · 2 Ocak 2027', long: false })
    expect(digestYouTubeMeta(d).description).toMatch(/#Shorts$/)
    expect(digestYouTubeMeta({ ...d, seconds: 200 })).toMatchObject({ long: true, description: d.caption })
  })
  it('YouTube reels olur, hikâye olmaz', () => {
    expect(digestShareProblem('youtube', 'reel', 101)).toBeNull()
    expect(digestShareProblem('youtube', 'video_story', 20)).toMatch(/YouTube/)
  })
})
