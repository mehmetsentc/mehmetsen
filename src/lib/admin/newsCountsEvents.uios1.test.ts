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
