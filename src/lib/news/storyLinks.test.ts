import { describe, expect, it } from 'vitest'
import { buildStoryTimeline, followUpHistoryBlock, mergeStoryLinks, parseStoryLinks, storyHistoryOf } from './storyLinks'
import { followUpFieldsOf } from '@/services/newsDraftService'
import { directorPrompt } from '@/lib/reels/director'

const D = (s: string) => Date.parse(s)

describe('olayın gelişmeleri', () => {
  it('bozuk satırları atar, tekrarı birleştirir', () => {
    const l = parseStoryLinks([{ id: 'a', title: 'Kaza' , publishedAt: D('2026-10-20') }, { id: 'a', title: 'x' }, { title: 'idsiz' }, null])
    expect(l).toHaveLength(1)
    const m = mergeStoryLinks(l, [{ id: 'b', title: 'Tutuklama', publishedAt: D('2026-10-22') }, { id: 'a', title: 'Kaza', publishedAt: D('2026-10-20') }])
    expect(m.map((x) => x.id)).toEqual(['b', 'a'])
  })

  it('zaman çizelgesi: önceki, bu haber, yeni gelişme sırası', () => {
    const t = buildStoryTimeline(
      { id: 'c', title: 'Bilirkişi raporu', publishedAt: D('2026-10-25') },
      [{ id: 'a', title: 'Kaza', publishedAt: D('2026-10-20'), slug: 'kaza' }],
      [{ id: 'd', title: 'Dava açıldı', publishedAt: D('2026-11-02'), slug: 'dava' }],
    )
    expect(t.map((x) => `${x.kind}:${x.id}`)).toEqual(['earlier:a', 'current:c', 'later:d'])
    expect(buildStoryTimeline({ id: 'c', title: 'x' }, [], [])).toEqual([])
  })

  it('geçmiş bloğu: eski haber tarihiyle, tekrar yasağıyla', () => {
    const b = followUpHistoryBlock([{ id: 'a', title: 'Çanakkale\'de kaza: 2 yaralı', publishedAt: D('2026-10-20T10:00:00Z') }], D('2026-10-25'))
    expect(b).toContain('YENİ GELİŞMESİDİR')
    expect(b).toContain('20 Ekim 2026')
    expect(b).toContain('YALNIZCA YENİ GELİŞMEYİ')
    expect(storyHistoryOf({ title: 'gelişme değil' })).toBe('')
  })

  it('taslaktan yayına gelişme alanları taşınır', () => {
    expect(followUpFieldsOf({ title: 'x' })).toEqual({})
    const f = followUpFieldsOf({ isFollowUp: true, followUpOf: ['a', ''], relatedNews: [{ id: 'a', title: 'Kaza' }] })
    expect(f.followUpOf).toEqual(['a'])
    expect(f.relatedNews).toHaveLength(1)
  })

  it('Reels seslendirme istemi olayın geçmişini içerir', () => {
    const p = directorPrompt(
      { title: 'Sürücü tutuklandı', summary: 'Kazaya karışan sürücü tutuklandı.', categoryId: 'gundem', categoryLabel: 'Gündem', history: storyHistoryOf({ relatedNews: [{ id: 'a', title: 'Kaza: 2 yaralı', publishedAt: D('2026-10-20') }] }) },
      { id: 'p', name: 'Ada', title: 'Spiker', writingStyle: 'sade' } as never,
      false,
    )
    expect(p.user).toContain('OLAYIN GEÇMİŞİ')
    expect(p.user).toContain('Kaza: 2 yaralı')
  })
})
