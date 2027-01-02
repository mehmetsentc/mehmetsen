import { describe, expect, it } from 'vitest'
import { customDates, MAX_CUSTOM_DAYS } from './customRange'

const T = '2027-01-02'
describe('customDates', () => {
  it('iki ucu da sayar ve yıl sınırını geçer', () => expect(customDates('2026-12-31', T, T)).toEqual(['2026-12-31', '2027-01-01', T]))
  it('tek gün geçerlidir', () => expect(customDates(T, T, T)).toEqual([T]))
  it('ters, gelecek, eksik ve bozuk aralık reddedilir', () => {
    for (const [a, b] of [[T, '2027-01-01'], [T, '2027-01-03'], [null, T], ['dün', T]] as const) expect(customDates(a, b, T)).toBeNull()
  })
  it('üst sınır', () => {
    expect(customDates('2026-10-03', T, T)).toHaveLength(MAX_CUSTOM_DAYS)
    expect(customDates('2026-10-02', T, T)).toBeNull()
  })
})
