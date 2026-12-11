import { describe, expect, it } from 'vitest'
import { BATCH_MODIFY_MAX, bulkChange, bulkFailureText, chunkIds, runLimited } from './bulk'

describe('chunkIds', () => {
  it('splits into batchModify-sized parts', () => {
    const ids = Array.from({ length: 2501 }, (_, i) => `m${i}`)
    const parts = chunkIds(ids)
    expect(parts.map((p) => p.length)).toEqual([BATCH_MODIFY_MAX, BATCH_MODIFY_MAX, 501])
    expect(parts.flat()).toEqual(ids)
  })
  it('returns no parts for empty input', () => {
    expect(chunkIds([])).toEqual([])
  })
})

describe('bulkChange', () => {
  it('maps actions to label changes; trash uses messages.trash', () => {
    expect(bulkChange('trash')).toBeNull()
    expect(bulkChange('archive')).toEqual({ removeLabelIds: ['INBOX'] })
    expect(bulkChange('read')).toEqual({ removeLabelIds: ['UNREAD'] })
    expect(bulkChange('unread')).toEqual({ addLabelIds: ['UNREAD'] })
    expect(bulkChange('move', 'Label_9')).toEqual({ addLabelIds: ['Label_9'], removeLabelIds: ['INBOX'] })
  })
})

describe('runLimited', () => {
  it('keeps order, respects the limit and isolates failures', async () => {
    let active = 0
    let peak = 0
    const results = await runLimited([1, 2, 3, 4, 5], 2, async (n) => {
      active++
      peak = Math.max(peak, active)
      await new Promise((r) => setTimeout(r, 5))
      active--
      if (n === 3) throw new Error('boom')
      return n * 10
    })
    expect(peak).toBeLessThanOrEqual(2)
    expect(results.map((r) => (r.status === 'fulfilled' ? r.value : 'x'))).toEqual([10, 20, 'x', 40, 50])
  })
})

describe('bulkFailureText', () => {
  it('reports full success', () => {
    expect(bulkFailureText(3, 0)).toBe('3 mail işlendi.')
  })
  it('explains a total failure with the reason', () => {
    expect(bulkFailureText(3, 3, 'INSUFFICIENT_SCOPE')).toContain('Yeniden bağla')
  })
  it('reports partial success with count and reason', () => {
    const t = bulkFailureText(10, 4, 'RATE_LIMITED')
    expect(t).toContain('6 mail işlendi')
    expect(t).toContain('4 mail işlenemedi')
    expect(t).toContain('istek sınırına')
  })
})
