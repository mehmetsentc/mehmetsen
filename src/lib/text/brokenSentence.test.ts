import { describe, expect, it } from 'vitest'
import { mendSentences } from './brokenSentence'
import { pruneSpokenScript } from '@/lib/reels/spokenScriptRules'

const A = 'Öğretmen evinde bulundu. '
describe('bozuk cümle onarımı', () => {
  it.each([
    ["Muğla'nın Fethiye ilçesinde, Pazaryeri Mahallesi Karapınar mevkisindeki bir evde yaşandı.", "Olay, Muğla'nın Fethiye ilçesinde, Pazaryeri Mahallesi Karapınar mevkisindeki bir evde yaşandı."],
    ["Muğla'nın Fethiye ilçesinde, 383. Sokak'ta dün akşam meydana geldi.", "Olay, Muğla'nın Fethiye ilçesinde, 383. Sokak'ta dün akşam meydana geldi."],
    ['Olayla ilgili değerlendirmeye göre bazanın üst kısmının üzerine düştüğü değerlendiriliyor.', 'Bazanın üst kısmının üzerine düştüğü değerlendiriliyor.'],
    ['İddiaya göre, sürücünün uyuduğu iddia edildi.', 'Sürücünün uyuduğu iddia edildi.'],
  ])('%s', (bad, good) => {
    expect(mendSentences(A + bad)).toBe(A + good)
    expect(pruneSpokenScript(A + bad)).toBe(A + good)
  })
  it.each([
    "Olay, Muğla'nın Fethiye ilçesinde yaşandı.",
    "Kaza, Kepez'de meydana geldi.",
    "Olay dün Yeni Mahalle Atatürk Caddesi'nde meydana geldi.",
    'Kaza Fethiye ilçesinde meydana geldi.',
    "Antalya'nın Kepez ilçesinde trafik kazası meydana geldi.",
    "İstanbul'da dün akşam yoğun trafik yaşandı.",
    "Fethiye'de bir evde patlama meydana geldi.",
    "Bakanlığın değerlendirmesine göre riskin sürdüğü değerlendiriliyor.",
    "İddiaya göre sürücü direksiyon başında uyudu.",
    "DHA'nın haberine göre olay evde yaşandı.",
  ])('dokunulmaz: %s', (s) => expect(mendSentences(A + s)).toBe(A + s))
  it('ilk cümleye özne eklenmez', () => expect(mendSentences("Fethiye'de bir evde yaşandı. Sürüyor.")).toBe("Fethiye'de bir evde yaşandı. Sürüyor."))
})
