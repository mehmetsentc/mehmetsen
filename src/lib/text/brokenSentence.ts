/**
 * Seslendirmede kulağa bozuk gelen iki cümle (25 Ara 2026, Erva haberi):
 *  - öznesi düşmüş yer cümlesi: «Fethiye ilçesinde, … bir evde yaşandı.» → «Olay, Fethiye ilçesinde, … bir evde yaşandı.»
 *  - aynı şeyi iki kez söyleyen kalıp: «Değerlendirmeye göre … değerlendiriliyor.» → «… değerlendiriliyor.»
 * Emin olunmayan cümleye dokunulmaz.
 */
import { maskInnerDots, unmaskDots } from './sentenceDots'

const lower = (s: string) => s.toLocaleLowerCase('tr-TR')
const HAPPENED = /^(.+?),?\s+(?:meydana\s+geldi|yaşandı)[.!]$/u
/** Yer ve zaman öbeğinde geçebilen küçük harfli sözcükler; başka bir sözcük varsa özne olabilir */
const PLACE_OR_TIME = /^(?:ilçe|mahalle|köy|belde|mevki|sokak|sokağ|cadde|bulvar|yol|karayol|otoyol|kavşa|site|apartman|bina|ev|daire|kat|iş|yer|semt|bölge|merkez|kent|şehir|şehr|il|okul|park|liman|sahil|bağlı|bulunan|ait|yakın|civar|çevre|dün|bugün|önceki|gün|akşam|sabah|gece|öğle|saat|sıra|sular|geçen|hafta|ay|yıl|bir|ve|ile)\p{L}*$/u
const PLACE_END = /(?:['’]?[dt][ae]|n[dt]a|nde|sıralarında|sularında|akşam|sabah|gece|gün)$/u
/** Ekli yer adı: «Muğla'nın …», «Fethiye'de …». «Olay dün …», «Kaza Kepez'de …» öznelidir, uymaz */
const OPENS_WITH_PLACE = /^\p{Lu}[\p{L}-]*['’](?:n?[ıiuü]n|n?[dt][ae](?:ki)?)(?!\p{L})/u

function lacksSubject(sentence: string): boolean {
  const m = HAPPENED.exec(sentence)
  if (!m || !OPENS_WITH_PLACE.test(m[1]!) || !PLACE_END.test(m[1]!)) return false
  return m[1]!.split(/[\s,]+/).filter(Boolean).every((w) => /^[\p{Lu}\d]/u.test(w) || PLACE_OR_TIME.test(lower(w)))
}

const TWICE: [RegExp, RegExp][] = [
  [/değerlendirme(?:ye|lere)/u, /değerlendiril(?:iyor|di|mekte)/u],
  [/iddia(?:ya|lara)/u, /(?:iddia\s+(?:edildi|ediliyor)|(?:öne|ileri)\s+sürül(?:dü|üyor))/u],
  [/tahmin(?:e|lere)/u, /tahmin\s+(?:ediliyor|edildi)/u],
  [/bilgi(?:ye|lere)/u, /öğrenildi/u],
]
/** Yalnız kaynağı belirsiz genel kalıp; «Bakanlığın değerlendirmesine göre» söyleyeni taşır, kalır. */
const LEAD = /^((?:(?:olayla\s+ilgili|olaya\s+ilişkin|konuyla\s+ilgili)\s+)?(?:(?:yapılan|ilk|edinilen|alınan|ortaya\s+atılan)\s+)*\p{L}+)\s+göre,?\s+/iu

function saysTwice(sentence: string): string {
  const m = LEAD.exec(sentence)
  if (!m) return sentence
  const head = lower(m[1]!).split(/\s+/).pop()!
  const pair = TWICE.find(([a]) => new RegExp(`^(?:${a.source})$`, 'u').test(head))
  if (!pair || !new RegExp(`${pair[1].source}[.!]$`, 'u').test(lower(sentence))) return sentence
  const rest = sentence.slice(m[0].length)
  return rest.charAt(0).toLocaleUpperCase('tr-TR') + rest.slice(1)
}

export function mendSentences(text: string): string {
  let k = -1
  return unmaskDots(maskInnerDots(text).replace(/[^.!?]+[.!?]+(?=\s|$)/g, (raw) => {
    k++
    const lead = /^\s*/.exec(raw)![0]
    const s = saysTwice(unmaskDots(raw.slice(lead.length)))
    // İlk cümlede «Olay» neyi gösterdiği belli olmadığı için eklenmez
    return maskInnerDots(lead + (k > 0 && lacksSubject(s) ? `Olay, ${s}` : s))
  }))
}
