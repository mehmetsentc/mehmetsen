import { describe, expect, it } from 'vitest'
import { failureReasonOf, trackedFrom } from './jobTracker'

const shareSkipped = JSON.stringify({
  result: { ok: false, newsId: 'abc123def', skipped: true, reason: 'Haber yayında değil' },
  platform: 'youtube',
  accountId: 'youtube_x',
  format: 'reel',
})

describe('reddedilen işin gerçek nedeni (Görev Merkezi)', () => {
  it('paylaşım 409 sonucundaki nedeni gösterir, «yayında değil» için yol gösterir', () => {
    const t = trackedFrom('share_abc123def_youtube-x_reel', { status: 'done', startedAt: 1, httpStatus: 409, resultJson: shareSkipped }, 2, 60_000)
    expect(t?.status).toBe('failed')
    expect(t?.error).toBe('Haber yayında değil (kaldırılmış ya da taslak) — haberi yayına alıp yeniden paylaşın')
  })

  it('platform hatasını ve diğer nedenleri olduğu gibi alır', () => {
    const platform = JSON.stringify({ result: { ok: false, reel: { attempted: true, instagram: { success: false, error: 'video işlenmedi (zaman aşımı)' } } } })
    expect(failureReasonOf(platform)).toBe('video işlenmedi (zaman aşımı)')
    expect(failureReasonOf(JSON.stringify({ result: { skipped: true, reason: 'Reels videosu üretilemedi: x' } }))).toBe('Reels videosu üretilemedi: x')
  })

  it('neden yoksa ya da JSON bozuksa genel metne düşer; iş hatası önceliklidir', () => {
    expect(failureReasonOf(null)).toBeNull()
    expect(failureReasonOf('{bozuk')).toBeNull()
    expect(failureReasonOf(JSON.stringify({ result: { ok: false } }))).toBeNull()
    expect(trackedFrom('share_a_b_reel', { status: 'done', startedAt: 1, httpStatus: 502, resultJson: '{}' }, 2, 60_000)?.error).toBe('İş başarısız')
    expect(trackedFrom('share_a_b_reel', { status: 'failed', startedAt: 1, error: 'özgün hata', resultJson: shareSkipped }, 2, 60_000)?.error).toBe('özgün hata')
  })
})
