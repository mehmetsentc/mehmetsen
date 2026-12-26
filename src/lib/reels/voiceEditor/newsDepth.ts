/**
 * HABER BİLGİ PUANI (26 Ara 2026, canlı Kayseri Şehir Hastanesi haberi): kaynağı iki cümle olan haberden 13 saniyelik
 * boş bir seslendirme çıkıyor, ekran ise «10 denetim uygun» diyordu. Kullanıcı kararı: «haber puanı düşükse düşük puan
 * versin, ben araştırıp ekleme yapayım». Puan metnin güzelliğini değil, haberin taşıdığı BİLGİYİ ölçer.
 * Saf modül, yapay zekâ çağrısı yok; ekran ve sunucu aynı sonucu görür.
 */
export type NewsDepth = {
  /** 0-100 */
  score: number
  level: 'dusuk' | 'orta' | 'iyi'
  /** Yinelenmeyen bilgi (karakter) */
  chars: number
  /** Haberde bulunmayan bilgi türleri */
  missing: string[]
}
export type DepthInput = { title: string; summary?: string; body?: string; facts?: string; notes?: string }

/** Bu kadar yinelenmeyen bilgi 45-60 saniyelik metne yeter; altındaki haber diğer kaynaklarla desteklenir. */
export const DEPTH_FULL = 900

const lower = (s: string) => s.toLocaleLowerCase('tr-TR')

/** Metindeki yeni bilgi miktarı: aynı olayı yineleyen cümle, yeni sözcüğü oranında sayılır. */
export function freshChars(text: string): number {
  const seen = new Set<string>()
  let total = 0
  for (const sentence of text.split(/(?<=[.!?…])\s+|\n+/u)) {
    const s = sentence.trim()
    const words = (lower(s).match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 2 || /\d/.test(w)).map((w) => w.slice(0, 5))
    if (!words.length) continue
    const fresh = words.filter((w) => !seen.has(w)).length / words.length
    words.forEach((w) => seen.add(w))
    // sözcüklerin yarısı ortak olabilir (kişi, yer, bağlaç); yeni bilgi yine tam sayılır
    total += s.length * Math.min(1, fresh * 1.6)
  }
  return Math.round(total)
}

const INSTITUTION = /(?:hastane|belediye|bakanlı|valili|üniversite|müdürlü|başkanlı|mahkeme|savcılı|emniyet|jandarma|okul|lise|mahalle|cadde|ilçe|kulüb|spor|derne|sendika|parti|meclis|kurum|şehir|devlet|merkez)/u
/** «Esra Özkan», «V.Ö.», «Eda A.», «30 yaşındaki» */
function hasPerson(text: string): boolean {
  if (/\d{1,3} yaşında/u.test(text) || /(?<!\p{L})\p{Lu}\.\s?\p{Lu}\./u.test(text) || /(?<!\p{L})\p{Lu}\p{Ll}+ \p{Lu}\.(?!\p{L})/u.test(text)) return true
  return [...text.matchAll(/(?<=[\p{Ll},]\s)(\p{Lu}\p{Ll}{2,}) (\p{Lu}\p{Ll}{2,})/gu)].some((m) => !INSTITUTION.test(lower(m[0])))
}
const PLACE = /mahalle|cadde|sokağı|sokak|bulvar|ilçesi|köyü|mevki|meydan|karayolu|otoyol|hastanesi|stad|adliye|havaliman|['’](?:n?[dt][ae])(?!\p{L})/iu
const TIME = /(?<!\p{L})(?:dün|bugün|yarın|sabah|akşam|gece|öğle\p{L}*|saat|pazartesi|salı|çarşamba|perşembe|cuma|cumartesi|pazar|ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık|hafta|geçtiğimiz)(?!\p{L})/iu
const STATEMENT = /açıkla|dedi|söyledi|ifade etti|belirtti|konuştu|vurgula|duyurdu|bildirdi|kaydetti|aktardı|uyardı|karar(?:ı|ını)? ver|["“][^"”]{15,}/iu

export function newsDepth(i: DepthInput): NewsDepth {
  const text = [i.summary, i.body, i.facts, i.notes].map((x) => (x ?? '').trim()).filter(Boolean).join('\n')
  const chars = freshChars(text)
  const checks: Array<[string, boolean]> = [
    ['olaydaki kişiler (ad, yaş)', hasPerson(text)],
    ['yer ayrıntısı', PLACE.test(text)],
    ['zaman (gün, saat)', TIME.test(text)],
    ['sayılar', /\d/.test(text.replace(/\d{1,2} (?:ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık)/giu, ''))],
    ['yetkili ya da tanık açıklaması', STATEMENT.test(text)],
  ]
  const score = Math.round(Math.min(1, chars / DEPTH_FULL) * 60) + checks.filter(([, ok]) => ok).length * 8
  return { score, level: score < 45 ? 'dusuk' : score < 70 ? 'orta' : 'iyi', chars, missing: checks.filter(([, ok]) => !ok).map(([label]) => label) }
}
