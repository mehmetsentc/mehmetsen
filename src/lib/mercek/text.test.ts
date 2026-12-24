import { describe, expect, it } from 'vitest'
import { bestMatch } from './text'

describe('sahneye alıntı seçimi', () => {
  const quotes = ['sözleşme bedeli 480 milyon lira olarak açıklandı', 'iş artışının yüzde yirmi sınırını aştığı']
  it('anlatılan cümleye uyan alıntıyı seçer', () => {
    expect(bestMatch('Raporda iş artışının sınırı aştığı yazıyor.', quotes, (q) => q)).toBe(quotes[1])
    expect(bestMatch('Sözleşme bedeli 480 milyon lira.', quotes, (q) => q)).toBe(quotes[0])
  })
  it('ilgisiz alıntı göstermez', () => expect(bestMatch('Yağmur yarın bütün illerde sürecek.', quotes, (q) => q)).toBeUndefined())
})
