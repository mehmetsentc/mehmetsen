import { describe, expect, it, vi } from 'vitest'
import {
  NEWS_COUNTS_CHANGED_EVENT,
  jobAffectsNewsCounts,
  notifyNewsCountsChanged,
  onNewsCountsChanged,
} from './newsCountsEvents'

describe('UI-OS-1 news counts events', () => {
  it('only approve jobs affect news counts', () => {
    expect(jobAffectsNewsCounts('approve_abc')).toBe(true)
    expect(jobAffectsNewsCounts('aiwrite_abc')).toBe(false)
    expect(jobAffectsNewsCounts('reels_1')).toBe(false)
    expect(jobAffectsNewsCounts(undefined)).toBe(false)
    expect(jobAffectsNewsCounts('')).toBe(false)
  })

  it('fires on direct counts event and on finished approve job, not on other jobs', () => {
    const target = new EventTarget()
    const cb = vi.fn()
    const off = onNewsCountsChanged(cb, target)

    notifyNewsCountsChanged(target)
    expect(cb).toHaveBeenCalledTimes(1)

    target.dispatchEvent(new CustomEvent('nahaber:job-finished', { detail: { jobId: 'approve_1' } }))
    expect(cb).toHaveBeenCalledTimes(2)

    target.dispatchEvent(new CustomEvent('nahaber:job-finished', { detail: { jobId: 'reels_1' } }))
    expect(cb).toHaveBeenCalledTimes(2)

    off()
    target.dispatchEvent(new Event(NEWS_COUNTS_CHANGED_EVENT))
    expect(cb).toHaveBeenCalledTimes(2)
  })

  it('is a no-op without a target (SSR)', () => {
    expect(() => notifyNewsCountsChanged(null)).not.toThrow()
    const off = onNewsCountsChanged(() => {}, null)
    expect(() => off()).not.toThrow()
  })
})

describe('UI-OS-1 sayaç damgası (dinleyici bağlı değilken)', () => {
  it('Dashboard kapalıyken yapılan değişiklik önbelleği eskitir', async () => {
    const m = await import('./newsCountsEvents')
    m.__resetNewsCountsChangedAt()
    expect(m.isCacheStaleForNewsCounts(1000)).toBe(false)
    m.notifyNewsCountsChanged(null, 2000)
    expect(m.isCacheStaleForNewsCounts(1000)).toBe(true)
    expect(m.isCacheStaleForNewsCounts(3000)).toBe(false)
  })
  it('yalnız approve_ işi bitince damga ilerler', async () => {
    const m = await import('./newsCountsEvents')
    m.__resetNewsCountsChangedAt()
    const t = new EventTarget()
    const off = m.trackApproveJobsForNewsCounts(t)
    t.dispatchEvent(new CustomEvent('nahaber:job-finished', { detail: { jobId: 'reel_1' } }))
    expect(m.getNewsCountsChangedAt()).toBe(0)
    t.dispatchEvent(new CustomEvent('nahaber:job-finished', { detail: { jobId: 'approve_1' } }))
    expect(m.getNewsCountsChangedAt()).toBeGreaterThan(0)
    off()
  })
})

describe('UI-OS-1 paylaşılan sayım geçersizleme', () => {
  it('değişiklikte kayıtlı invalidator, dinleyiciden önce çalışır', async () => {
    const m = await import('./newsCountsEvents')
    const order: string[] = []
    m.registerNewsCountsInvalidator(() => order.push('inv'))
    const t = new EventTarget()
    const off = m.onNewsCountsChanged(() => order.push('cb'), t)
    t.dispatchEvent(new CustomEvent('nahaber:job-finished', { detail: { jobId: 'approve_9' } }))
    expect(order.slice(-2)).toEqual(['inv', 'cb'])
    m.notifyNewsCountsChanged(t)
    expect(order.slice(-2)).toEqual(['inv', 'cb'])
    off()
  })
})
