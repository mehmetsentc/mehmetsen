import { describe, expect, it } from 'vitest'
import { relatedNewsUpdate, removedLinks, sanitizeRelatedNews, storyLinkFromPost } from './relatedNews'
import { storyHistoryOf } from './storyLinks'

describe('OLAYIN ÖNCEKİ HABERLERİ — elle iliştirme (10 Ara 2026)', () => {
  it('temizler: kendisi, tekrar, başlıksız, geçersiz id ve fazlası atılır', () => {
    const raw = [
      { id: 'a', title: 'A', slug: 'a-s', publishedAt: 1_700_000_000_000 },
      { id: 'a', title: 'A tekrar' },
      { id: 'self', title: 'Kendisi' },
      { id: 'b/c', title: 'yol' },
      { id: 'd', title: '' },
      ...Array.from({ length: 8 }, (_, i) => ({ id: `n${i}`, title: `N${i}` })),
    ]
    const out = sanitizeRelatedNews(raw, 'self')
    expect(out.map((r) => r.id)).toEqual(['a', 'n0', 'n1', 'n2', 'n3'])
    expect(out[0]).toMatchObject({ slug: 'a-s', publishedAt: 1_700_000_000_000 })
    expect(sanitizeRelatedNews('x')).toEqual([])
  })
  it('kayıt alanları: relatedNews + followUpOf; AI ve Reels aynı listeden geçmişi okur', () => {
    const l = storyLinkFromPost({ id: 'k1', title: 'Kazada sürücü yaralandı', slug: 'kaza', publishedAt: '2026-12-01T10:00:00Z', spot: 'Otomobil devrildi.' })
    const u = relatedNewsUpdate([l])
    expect(u.followUpOf).toEqual(['k1'])
    expect(u.relatedNews[0]).toMatchObject({ id: 'k1', slug: 'kaza', summary: 'Otomobil devrildi.' })
    const hist = storyHistoryOf({ relatedNews: u.relatedNews }, Date.parse('2026-12-10T10:00:00Z'))
    expect(hist).toContain('OLAYIN GEÇMİŞİ')
    expect(hist).toContain('Kazada sürücü yaralandı')
    expect(relatedNewsUpdate([])).toEqual({ relatedNews: [], followUpOf: [] })
  })
  it('çıkarılan bağlantılar bulunur (eski haberdeki «yeni gelişme» silinsin)', () => {
    expect(removedLinks([{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }], [storyLinkFromPost({ id: 'b', title: 'B' })])).toEqual(['a'])
    expect(removedLinks(undefined, [])).toEqual([])
  })
})
