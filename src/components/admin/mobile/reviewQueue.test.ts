import { afterEach, describe, expect, it, vi } from 'vitest'
import { readReviewQueue, reviewHref, reviewProgress, saveReviewQueue, type ReviewRef } from './reviewQueue'

const Q: ReviewRef[] = [{ id: 'a', source: 'news' }, { id: 'b', source: 'newsDrafts' }, { id: 'c', source: 'newsQueue' }]

describe('hızlı inceleme sırası', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('karışık türdeki listede sayaç ve sıradaki haber listeyle aynıdır', () => {
    expect(reviewProgress(Q, 'a', 'news')).toEqual({ current: 1, total: 3, next: Q[1] })
    expect(reviewProgress(Q, 'c', 'newsQueue')).toEqual({ current: 3, total: 3, next: null })
  })

  it('listede olmayan haberde sayaç yok; aynı kimlik başka türdeyse eşleşmez', () => {
    expect(reviewProgress(Q, 'x', 'news')).toBeNull()
    expect(reviewProgress(Q, 'a', 'newsDrafts')).toBeNull()
  })

  it('sıradaki haber kendi türüyle açılır', () => {
    expect(reviewHref(Q[2], true)).toBe('/admin/approvals/c?source=newsQueue&mode=rapid')
  })

  it('saklanır ve okunur; bozuk kayıt ya da kapalı saklama boş sıra verir', () => {
    const m = new Map<string, string>()
    vi.stubGlobal('window', { sessionStorage: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } })
    saveReviewQueue(Q)
    expect(readReviewQueue()).toEqual(Q)
    m.forEach((_, k) => m.set(k, '{bozuk'))
    expect(readReviewQueue()).toEqual([])
    vi.stubGlobal('window', {})
    expect(() => saveReviewQueue(Q)).not.toThrow()
    expect(readReviewQueue()).toEqual([])
  })
})
