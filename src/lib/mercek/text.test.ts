import { describe, expect, it } from 'vitest'
import { bestMatch, shortTitle } from './text'

describe('sahneye alıntı seçimi', () => {
  const quotes = ['sözleşme bedeli 480 milyon lira olarak açıklandı', 'iş artışının yüzde yirmi sınırını aştığı']
  it('anlatılan cümleye uyan alıntıyı seçer', () => {
    expect(bestMatch('Raporda iş artışının sınırı aştığı yazıyor.', quotes, (q) => q)).toBe(quotes[1])
    expect(bestMatch('Sözleşme bedeli 480 milyon lira.', quotes, (q) => q)).toBe(quotes[0])
  })
  it('ilgisiz alıntı göstermez', () => expect(bestMatch('Yağmur yarın bütün illerde sürecek.', quotes, (q) => q)).toBeUndefined())
})

describe('geçici başlık', () => {
  it('uzun soruyu sözcük ortasından kesmez', () => {
    const t = shortTitle(`${'deprem konutları '.repeat(9)}resmî ve bağımsız kaynaklarla karşılaştır`)
    expect(t.length).toBeLessThanOrEqual(160)
    expect(t).toMatch(/(deprem|konutları|resmî|ve)…$/)
    expect(shortTitle('Kısa soru?')).toBe('Kısa soru?')
  })
})
