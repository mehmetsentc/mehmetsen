/**
 * GEÇMİŞTE KALAN OLAY (25 Ara 2026 kullanıcı kuralı): seslendirme bugünkü gelişmeyi «verildi» diye, onu doğuran eski olayı
 * «yapılmıştı, öldürmüştü, kaçmıştı» diye anlatır. Yalnız yüklemin zaman eki değişir; başka sözcüğe dokunulmaz. Saf modül.
 */
import { oldDateEnd } from '@/lib/ai/editorial/development'

const lower = (s: string) => s.toLocaleLowerCase('tr-TR')

/** Tek başına sözcük olduğunda fiil kökü olanlar */
const SHORT = 'et|ol|öl|ver|al|gel|git|kal|çık|kaç|düş|gör|vur|kur|dur|sür|gir|yap|sat|yen|bul|at|aç|bas|bin|in|kes|çal|çek|çök|yak|yan|yık|kır|sal|say|soy|koy|duy|uy|yay|giy|bak|kat|kop|koş|geç|iç|ye|de|iste|öde|taşı|yürü|dene|kap|sık|seç|yaz|oku|ara|uyar|sar|göm|dön|art|bit|çarp|it|tut|yat|kork|saç|sun|öv|döv|sev|ez|yüz|dol|diz|dik|ek|sök|bırak|boşan|uzan|dayan|kazan|inan|kullan|davran|çıkar|kopar|başar|getir|bitir|götür|düşür|kaçır|aşır|taşır|duyur|doyur|şaşır|affet|kaybet|reddet|tüket|yönet|öğret|ilet|anlat|kapat|uzat|yarat|yaşa|yitir|öğren|incele|karşıla|besle|sakla|topla|bağla|atla|patla|yolla|tara|taran|alın|isten|yaşan|göster|çiz|yüksel|çevir|oyna|yansı|kaydet|ulaş|belirt|öner|denet|düzelt|dağıt|üret|büyü|azal|azalt|çoğal|kalk|sön|yut|kına|dinle|emret|seyret|keşfet|hallet|hapset|naklet|zannet|farket|mahvet'
/** Çok heceli kökün fiil olduğunu gösteren son: edilgen, işteş, ettirgen, -la, olumsuz */
const LONG = String.raw`\p{L}{2,}(?:[ıiuü]l|[lnrşzğkptçsvy][ıiuü]n|l[ae]n?|l[ae]ş|[ıiuü]ş|[dt][ıiuü]r|l[ae]t|n[ıiuü]l)|\p{L}{2,}m[ae]`
const VERB = new RegExp(`^(?:${SHORT}|${LONG})$`, 'u')
const NOT_VERB = /^(?:kadın|yakın|altın|aydın|derin|uzun|yoğun|gelin|zengin|yorgun|suskun|gergin|bilgin|uygun|olgun|yaygın|salgın|yangın|baskın|müdür|nasıl|kızıl|yeşil|asil|sefil|değil|mesul|okul|usul|barış|giriş|çıkış|satış|savaş|kardeş|arkadaş|sarış|geniş|sürme|elma|deneme|mahkeme|öğretme|hepsiyle)$/u
const END = /(\p{L}+?)([dt])([ıiuü])(l[ae]r)?(["'”’»]?[.!…]*)$/u

/** Cümlenin yüklemini çevirir: «kaçtı» → «kaçmıştı». Fiil olduğundan emin değilse cümle aynen kalır. */
export function toPastPerfect(sentence: string): string {
  const s = sentence.trimEnd()
  const m = END.exec(s)
  if (!m) return sentence
  const stem = lower(m[1]!)
  const raw = stem === 'gitt' ? 'git' : stem
  if (/m[ıiuü]ş$/u.test(raw) || !VERB.test(raw) || NOT_VERB.test(raw)) return sentence
  const [, root, , v, many] = m
  const tail = many ? `${many}d${many === 'lar' ? 'ı' : 'i'}` : `t${v}`
  return `${s.slice(0, m.index)}${root}m${v}ş${tail}${m[5]}`
}

const SPLIT = /^(["'“‘«(]*)(.*?)(["'”’»),;:.!?…]*)$/u
/** Öneri yalnız zaman ekini mi değiştirmiş? («etti ve kaçtı» → «etmiş ve kaçmıştı»); son yüklem tam «-mıştı» olmalı. */
export function onlyTenseChanged(before: string, after: string): boolean {
  const a = before.trim().split(/\s+/)
  const b = after.trim().split(/\s+/)
  if (a.length !== b.length || !/m[ıiuü]ş(?:l[ae]r)?[dt][ıiuü]["'”’»]?[.!…]*$/u.test(after.trim())) return false
  let changed = 0
  for (const [k, w] of a.entries()) {
    if (w === b[k]) continue
    const [, p1, x, e1] = SPLIT.exec(w)!
    const [, p2, y, e2] = SPLIT.exec(b[k]!)!
    const m = /^(\p{L}+)[dt]([ıiuü])(?:l[ae]r)?$/u.exec(x!)
    if (p1 !== p2 || e1 !== e2 || !m || !new RegExp(`^${m[1]}m${m[2]}ş(?:l[ae]r)?(?:[dt][ıiuü])?$`, 'u').test(y!)) return false
    changed++
  }
  return changed > 0
}

const AGO = /(?<!\p{L})(?:\d{1,3}|bir|iki|üç|dört|beş|altı|yedi|sekiz|dokuz|on|yirmi|birkaç) (?:ay|yıl|sene) önce(?=[\s,])/gu
/** «5 Ocak'ta», «5 Ocak günü»: olayın günü. «5 Ocak gününe ertelendi» ileri bir tarihtir. */
const ON_DAY = /^(?:['’](?:[dt][ae])| günü| tarihinde)(?!\p{L})/u
/** Tarihten sonra gelen sıfat-fiil ya da ad-fiil: tarih cümlenin yüklemine ait değildir («5 Ocak'ta yapılması kararlaştırıldı») */
const MODIFIER = /\p{L}{2,}(?:[ae]n|[dt][ıiuü]ğ[ıiuü]\p{L}*|[ae]c[ae][kğ]\p{L}*|m[ae]s[ıi]\p{L}*)(?!\p{L})/u
/** «Sanıklar 18 Nisan'da tahliye edildi.»: zamanı yazılı eski adım. Yapay zekâ çağrısı yok. */
export function agePast(sentence: string, now = Date.now()): string {
  const s = lower(sentence)
  const day = oldDateEnd(s, now)
  const at = Math.max(ON_DAY.test(s.slice(Math.max(day, 0))) ? day : -1, ...[...s.matchAll(AGO)].map((m) => m.index + m[0].length))
  return at < 0 || MODIFIER.test(s.slice(at)) || /(?<!\p{L})bugün(?!\p{L})/u.test(s) ? sentence : toPastPerfect(sentence)
}
