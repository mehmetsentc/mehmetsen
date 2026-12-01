import { describe, expect, it } from 'vitest'
import { matchesFilter, matchesQuery, parseBefore, parsePickerFilter, queryTokens, scanLimitFor } from './newsPickerQuery'

describe('newsPickerQuery', () => {
  it('Türkçe ve sırasız kelime araması', () => {
    const t = queryTokens('  İSTANBUL   yangın ')
    expect(t).toEqual(['istanbul', 'yangin'])
    expect(matchesQuery(t, ['Fabrikada yangın çıktı', 'İstanbul', 'Gündem'])).toBe(true)
    expect(matchesQuery(t, ['Fabrikada yangın çıktı', 'Ankara'])).toBe(false)
    expect(matchesQuery(queryTokens('cihanbeyli'), ["Cihanbeyli'de taşımalı eğitime"])).toBe(true)
  })
  it('süzgeçler', () => {
    const n = { hasVideo: true, mediaOk: false, featured: false, city: 'Çanakkale', citySlug: null }
    expect(matchesFilter('video', n)).toBe(true)
    expect(matchesFilter('media', n)).toBe(false)
    expect(matchesFilter('canakkale', n)).toBe(true)
    expect(parsePickerFilter('xx')).toBe('all')
    expect(parsePickerFilter('video')).toBe('video')
  })
  it('tarama sınırı ve imleç', () => {
    expect(scanLimitFor([], 'all')).toBe(40)
    expect(scanLimitFor([], 'video')).toBe(400)
    expect(scanLimitFor(['a1'], 'all')).toBe(600)
    expect(parseBefore('abc', 1000)).toBe(1000)
    expect(parseBefore('500', 1000)).toBe(500)
    expect(parseBefore('5000', 1000)).toBe(1000)
  })
})
