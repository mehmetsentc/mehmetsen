import { describe, expect, it } from 'vitest'
import { emphasisWordIndex, feedNewsStyle } from './feedNewsStyle'

describe('feedNewsStyle', () => {
  it('Reels kuralıyla aynı', () => {
    expect(feedNewsStyle('Spor')).toBe('vurgu')
    expect(feedNewsStyle('yerel-futbol')).toBe('vurgu')
    expect(feedNewsStyle('Magazin')).toBe('vurgu')
    expect(feedNewsStyle('Siyaset')).toBe('gazete')
    expect(feedNewsStyle('Sağlık')).toBe('gazete')
    expect(feedNewsStyle('ekonomi')).toBe('gazete')
    expect(feedNewsStyle('Gündem')).toBe('akis')
    expect(feedNewsStyle('Spor', true)).toBe('sondakika')
  })
  it('vurgu kelimesi: sayı önce, sonra uzun kelime', () => {
    expect(emphasisWordIndex('Konyaspor deplasmanda 3-0 kazandı'.split(' '))).toBe(2)
    expect(emphasisWordIndex('Fenerbahçe derbide güldü'.split(' '))).toBe(0)
  })
})
