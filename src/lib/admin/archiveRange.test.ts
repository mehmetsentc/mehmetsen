import { describe, expect, it } from 'vitest'
import { archiveRange, archiveRangeLabel, archivedSince } from './archiveRange'
import { DIFF_MAX_LINES, lineDiff } from './lineDiff'

describe('arşiv tarih aralığı', () => {
  it('etiketteki gün sayısı sorguya giren sınırla aynıdır', () => {
    const now = 200 * 86_400_000
    expect(archiveRangeLabel('90')).toBe('Son 90 gün')
    expect(archivedSince('90', now)).toBe(110 * 86_400_000)
    expect(archivedSince('tum', now)).toBeNull()
  })
  it('bilinmeyen değer tüm arşivdir', () => {
    expect(archiveRange('365')).toBe('tum')
    expect(archiveRange(null)).toBe('tum')
  })
})

describe('satır farkı', () => {
  it('eklenen ve çıkan satırları işaretler', () => {
    expect(lineDiff('bir\niki\nüç', 'bir\n2\nüç\ndört')).toEqual([
      { kind: 'same', text: 'bir' },
      { kind: 'del', text: 'iki' },
      { kind: 'add', text: '2' },
      { kind: 'same', text: 'üç' },
      { kind: 'add', text: 'dört' },
    ])
  })
  it('aynı metinde fark yok, çok uzun metinde null', () => {
    expect(lineDiff('a\nb', 'a\nb')!.every((l) => l.kind === 'same')).toBe(true)
    expect(lineDiff('x\n'.repeat(DIFF_MAX_LINES + 1), 'x')).toBeNull()
  })
})
