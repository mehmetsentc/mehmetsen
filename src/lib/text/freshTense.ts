/**
 * HABERİN KENDİ OLAYI (26 Ara 2026, canlı Aydın ve Mardin): «2 zanlı tutuklandı» haberinde yakalama, arama ve gözaltı da
 * «yakalamıştı, tespit etmişti» diye okunuyor, haber eski bir olay gibi duyuluyordu. «-mıştı» yalnız haberden önce kalmış
 * olayda durur: karar, dava, cenaze haberinin olayı ya da zamanı yazılı geçmiş. Saf modül; yapay zekâ çağrısı yok.
 */
import { developmentOf, oldDateEnd, SAME_DAY } from '@/lib/ai/editorial/development'

const lower = (s: string) => s.toLocaleLowerCase('tr-TR')
/** Geçmişi gösteren sözler: «15 yıl önce», «daha önce», «geçen ay», «2011 yılında» */
const BEFORE = /(?<!\p{L})(?:önce(?:ki|sinde|den)|evvel|geçen|geçtiğimiz|vaktiyle|eskiden|(?:19|20)\d{2})(?!\p{L})|(?<!\p{L})(?:daha|az|kısa|çok|süre|saat|dakika|gün|hafta|ay|yıl|sene|\p{L}+[dt][ae]n) önce(?!\p{L})/u
/** Haberin tamamı eski bir olayın devamı: «15 yıl önce kaybolan», «geçen yıl», «2 ay önce» */
const LONG_AGO = /(?<!\p{L})(?:(?:\d{1,3}|bir|iki|üç|dört|beş|altı|yedi|sekiz|dokuz|on|yirmi|birkaç) (?:hafta|ay|yıl|sene) önce|geçen (?:hafta|ay|yıl|sene)|geçtiğimiz (?:hafta|ay|yıl)|(?:19|20)\d{2}(?:['’][dt][ae]| yılında))(?!\p{L})/u
/** Yılı yazılı bilgi ancak olayın kendisini anlatıyorsa haberi eskitir: «2021'de boşandığı» eskitmez, «2011'de öldürüldü» eskitir. */
const EVENT = /öl(?:dür|ü|dü)|kaybol|kaybet|kaza|çarp|saldır|bıçak|vur(?:du|ul)|yarala|cinaye|çök|yangın|patla|soygun|hırsız|dolandır|kaçır|kayıp|suç|olay|dava|soruştur|firar|aran/u
/** `head`: başlık ve özet; `text`: haberin tamamı */
export const oldStory = (head: string, text: string, now = Date.now()): boolean =>
  LONG_AGO.test(lower(head)) && EVENT.test(lower(head)) || lower(text).split(/(?<=[.!?…])\s+|\n+/u).some((x) => LONG_AGO.test(x) && EVENT.test(x)) || oldDateEnd(lower(text), now) >= 0
/** «boşandığı öğrenilmişti»: bilgi eski olsa da öğrenilmesi bugünün haberidir */
const REPORTED = /(?<=[dt][ıiuü]ğ[ıiuü] )(öğrenil|belirtil|bildiril|ifade edil|kaydedil|açıklan)m([iı])şt[iı](?=[.!…]*$)/u
const PERFECT = /(?<!\p{L})(\p{L}{2,}?)m([ıiuü])ş(l[ae]r)?[dt][ıiuü](l[ae]r)?(?!\p{L})/gu
const JOINED = /(?<!\p{L})(\p{L}{2,}?)m([ıiuü])ş(?=(?: ve|, ardından|, sonra) (?:[^\s.,]+ ){0,6}?\p{L}+m[ıiuü]ş(?:l[ae]r)?[dt][ıiuü])/gu

const simple = (root: string, v: string, many?: string) => `${root}${/[fstkçşhp]$/u.test(root) ? 't' : 'd'}${v}${many ?? ''}`

/** `title`: kaynağın manşeti; `source`: kaynak ve haber metni; `history`: habere eklenmiş önceki gelişmeler var mı */
export function freshTense(sentences: string[], title: string, source: string, history = false, now = Date.now()): string[] {
  const d = developmentOf(title)
  const s = lower(source)
  if (history || (d && !SAME_DAY.has(d.id)) || oldStory(title, source, now)) return sentences
  const said = (w: string) => new RegExp(`(?<!\\p{L})${w}(?!\\p{L})`, 'u').test(s)
  return sentences.map((raw) => {
    const x = d ? raw.replace(REPORTED, '$1d$2') : raw
    if (BEFORE.test(lower(x)) || /["“«]/u.test(x)) return x
    let changed = false
    const out = x.replace(PERFECT, (w, root: string, v: string, m1?: string, m2?: string) => {
      const plain = simple(root, v, m1 ?? m2)
      const r = lower(root)
      // Kaynak da «-mıştı» diyorsa kalır; gelişme duyurmayan haberde kaynağın «-dı» dediği görülmeden değişmez
      if (new RegExp(`(?<!\\p{L})${r}m[ıiuü]ş(?:l[ae]r)?[dt][ıiuü]`, 'u').test(s) || (!d && !said(`${lower(simple(root, v))}(?:l[ae]r)?`))) return w
      changed = true
      return plain
    })
    // «bırakmış ve kaçmıştı» → «bıraktı ve kaçtı»
    return changed ? [...x.matchAll(JOINED)].reduce((t, [w, root, v]) => t.replace(w, simple(root!, v!)), out) : x
  })
}
