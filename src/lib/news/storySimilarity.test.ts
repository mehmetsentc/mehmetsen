import { describe, expect, it } from 'vitest'
import { StoryIndex, titleStems } from './storySimilarity'

// Pencereyi temsil eden dolgu: kalıp sözler sık geçsin (gerçek akıştaki gibi)
const FILLER = [
  "Bursa'da uyuşturucu operasyonu: 3 şüpheli tutuklandı", "Konya'da iki otomobil çarpıştı: 4 yaralı", "Samsun'da kaçakçılık operasyonu: 2 şüpheli gözaltına alındı",
  "Kayseri'de otomobil devrildi: 1 yaralı", "Ankara'da yasa dışı bahis operasyonu: 20 şüpheli tutuklandı", "İzmir'de dolandırıcılık: 5 şüpheli gözaltında",
  "Van'da trafik kazası: 2 yaralı", "Adana'da hırsızlık şüphelisi tutuklandı", "Hatay'da iki araç çarpıştı: 3 yaralı", "Denizli merkezli operasyonda 7 kişi tutuklandı",
  'Dolar güne yükselişle başladı', 'Altın fiyatları düştü', 'Borsa günü yükselişle kapattı', 'Meteoroloji uyardı: sağanak bekleniyor',
]
function idx(extra: string[]) {
  return new StoryIndex([...FILLER, ...FILLER, ...extra].map((t) => ({ stems: titleStems(t) })))
}

describe('aynı haber benzerliği', () => {
  it('farklı kaynakların aynı olay başlıkları eşleşir', () => {
    const pairs: Array<[string, string]> = [
      ["İmamoğlu'nun Belçika diplomasına sahtecilik soruşturması", "Ankara'da İmamoğlu'na Belçika diploması soruşturması"],
      ["Konaklama vergisi 2027'de de yüzde 1 uygulanacak", "Konaklama vergisinde yüzde 1 indirimi 2027 sonuna uzatıldı"],
      ["Trabzonspor Göztepe'yi 1-0 yendi, 8. galibiyetle lider", "Ajansspor | Trabzonspor Göztepe'yi 1-0 yendi, üst üste 8. galibiyetini aldı"],
      ["Karlıova'da otomobil bariyerlere çarptı: 2 kişi hayatını kaybetti, 3 yaralı", "Karlıova'da otomobil bariyerlere çarptı: 2 kişi hayatını kaybetti"],
    ]
    const I = idx(pairs.flat())
    for (const [a, b] of pairs) expect(I.same(titleStems(a), titleStems(b)), `${a} ~ ${b}`).toBe(true)
  })
  it('yalnız kalıp sözler ortaksa eşleşmez', () => {
    const a = "Bursa'da uyuşturucu operasyonu: 3 şüpheli tutuklandı"
    const b = "Kırklareli'nde uyuşturucu operasyonu: 3 şüpheli tutuklandı"
    const c = "Seydişehir'de iki otomobil çarpıştı: Aynı aileden 4 kişi yaralandı"
    const d = "Elazığ'da işçi minibüsü otomobille çarpıştı: 7 yaralı"
    const I = idx([a, b, c, d])
    expect(I.same(titleStems(a), titleStems(b))).toBe(false)
    expect(I.same(titleStems(c), titleStems(d))).toBe(false)
  })
})
