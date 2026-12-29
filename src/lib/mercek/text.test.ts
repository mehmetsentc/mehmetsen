import { describe, expect, it } from 'vitest'
import { bestMatch, sameQuestion, shortTitle, sourceTitle } from './text'

describe('sahneye alıntı seçimi', () => {
  const quotes = ['sözleşme bedeli 480 milyon lira olarak açıklandı', 'iş artışının yüzde yirmi sınırını aştığı']
  it('anlatılan cümleye uyan alıntıyı seçer', () => {
    expect(bestMatch('Raporda iş artışının sınırı aştığı yazıyor.', quotes, (q) => q)).toBe(quotes[1])
    expect(bestMatch('Sözleşme bedeli 480 milyon lira.', quotes, (q) => q)).toBe(quotes[0])
  })
  it('ilgisiz alıntı göstermez', () => expect(bestMatch('Yağmur yarın bütün illerde sürecek.', quotes, (q) => q)).toBeUndefined())
})

describe('kaynak adı', () => {
  it('iki kez kodlanmış kesme işareti ekrana kod olarak çıkmaz', () => {
    expect(sourceTitle(' Müdür Bayram&#8217;ın ölümünde şantaj ')).toBe('Müdür Bayram’ın ölümünde şantaj')
    expect(sourceTitle('A &amp; B')).toBe('A & B')
  })
})

describe('geçici başlık', () => {
  it('uzun soruyu sözcük ortasından kesmez', () => {
    const t = shortTitle(`${'deprem konutları '.repeat(9)}resmî ve bağımsız kaynaklarla karşılaştır`)
    expect(t.length).toBeLessThanOrEqual(160)
    expect(t).toMatch(/(deprem|konutları|resmî|ve)…$/)
    expect(shortTitle('Kısa soru?')).toBe('Kısa soru?')
  })
})

describe('yinelenen açık soru', () => {
  // İlk gerçek araştırmada (24 Ara 2026) iki kez yazılan sorular
  it.each([
    ['Aralık 2026 itibarıyla kaç konutun yapımı sürüyor, kaçı ihale aşamasında ya da başlamadı?', 'Aralık 2026 itibarıyla kaç deprem konutunun yapımı sürüyor, kaçı ihale aşamasında ya da başlamadı?'],
    ['Teslim edildiği açıklanan konutların kaçında yapı kullanma izni ve altyapı bağlantısı var, kaçında fiilen oturuluyor?', 'Teslim edildiği açıklanan konutların kaçında yapı kullanma izni, elektrik, su, doğal gaz ve ulaşım var, kaçında fiilen oturuluyor?'],
  ])('%s', (next, old) => expect(sameQuestion(next, old)).toBe(true))
  it.each([
    ['Yerinde dönüşümde başvuru, ruhsat ve tamamlanma sayıları nedir?', 'Güncel hak sahipliği başvuru, kabul ve ret sayıları nedir; kabul edilenlerin kaçı hâlâ konut bekliyor?'],
    ['Aralık 2026 itibarıyla Hatay’da kaç konutun yapımı sürüyor, kaçı başlamadı?', 'Aralık 2026 itibarıyla Adıyaman’da kaç konutun yapımı sürüyor, kaçı başlamadı?'],
    ['2025 sonunda kaç konut teslim edildi, kaçında oturuluyor?', '2024 sonunda kaç konut teslim edildi, kaçında oturuluyor?'],
    ['Bakanlık kaç konut teslim etti?', 'Bakanlık kaç iş yeri teslim etti?'],
  ])('farklı soru korunur: %s', (next, old) => expect(sameQuestion(next, old)).toBe(false))
})
