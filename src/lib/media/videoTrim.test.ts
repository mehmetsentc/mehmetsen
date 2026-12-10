import { describe, expect, it } from 'vitest'
import { formatClock, parseClock, sanitizeVideoTrim, trimKey, videoTrimArgs } from './videoTrim'

describe('haber videosu kırpma', () => {
  it('geçerli aralık saklanır; boş / ters / çok kısa olan kırpma sayılmaz', () => {
    expect(sanitizeVideoTrim({ startMs: 5000, endMs: 20000 })).toEqual({ startMs: 5000, endMs: 20000 })
    expect(sanitizeVideoTrim({ startMs: 3000, endMs: null })).toEqual({ startMs: 3000, endMs: null })
    expect(sanitizeVideoTrim({ startMs: 0, endMs: null })).toBeNull()
    expect(sanitizeVideoTrim({ startMs: 9000, endMs: 8000 })).toBeNull()
    expect(sanitizeVideoTrim({ startMs: 1000, endMs: 2500 })).toBeNull()
    expect(sanitizeVideoTrim({ startMs: -1, endMs: 'x' })).toBeNull()
    expect(sanitizeVideoTrim(null)).toBeNull()
  })
  it('saat biçimi', () => {
    expect(parseClock('1:05.5')).toBe(65500)
    expect(parseClock('12')).toBe(12000)
    expect(parseClock('0:07,2')).toBe(7200)
    expect(parseClock('abc')).toBeNull()
    expect(formatClock(65500)).toBe('1:05.5')
  })
  it('ffmpeg: başlangıçtan atlar, süre kadar keser', () => {
    const a = videoTrimArgs('in.mp4', 'out.mp4', { startMs: 5000, endMs: 20000 })
    expect(a.slice(a.indexOf('-ss'), a.indexOf('-ss') + 2)).toEqual(['-ss', '5.000'])
    expect(a.slice(a.indexOf('-t'), a.indexOf('-t') + 2)).toEqual(['-t', '15.000'])
    expect(videoTrimArgs('in.mp4', 'out.mp4', { startMs: 5000, endMs: null })).not.toContain('-t')
    expect(trimKey(null)).toBe('')
    expect(trimKey({ startMs: 5000, endMs: 20000 })).toBe('5000-20000')
  })
})
