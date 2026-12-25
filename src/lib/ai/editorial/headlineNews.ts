/**
 * MANŞETİN YENİ BİLGİSİ (25 Ara 2026, 144 haberlik ölçüm). Denetim manşetin sözcüklerini sayıyordu; «İngilizce öğretmeni
 * Erva Özdemir» gibi kimlik sözcükleri yarıyı geçince «aynı haber» deniyordu, oysa haber «cenazesi Adana'ya gönderildi» idi.
 * Türkçede haber yüklemdedir, yüklem de sondadır: burada yalnız manşetin son bilgi sözcükleri ölçülür, kimlik sayılmaz.
 * Sonuç KESİN HÜKÜM DEĞİL ŞÜPHEDİR (eş anlamlı yazım olabilir); son sözü düzeltme çağrısı söyler. Saf modül.
 */
import { titleLooksIncomplete } from '@/lib/ai/textCompleteness'

const lower = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/[’`]/g, "'")
const upperFirst = (s: string) => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1)
const soft = (w: string) => w.replace(/[ğg]/g, 'k').replace(/b/g, 'p').replace(/c/g, 'ç').replace(/d/g, 't')
export const sameStem = (x: string, y: string): boolean => {
  if (x === y) return true
  const [a, b] = [soft(x), soft(y)]
  const n = Math.min(a.length, b.length) === 4 ? 4 : 5
  return a.length >= 4 && b.length >= 4 && a.slice(0, n) === b.slice(0, n)
}

const FILLER = new Set(
  'için ile olan oldu olarak gibi daha sonra önce kadar göre bir iki ise veya ama ancak çok ardından haber haberi haberleri haberler güncel yeni son dakika açıkladı açıklandı açıklama geldi verdi verildi etti edildi ettikleri olduğu ortaya çıktı acı feci dev işte kişi kişiyi kişinin'.split(' '),
)
const bare = (s: string) => lower(s).replace(/(?<=\p{L})'\p{L}+/gu, '')
const words = (s: string) => bare(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !FILLER.has(w))

/** Aynı sonucu anlatan sözcükler: ikisi de aynı kümedense yüklem söylenmiştir. */
const SAME_EVENT = [
  /hayatını kaybe|yaşamını yitir|öldü|(?<!\p{L})ölü|ölen|cansız|vefat|can ver|şehit|kurtarılamad|can kay/u,
  /hapis|müebbet|ceza|karar|beraat|mütalaa|dava|h[aâ]kim|yargı|tahliye|istinaf/u,
  /gözalt|yakala|tutuk|operasyon|ele geçir/u,
  /yaral/u,
  /(?<!\p{L})iste|çağrı|talep/u,
  /art[ıt]|yüksel|toparla|zam/u,
  /azal|gerile|düşü|düştü/u,
  /(?<!\p{L})sat[ıt]/u,
  /yendi|mağlup|galip|kazandı|devirdi|turladı|tur atladı|yükseldi|eledi|şans tanıma/u,
  /yenil|kaybetti|veda|elendi|nokta koy/u,
]

/** Kaynak sitenin adı ve bölüm etiketi manşetin parçası değildir: «… - Güncel Haberler - Habertürk». */
export const cleanSourceTitle = (t: string): string =>
  t.replace(/\s+/g, ' ')
    .replace(/(?:\s+[-–|]\s+[^-–|]*(?:haber|gazete|güncel|news|\.com)[^-–|]*)+$/iu, '')
    .replace(/^(?:son dakika(?: haberi)?|flaş|özel haber)\s*(?:[.!…:|-]+)\s*/iu, '')
    .trim()

/** Gövdede cümle ortasında büyük harfle geçip küçük harfle hiç geçmeyen sözcükler: özel ad. */
function namesIn(body: string): string[] {
  const caps = uniqWords([...body.matchAll(/(?<=[\p{L}\p{N},;)'’”"] )["“'‘]?(\p{Lu}[\p{L}]+)/gu)].map((m) => lower(m[1]!)))
  const small = new Set([...body.matchAll(/(?<!\p{L})\p{Ll}[\p{L}]+/gu)].map((m) => m[0]))
  return caps.filter((w) => !small.has(w))
}
const uniqWords = (a: string[]) => [...new Set(a)]

/** Kaynağın manşetinin yeni bilgisini taşıyan son sözcükler (kimlik ve özel ad sayılmaz). */
export function headlineNewsWords(sourceTitle: string, body: string): string[] {
  const names = namesIn(body)
  const isName = (w: string) => names.some((n) => n === w || (n.length >= 4 && w.startsWith(n)))
  const src = cleanSourceTitle(sourceTitle)
  const all = words(src)
  // Addan hemen önceki unvan da kimliktir: «İngilizce öğretmeni Erva Özdemir'in …» («cenazesi Adana'ya …» değil)
  const raw = src.split(' ').map((w) => ({ w: words(w)[0] ?? '', tied: /['’]/.test(w) }))
  const titles = raw.filter((x, i) => x.w && raw[i + 1] && isName(raw[i + 1]!.w) && (!raw[i + 1]!.tied || (raw[i + 2] && isName(raw[i + 2]!.w)))).map((x) => x.w)
  const telling = all.filter((w) => !isName(w) && !titles.includes(w))
  return (telling.length >= 2 ? telling : all).slice(-3)
}

/** Satır, kaynağın manşetindeki yeni bilgiyi söylemiyor olabilir. Manşet ölçülemeyecek kadar kısaysa false. */
export function missesHeadlineNews(line: string, sourceTitle: string | null | undefined, body: string | null | undefined): boolean {
  const src = cleanSourceTitle(sourceTitle ?? '')
  if (!src || !line.trim() || (body ?? '').trim().length < 200) return false
  // «… vatandaş konuştu», «… bakan açıkladı»: yüklem yalnız söz bildiriyor, yeni bilgiyi taşımaz
  if (/(?:konuştu|anlattı|açıkladı|duyurdu|yanıtladı|değerlendirdi)[\s.!]*$/u.test(lower(src))) return false
  const news = headlineNewsWords(src, body!)
  if (news.length < 2) return false
  const own = words(line)
  const tail = lower(src).split(' ').slice(-5).join(' ')
  if (SAME_EVENT.some((g) => g.test(tail) && g.test(lower(line)))) {
    // Manşetin sayısı haberin kendisiyse («ev sayısı 20'ye yükseldi») aynı küme yetmez
    const total = src.match(/sayısı (\d+)/iu)?.[1]
    return !!total && !new RegExp(`(?<!\\d)${total}(?!\\d)`).test(line)
  }
  return !news.some((w) => own.some((x) => sameStem(x, w)))
}

const LOUD = /(?<!\p{L})(?:şok|skandal|bomba|flaş|dehşet|korkunç|inanılmaz|feci|kahreden|yürek|acı haber|işte|diyerek|sözlerle|son noktayı|önemli açıklama|merak edilen|perde arkası|tehlike kapıda|katliam|canın gittiği|müthiş|ayrılamayacak|gündem yaratan|altüst|çıkışı|(?:bir|ünlü) (?:isim|ismin)|sır(?:rı)?(?!\p{L})|gerçek ortaya|hakkında bilinen)/iu
const FOREIGN = /(?<!\p{L})(?:the|of|and|are|is|to|for|with|after|over)(?!\p{L})/iu

/**
 * Kaynağın kendi manşeti, doğrudan kullanılabilecek kadar açık ve eksiksizse yazım düzeniyle (her sözcüğü büyük ya da tamamı
 * büyük harfliyse cümle düzeni; özel adlar gövdeden) döner. Soru, üstü kapalı ya da gürültülü manşette null.
 */
export function plainSourceTitle(sourceTitle: string | null | undefined, body: string): string | null {
  let t = cleanSourceTitle(sourceTitle ?? '').replace(/[\s.!]+$/u, '')
  if (t.length < 20 || t.length > 110 || /[?!…]|\.\.|\|/u.test(t) || LOUD.test(t) || FOREIGN.test(t)) return null
  const letters = t.split(' ').filter((w) => /^["“'‘]?\p{L}{3,}/u.test(w))
  const capital = letters.filter((w) => /^["“'‘]?\p{Lu}/u.test(w)).length
  if (letters.length >= 4 && capital / letters.length >= 0.8 && /^\p{Lu}/u.test(letters[letters.length - 1]!)) {
    const names = namesIn(body)
    const shout = t === t.toLocaleUpperCase('tr-TR')
    // Gövdede hiç geçmeyen büyük harfli sözcük ad da olabilir: emin olunamayan manşet kullanılmaz
    const known = lower(body)
    let unsure = 0
    t = t.split(' ').map((w, i) => {
      const [stem, ...rest] = lower(w).split("'")
      const name = names.some((n) => n === stem || (n.length >= 4 && stem!.startsWith(n)))
      const tail = rest.length ? `'${rest.join("'")}` : ''
      if (name || /['’]/.test(w)) return (shout ? upperFirst(stem!) : w.split(/['’]/)[0]!) + tail
      if (/^\p{Lu}{2,5}$/u.test(w) && !shout) return w
      const seen = known.includes(stem!.slice(0, 5))
      if (!seen && !/(?:[dt][ıiuü]|m[ıiuü]ş|yor|[ae]cak|[ae]cek|[ıiuü]r|[ae]r)(?:lar|ler)?$/u.test(stem!)) unsure++
      return i === 0 ? upperFirst(stem!) : stem!
    }).join(' ')
    if (unsure > (shout ? 0 : 1)) return null
  }
  return titleLooksIncomplete(t) ? null : t
}

