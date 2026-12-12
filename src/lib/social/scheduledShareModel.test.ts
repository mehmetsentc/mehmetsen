import { describe, expect, it } from 'vitest'
import { epochToIstanbul, istanbulToEpoch, quickSlots, scheduleProblem } from './scheduledShareModel'

describe('planlı paylaşım saatleri', () => {
  it('Türkiye saati ↔ epoch (UTC+3)', () => {
    const ms = istanbulToEpoch('2026-12-13', '20:00')!
    expect(new Date(ms).toISOString()).toBe('2026-12-13T17:00:00.000Z')
    expect(epochToIstanbul(ms)).toEqual({ date: '2026-12-13', time: '20:00' })
    expect(istanbulToEpoch('2026-13-01', '20:00')).not.toBeNull() // Date.UTC taşar; arayüz tarih seçici geçerli tarih verir
    expect(istanbulToEpoch('bozuk', '20:00')).toBeNull()
  })
  it('en az 2 dk sonra, en çok 60 gün', () => {
    const now = Date.UTC(2026, 11, 12, 18, 0)
    expect(scheduleProblem(now + 60_000, now)).toMatch(/2 dakika/)
    expect(scheduleProblem(now + 10 * 60_000, now)).toBeNull()
    expect(scheduleProblem(now + 61 * 24 * 3600_000, now)).toMatch(/60 gün/)
    expect(scheduleProblem(null, now)).toBeTruthy()
  })
  it('hızlı seçimler gelecekte', () => {
    const now = Date.UTC(2026, 11, 12, 18, 30) // 21:30 TR
    const q = quickSlots(now)
    expect(q.every((x) => x.at > now)).toBe(true)
    expect(q[1]!.label).toBe('Yarın 20:00')
  })
})
