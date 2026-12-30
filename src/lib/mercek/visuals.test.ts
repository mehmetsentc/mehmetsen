import { describe, expect, it } from 'vitest'
import { mapView, parseAmount, specProblem, spokenNumbers } from './visuals'

const file = 'İhale bedeli 18,5 milyon TL idi, Mart 2025’te 27 milyon TL oldu. 1.250 kişi etkilendi; oran %40.'
describe('hazırlanan görseller', () => {
  it('Türkçe tutarı okur', () => {
    expect(parseAmount('18,5 milyon TL')).toEqual({ n: 18_500_000, unit: 'tl' })
    expect(parseAmount('1.250 kişi')).toEqual({ n: 1250, unit: 'kişi' })
    expect(parseAmount('%40')).toEqual({ n: 40, unit: 'yuzde' })
    expect(parseAmount('1.250.000')?.n).toBe(1_250_000)
    expect(parseAmount('10-20 kişi')).toBeNull()
    expect(parseAmount('çok')).toBeNull()
  })
  it('malzemede olmayan sayı çizilmez', () => {
    const chart = (a: string, b: string, title = 'Bedel') => specProblem({ type: 'CHART', title, bars: [{ label: 'İhale', value: a }, { label: 'Bugün', value: b }] }, file)
    expect(chart('18,5 milyon TL', '27 milyon TL')).toBeNull()
    expect(chart('18,5 milyon TL', '31 milyon TL')).toContain('31')
    expect(chart('18,5 milyon TL', '27 milyon TL', '2019 bedeli')).toContain('2019')
    expect(chart('18,5 milyon TL', '1.250 kişi')).toContain('birimi')
  })
  it('zaman çizgisindeki tarih malzemede birebir geçer', () => {
    const line = (date: string) => specProblem({ type: 'TIMELINE', title: 'Süreç', events: [{ date: 'Mart 2025', title: 'Bedel arttı' }, { date, title: 'İhale' }] }, `${file} Ocak ayında duyuruldu.`)
    expect(line('Ocak')).toBeNull()
    expect(line('Nisan 2025')).toContain('Nisan 2025')
  })
  it('harita penceresi ili ortalar ve oranı korur', () => {
    const [x, y, w, h] = mapView(['istanbul'], 16 / 9)
    expect(w / h).toBeCloseTo(16 / 9)
    expect(w).toBeLessThan(400)
    const [, , whole] = mapView(['istanbul', 'ankara', 'izmir', 'adana'], 16 / 9)
    expect(whole).toBeGreaterThan(1000)
    expect(x + w / 2).toBeLessThan(400)
    expect(y).toBeLessThan(100)
  })
})

describe('yazıyla geçen sayılar', () => {
  it('seslendirme metnindeki tarih ve sayıları rakama çevirir', () => {
    const n = (s: string) => spokenNumbers(s)
    expect(n('Sekiz Mayıs iki bin yirmi altıda beraat etti.')).toEqual(['8', '2026'])
    expect(n('On üç Temmuz iki bin yirmi beş')).toEqual(['13', '2025'])
    expect(n('iki yüz elli kişi, yüz on iki dosya')).toEqual(['250', '112'])
    expect(n('üç yıldan on iki yıla kadar')).toEqual(['3', '12'])
    expect(n('iki buçuk ay')).toEqual(['2,5'])
    expect(n('yirmi üçüncü madde, on birinci ay')).toEqual(['23', '11'])
    expect(n('Onun yüzü biri için bine döndü')).toEqual([])
  })
  it('yazı kartında yalnız malzemedeki sayı durur', () => {
    const say = (line: string) => specProblem({ type: 'WORDS', lines: [line] }, 'Sekiz Mayıs’ta beraat etti.')
    expect(say('8 Mayıs: Beraat')).toBeNull()
    expect(say('9 Mayıs: Beraat')).toContain('9')
  })
})
