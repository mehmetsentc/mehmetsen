import { describe, expect, it } from 'vitest'
import { categoryVoiceChain, fixedCategoryVoice } from './categoryVoice'

describe('kategori sesi', () => {
  it('arama zinciri: kendi → bölge kökü → konu → üst konu', () => {
    expect(categoryVoiceChain('yerel-futbol')).toEqual(['yerel-futbol', 'yerel-haber', 'futbol', 'spor'])
    expect(categoryVoiceChain('kibris-finans')).toEqual(['kibris-finans', 'kibris-haberleri', 'finans-piyasa', 'ekonomi'])
    expect(categoryVoiceChain('futbol')).toEqual(['futbol', 'spor'])
    expect(categoryVoiceChain('yerel-haber')).toEqual(['yerel-haber'])
    expect(categoryVoiceChain('')).toEqual([])
  })
  it('ilk atanmış ses kazanır; geçersiz ses atlanır', () => {
    const map = { spor: 'tr-TR-Wavenet-E', 'yerel-haber': 'tr-TR-Chirp3-HD-Charon', futbol: 'bozuk' }
    expect(fixedCategoryVoice('futbol', map)).toEqual({ voice: 'tr-TR-Wavenet-E', from: 'spor' })
    expect(fixedCategoryVoice('yerel-futbol', map)).toEqual({ voice: 'tr-TR-Chirp3-HD-Charon', from: 'yerel-haber' })
    expect(fixedCategoryVoice('siyaset', map)).toBeNull()
    expect(fixedCategoryVoice('spor', null)).toBeNull()
  })
})

import { categorySampleText } from './categorySample'
describe('kategori örnek cümlesi', () => {
  it('her kategoriye iki cümlelik, kısa örnek', () => {
    for (const id of ['spor', 'futbol', 'yerel-asayis', 'ekonomi', 'gundem', 'magazin']) {
      const t = categorySampleText(id)
      expect([...t].length).toBeLessThanOrEqual(200)
      expect(t.split(/[.!?]\s/).length).toBeGreaterThanOrEqual(2)
    }
  })
})