/** Kaynağın giriş cümlesi (ajans özeti) gövdede yoksa BAŞA konur; yarım kalan son cümlesi atılır. */
export function leadThenBody(content: string | null | undefined, lead: string | null | undefined): string {
  const c = (content ?? '').trim()
  const s = (lead ?? '').trim()
  if (!s || c === s || c.includes(s)) return c || s
  if (!c || s.includes(c)) return s
  // «…» ile kesilmiş özetin yarım cümlesi atılır
  const whole = /(?:…|\.\.\.)$/u.test(s) ? (s.match(/^[\s\S]*[.!?]["'”’»)]*(?=\s)/u)?.[0] ?? '').trim() : s
  if (!whole) return c
  const has = words(c)
  const own = uniqWords(words(whole))
  return whole.length >= 40 && own.filter((w) => !has.some((x) => sameStem(x, w))).length < 2 ? c : `${whole}\n${c}`
}

/**
 * Manşetin haberini anlatan cümle metnin ilerisindeyse tek başına ilk paragraf olur; eski yerinden çıkar, boş kalan ara
 * başlık da gider. Sözcük değişmez, yapay zekâ çağrısı yok.
 */
export function newsSentenceFirst(content: string, sourceTitle: string, body: string): string {
  if (/<[a-z]/i.test(content)) return content
  const news = headlineNewsWords(sourceTitle, body)
  const parts = content.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)
  const first = parts.findIndex((x) => !x.startsWith('#'))
  if (first < 0 || news.length < 2) return content
  const hits = (s: string) => { const w = words(s); return news.filter((n) => w.some((x) => sameStem(x, n))).length }
  if (hits(parts[first]!) >= 2) return content
  for (let p = first + 1; p < parts.length; p++) {
    if (/^(?:#|[-*>|]|\d+\.)/.test(parts[p]!)) continue
    const ss = parts[p]!.split(/(?<=[.!?]["'”’»]?)\s+(?=["“'‘«]?\p{Lu})/u)
    const at = ss.findIndex((s) => hits(s) >= 2 && s.length >= 40 && !/^(?:o|bu|bunun|bunu|ancak|ama|ayrıca|öte|ardından|böylece|burada)(?!\p{L})/iu.test(s))
    if (at < 0) continue
    const rest = ss.filter((_, i) => i !== at).join(' ')
    const out = [...parts]
    if (rest) out[p] = rest
    else {
      const heading = out[p - 1]!.startsWith('#') && (p + 1 >= out.length || out[p + 1]!.startsWith('#'))
      out.splice(heading ? p - 1 : p, heading ? 2 : 1)
    }
    return [ss[at]!, ...out].join('\n\n')
  }
  return content
}
