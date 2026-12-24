/**
 * CÜMLE SONU OLMAYAN NOKTALAR (22 Ara 2026, kullanıcı incelemesi: seslendirme metni «Yargıtay 1.» diye kesildi).
 * «Yargıtay 1. Ceza Dairesi», «71. Asliye Ceza Mahkemesi», «Prof. Dr. Ali Kaya», «II. Abdülhamid»: nokta cümleyi bitirmez.
 * Cümle bölen her yer metni önce maskeler, böldükten sonra açar. Uzunluk değişmez. Saf modül.
 */
const MASK = '\uE000'
const NEXT = '(?=\\s+["“\'(]?\\p{Lu})'
/** Sayıyla biten gerçek cümle: «oran yüzde 45. Bakan…», «skor 3. Galatasaray…» */
const COUNT_BEFORE = '(?<!(?:yüzde|saat|skor|skoru|numara|numarası|toplam|toplamı|sayısı|sayı|puan|puanı|yaşı|oranı|fiyatı|en az|en fazla)\\s)'
/** Sıra sayısının ardından gelmeyecek, yeni cümle açan sözcükler */
const OPENER = '(?!\\s+["“\'(]?(?:Bu|Bunun|Buna|Bunu|Bunlar|Burada|Şu|O|Onun|Ona|Ancak|Fakat|Ama|Ayrıca|Öte|Üstelik|Böylece|Olay|Olayda|Olayın|Ekipler|Polis|Haber|Peki|Saat|Yüzde)(?!\\p{L}))'
const ORDINAL = new RegExp(`${COUNT_BEFORE}(?<=^|[\\s("“'])(\\d{1,3}|[IVX]{2,4})\\.${NEXT}${OPENER}`, 'gu')
const ABBREVIATION = new RegExp(`(?<![\\p{L}\\d])(Prof|Dr|Doç|Yrd|Öğr|Gör|Uzm|Op|Av|Sn|St|Mah|Cad|Sok|No|Alb|Yzb|Org|Korg|Tümg|Tuğg)\\.(?=\\s+["“'(]?[\\p{L}\\d])`, 'gu')

export const maskInnerDots = (text: string): string => text.replace(ORDINAL, `$1${MASK}`).replace(ABBREVIATION, `$1${MASK}`)
export const unmaskDots = (text: string): string => text.replaceAll(MASK, '.')

/**
 * Rakamlar arasındaki nokta cümleyi bitirmez: «1.200 konut», «15.03.2026», «saat 14.30», «3.5 puan».
 * Maskelenmezse cümle bölücü «1.200 konut hasar gördü.» cümlesini «200 konut hasar gördü.» diye başlatır.
 * `unmaskDots` ile açılır; uzunluk değişmez.
 */
export const maskDigitDots = (text: string): string => text.replace(/(?<=\d)\.(?=\d)/g, MASK)

/** Metin «Yargıtay 1.» gibi sıra sayısında kalmışsa true: devamı kesilmiştir. */
export const endsAtOrdinal = (text: string): boolean => new RegExp(`${COUNT_BEFORE}(?<=\\s)\\d{1,3}\\.["'”’»]?$`, 'u').test(text.trim())

/** İlk cümleler, örnek dinleme sınırına (200 karakter) sığdığı kadar. */
export function previewLead(text: string, max = 200): string {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  const head = maskInnerDots(t).slice(0, max)
  const end = Math.max(...['. ', '! ', '? '].map((x) => head.lastIndexOf(x)))
  return end > 25 ? t.slice(0, end + 1) : t.slice(0, t.slice(0, max).lastIndexOf(' '))
}
