import { DEATH_LANGUAGE_RULE } from '@/lib/social/sensitiveNews'
import { TURKISH_PROVINCES } from '@/constants/cities'
import { DISTRICT_NAMES_FROM_DATA } from '@/constants/turkishDistricts'
/**
 * Tarih bilinci + takip (gelişme) haberi kipi — AI-FOLLOWUP-1.
 *
 * Sorun: Yazara hiç tarih verilmiyordu ve «takip haberi» kavramı yoktu.
 * 10 gün önceki kazanın yeni gelişmesinde (tutuklama, otopsi, iddianame …)
 * model ajans metnindeki «hatırlanacağı üzere» paragrafını yeni olay sayıp
 * manşete eski ölü sayısını koyuyor, yeni gelişmeyi geride bırakıyordu.
 *
 * Bu modül saf fonksiyonlardır (ağ / veritabanı yok):
 *   - bugünün ve kaynağın tarihi (Europe/Istanbul) talimat satırı,
 *   - kaynaktaki takip işaretleri,
 *   - daha önce yayımlanmış aynı olay haberlerini seçme (benzerlik),
 *   - yazar / sosyal / Reels için takip kuralları,
 *   - manşetin önceki haberi tekrar edip etmediği denetimi.
 */

const TZ = 'Europe/Istanbul'
const DAY_MS = 24 * 60 * 60 * 1000

/** «1 Kasım 2026 Pazar» */
export function formatTrDate(ms: number, withWeekday = false): string {
  return new Intl.DateTimeFormat('tr-TR', {
    timeZone: TZ,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    ...(withWeekday ? { weekday: 'long' } : {}),
  }).format(new Date(ms))
}

export function toMillis(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw === 'string' && raw.trim()) {
    const t = Date.parse(raw)
    return Number.isFinite(t) ? t : null
  }
  if (raw instanceof Date) return raw.getTime()
  if (raw && typeof raw === 'object') {
    const o = raw as { toMillis?: () => number; _seconds?: number; seconds?: number }
    if (typeof o.toMillis === 'function') return o.toMillis()
    const s = o._seconds ?? o.seconds
    if (typeof s === 'number') return s * 1000
  }
  return null
}

// ─────────────────────────────── takip işaretleri ───────────────────────────────

const tr = (s: string) => s.toLocaleLowerCase('tr-TR')
const B = '(?<![\\p{L}\\p{N}])'

/** Kaynağın bir önceki olaya atıf yaptığını gösteren kalıplar. */
const MARKERS: Array<[RegExp, string]> = [
  [new RegExp(`${B}hatırlanacağı\\s+(?:üzere|gibi)`, 'u'), 'hatırlanacağı üzere'],
  [new RegExp(`${B}(?:olaya|olayına|kazaya|kazasına|cinayete|cinayetine|saldırıya|saldırısına|yangına|yangınına|soruşturmaya|soruşturmasına)\\s+ilişkin`, 'u'), 'olaya ilişkin'],
  [new RegExp(`${B}olayla\\s+ilgili\\s+(?:yürütülen|başlatılan)`, 'u'), 'yürütülen soruşturma'],
  [new RegExp(`${B}soruşturma\\s+kapsamında`, 'u'), 'soruşturma kapsamında'],
  [new RegExp(`${B}(?:iddianame|tutuklandı|tutuklanarak|adli\\s+kontrol|otopsi\\s+raporu|bilirkişi\\s+raporu|taburcu|toprağa\\s+verildi|cenaze\\s+töreni|son\\s+yolculuğuna|hakim\\s+karşısına|ilk\\s+duruşma|karar\\s+duruşması|hapis\\s+cezası)`, 'u'), 'yargı / sağlık / cenaze gelişmesi'],
  [new RegExp(`${B}(?:\\d{1,2})\\s+gün\\s+(?:önce|sonra)`, 'u'), 'gün önce/sonra'],
  [new RegExp(`${B}geçen\\s+(?:hafta|ay)`, 'u'), 'geçen hafta/ay'],
  [new RegExp(`${B}(?:hayatını\\s+kaybeden|yaralanan|öldürülen)\\s+[\\p{L}.\\s]{0,40}?(?:için|ailesi|cenazesi)`, 'u'), 'mağdur yakınları'],
  // Hastane / sağlık durumu gelişmesi: «kazada yaralanan … hayatını kaybetti», «yoğun bakımda tedavisi sürüyor»
  [new RegExp(`${B}(?:yoğun\\s+bakım|tedavisi\\s+sürüyor|tedavi\\s+altına|hayati\\s+tehlike|sağlık\\s+durumu|kurtarılamadı|tedavi\\s+gördüğü\\s+hastanede|kaldırıldığı\\s+hastanede)`, 'u'), 'hastane / sağlık durumu'],
  [new RegExp(`${B}(?:kazada|kazasında|olayda|olayında|saldırıda|yangında|kavgada|bıçaklamada)\\s+(?:ağır\\s+)?(?:yaralanan|yaralanarak|yaralanmıştı)`, 'u'), 'olayda yaralanan'],
  [new RegExp(`${B}(?:yeni\\s+görüntü|görüntüler\\s+ortaya\\s+çıktı|kaçan\\s+şüpheli|firari\\s+şüpheli|şüpheli\\s+yakalandı|serbest\\s+bırakıldı|ifadesi\\s+ortaya|kimliği\\s+belirlendi|olayın\\s+ardından|olayının\\s+ardından)`, 'u'), 'olayın yeni ayrıntısı'],
]

/** «Skandal detay ortaya çıktı», «dikkat çeken bir iddia gündeme geldi»: tek başına değil, bilinen bir olaya bağlıysa gelişmedir. */
const NEW_DETAIL = new RegExp(`${B}(?:yeni|skandal|çarpıcı|kahreden|şoke\\s+eden|dikkat\\s+çeken|flaş|acı)\\s+(?:bir\\s+)?(?:detay|ayrıntı|gerçe[kğ]|iddia|bilgi|belge|ihmal)\\p{L}*[^.!?]{0,30}?(?:ortaya\\s+çık|gündeme\\s+gel|belli\\s+oldu)`, 'u')
const PAST_EVENT = new RegExp(`${B}(?:çöken|çökmüş|yıkılan|yanan|devrilen|düşen|batan|patlayan|kazayla|kazada|kazanın|cinayet\\p{L}*|yangın\\p{L}*|saldırı\\p{L}*|patlama\\p{L}*|facia\\p{L}*|öldürülen|hayatını\\s+kaybeden|yaşamını\\s+yitiren|kaybolan)(?!\\p{L})`, 'u')

/** Kaynakta takip işareti var mı (başlık + ilk 3000 karakter). */
export function followUpMarkers(title: string, body: string): string[] {
  const text = tr(`${title} ${body.slice(0, 3000)}`)
  const out: string[] = []
  for (const [re, label] of MARKERS) if (re.test(text) && !out.includes(label)) out.push(label)
  if (NEW_DETAIL.test(text) && PAST_EVENT.test(tr(`${title} ${body.slice(0, 800)}`)) && !out.includes('olayın yeni ayrıntısı')) out.push('olayın yeni ayrıntısı')
  return out
}

// ─────────────────────────────── ilgili haberler ───────────────────────────────

const STOP = new Set([
  've', 'ile', 'bir', 'bu', 'şu', 'o', 'için', 'de', 'da', 'den', 'dan', 'ki', 'mi', 'gibi', 'olan', 'oldu', 'olarak',
  'sonra', 'önce', 'kadar', 'daha', 'en', 'çok', 'ise', 'ama', 'ancak', 'yeni', 'son', 'dakika', 'haber', 'haberi',
  'tarafından', 'üzerine', 'nedeniyle', 'sırasında', 'yaşındaki', 'kişi', 'iki', 'üç', 'dört', 'beş',
])

/** Basit Türkçe kök: «Küçükçekmece'de» → «küçükçekmece», «motosikletli» → «motosiklet» (ilk 7 harf). */
export function topicTokens(s: string): Set<string> {
  const out = new Set<string>()
  for (const raw of tr(s).replace(/['’`]/g, ' ').split(/[^\p{L}\p{N}]+/u)) {
    if (raw.length < 3 || STOP.has(raw) || /^\d+$/.test(raw)) continue
    out.add(raw.slice(0, 7))
  }
  return out
}

export function topicSimilarity(a: string, b: string): number {
  const A = topicTokens(a)
  const Bt = topicTokens(b)
  if (A.size === 0 || Bt.size === 0) return 0
  let inter = 0
  for (const t of A) if (Bt.has(t)) inter++
  // Kısa manşetler arasında Jaccard yerine küçük kümeye göre örtüşme.
  return inter / Math.min(A.size, Bt.size)
}

export interface RelatedNewsCandidate {
  id: string
  title: string
  summary: string
  publishedAt: number | null
  /** Haber sayfası bağlantısı (olayın gelişmeleri kutusu) */
  slug?: string | null
}

export interface RelatedNews extends RelatedNewsCandidate {
  similarity: number
}

export const RELATED_LOOKBACK_DAYS = 30
export const RELATED_MIN_SIMILARITY = 0.5
/**
 * Aynı haberin kopyası (son 45 dakika) takip sayılmaz — tekrar tespiti ayrıdır.
 * 10 Ara 2026: 6 saatti; kazadan 3 saat sonra gelen «hastanede hayatını kaybetti» haberi
 * gelişme sayılmıyor, yeni olay gibi yazılıyordu.
 */
const RELATED_MIN_AGE_MS = 45 * 60 * 1000

/**
 * Olay türü / yer kelimeleri: iki FARKLI olay da bunları paylaşır («Yatağan'da evinde
 * hareketsiz bulundu»). Benzerlik hesabında sayılırlar ama tek başlarına «aynı olay»
 * kanıtı değildir — en az bir ayırt edici ortak kelime (isim, araç, kurum …) şart.
 */
const GENERIC_EVENT_WORDS = [
  'evinde', 'evde', 'ölü', 'bulundu', 'bulunan', 'buldu', 'hareketsiz', 'halde', 'hayatını', 'kaybetti', 'kaybeden',
  'yaşamını', 'yitirdi', 'yitiren', 'cansız', 'bedeni', 'ölüm', 'ölümü', 'ölümüyle', 'öldü', 'şüpheli', 'olay', 'olayda',
  'olayla', 'mahallesi', 'mahallesinde', 'ilçesinde', 'ilçesi', 'ilinde', 'merkez', 'ekipleri', 'ekipler', 'sağlık',
  'polis', 'jandarma', 'ihbar', 'ihbarı', 'soruşturma', 'başlatıldı', 'inceleme', 'belirlendi', 'tespit', 'edildi',
  'yaralandı', 'yaralanan', 'yaralı', 'kaza', 'kazada', 'kazası', 'genç', 'adam', 'kadın', 'erkek', 'vatandaş',
  'yerde', 'kimliği', 'belli', 'yangın', 'yangında', 'çıktı', 'meydana', 'geldi', 'yaşlı', 'çocuk', 'babası',
  'annesi', 'kişinin', 'kişiyi', 'yakınları', 'savcı', 'savcısına', 'cumhuriyet', 'bilgi', 'verildi',
]
const PLACE_TOKENS: Set<string> = (() => {
  const out = new Set<string>()
  const add = (name: string) => {
    for (const t of topicTokens(name)) out.add(t)
  }
  for (const p of TURKISH_PROVINCES) add(p.name)
  for (const n of Object.values(DISTRICT_NAMES_FROM_DATA)) add(n)
  return out
})()
const GENERIC_TOKENS: Set<string> = new Set(GENERIC_EVENT_WORDS.map((w) => tr(w).slice(0, 7)))

function isDistinctiveToken(t: string): boolean {
  return !GENERIC_TOKENS.has(t) && !PLACE_TOKENS.has(t)
}

/** «32 yaşındaki» / «55 yaşında» → {32, 55} */
export function agesIn(text: string): Set<number> {
  const out = new Set<number>()
  for (const m of tr(text).matchAll(/(?<![\p{L}\p{N}])(\d{1,3})\s*(?:['’])?\s*(?:yaşındaki|yaşında|yaşlarındaki|yaşlarında)/gu)) {
    out.add(Number(m[1]))
  }
  return out
}

/** «Akyol Mahallesi» → {akyol} */
export function neighbourhoodsIn(text: string): Set<string> {
  const out = new Set<string>()
  for (const m of tr(text).matchAll(/(\p{L}+)\s+mahallesi/gu)) out.add(m[1])
  return out
}

function disjoint<T>(a: Set<T>, b: Set<T>): boolean {
  if (a.size === 0 || b.size === 0) return false
  for (const x of a) if (b.has(x)) return false
  return true
}

/**
 * İki metin açıkça farklı olayı mı anlatıyor? (yaş ya da mahalle çelişiyor)
 * Ör. «Akyol Mahallesi'nde 32 yaşındaki Adnan Demir» ↔ «Cumhuriyet Mahallesi'nde 55 yaşındaki S.K.»
 */
export function conflictingEventDetails(a: string, b: string): boolean {
  return disjoint(agesIn(a), agesIn(b)) || disjoint(neighbourhoodsIn(a), neighbourhoodsIn(b))
}

/**
 * Daha önce yayımlanmış aynı olay haberleri (en fazla 3, en benzer önce).
 * Benzerlik başlık + özet konu kelimeleri üzerinden; en az 2 ortak kelime, bunlardan
 * en az biri olay türü / yer kelimesi olmayan ayırt edici kelime şart. Yaş ya da mahalle
 * çelişiyorsa farklı olaydır (aynı ilçede iki ayrı «evinde ölü bulundu» haberi).
 */
export function pickRelatedNews(
  candidates: RelatedNewsCandidate[],
  input: { title: string; body: string; now: number },
  max = 3,
): RelatedNews[] {
  const probe = `${input.title} ${input.body.slice(0, 600)}`
  const probeTokens = topicTokens(probe)
  const probeDetails = `${input.title} ${input.body.slice(0, 1500)}`
  const out: RelatedNews[] = []
  for (const c of candidates) {
    if (c.publishedAt == null) continue
    const age = input.now - c.publishedAt
    if (age < RELATED_MIN_AGE_MS || age > RELATED_LOOKBACK_DAYS * DAY_MS) continue
    const cText = `${c.title} ${c.summary}`
    const cTokens = topicTokens(cText)
    let inter = 0
    let distinctive = 0
    for (const t of cTokens) {
      if (!probeTokens.has(t)) continue
      inter++
      if (isDistinctiveToken(t)) distinctive++
    }
    if (inter < 2 || distinctive < 1) continue
    if (conflictingEventDetails(probeDetails, cText)) continue
    const sim = Math.max(topicSimilarity(input.title, c.title), inter / Math.min(cTokens.size, probeTokens.size || 1))
    if (sim >= RELATED_MIN_SIMILARITY) out.push({ ...c, similarity: Math.round(sim * 100) / 100 })
  }
  return out.sort((a, b) => b.similarity - a.similarity).slice(0, max)
}

// ─────────────────────────────── talimat blokları ───────────────────────────────

export interface EditorialTimeContext {
  now: number
  sourcePublishedAt?: number | null
}

/** Her yazıma eklenen tarih satırları. */
export function timeContextBlock(c: EditorialTimeContext): string {
  const lines = [
    'ZAMAN BİLGİSİ (Europe/Istanbul):',
    `- Bugün: ${formatTrDate(c.now, true)}`,
  ]
  if (c.sourcePublishedAt && Number.isFinite(c.sourcePublishedAt)) {
    lines.push(`- Kaynağın yayın tarihi: ${formatTrDate(c.sourcePublishedAt)}`)
  }
  lines.push(
    '- Kaynakta bugünden ÖNCEKİ bir tarihe ait olay GEÇMİŞTİR: onu geçmiş zamanla ve tarihiyle an ("20 Ekim\'de meydana gelen kazada…"). Geçmiş bir olayı bugün olmuş gibi yazma.',
    '- "Dün", "bugün", "geçen hafta" yerine gün ve ay yaz.',
  )
  return lines.join('\n')
}

/** Takip haberi kuralları (yazar). */
export const FOLLOW_UP_WRITER_RULES = `TAKİP (GELİŞME) HABERİ — bu kaynak daha önce yaşanmış bir olayın YENİ GELİŞMESİDİR:
- Haberin konusu YENİ GELİŞMEDİR (tutuklama, rapor, karar, açıklama, cenaze, taburcu, yeni ortaya çıkan ayrıntı ya da iddia vb.). Ana olay haberin konusu DEĞİLDİR.
- title (manşet) = olaya KISA bağlam + YENİ GELİŞME. Bağlam yer ve olay türüdür, birkaç kelime ("Döşemealtı'ndaki kazada", "Güneysu'daki bıçaklı saldırıda"); gelişme manşetin özneyle yüklemidir. Okur manşetten hem hangi olay olduğunu hem yeni ne olduğunu anlar. İlk günün olgusunu ("çarpıştı", "2 kişi yaralandı") yeniden manşet yapma.
  İYİ: "Döşemealtı'ndaki kazada ağır yaralanan motosikletli hayatını kaybetti"
  İYİ: "Küçükçekmece'deki kazada otomobil sürücüsü tutuklandı"
  KÖTÜ: "Döşemealtı'nda otomobil motosiklete çarptı: sürücü hayatını kaybetti" (olay yeni oluyormuş gibi)
- spot ve ilk paragraf yeni gelişmeyi anlatır ve olaya TEK yan cümleyle, tarihiyle bağlanır: "6 Aralık akşamı Yeniköy Mahallesi'nde kaçan otomobilin çarptığı motosiklet sürücüsü Sefa Köktürk, 3 gündür tedavi gördüğü hastanede hayatını kaybetti."
- Sesli okunduğunda da gelişme olduğu anlaşılmalı: "hayatını kaybetti" değil "tedavi gördüğü hastanede hayatını kaybetti"; "yakalandı" değil "kazadan sonra kaçan sürücü yakalandı".
- Ana olayı yalnızca gövdenin SONUNDA "## Olayın Geçmişi" alt başlığı altında, EN FAZLA 3 cümleyle, tarihiyle ve geçmiş zamanla hatırlat.
- Kaynaktaki "hatırlanacağı üzere…" paragrafını yeni bilgi sayma; yalnızca hatırlatma bölümünde kullan.
- GELİŞMEYİ KÜÇÜLTME: haber yeni olay değil, olayın devamıdır; ama gelişme haberin TAMAMIDIR. Kaynaktaki gelişmenin bütün ayrıntısını (kim, kaç kişi, hangi kurum ve yetkili ne açıkladı, şu an ne durumda) eksiksiz yaz. Kelime sayısını doldurmak için ana olayı yeniden anlatma; hatırlatma bölümünü uzatma.`

export function relatedNewsBlock(related: RelatedNews[]): string {
  if (related.length === 0) return ''
  const rows = related.map((r) => `- ${r.publishedAt ? formatTrDate(r.publishedAt) : 'tarih yok'}: ${r.title}${r.summary ? ` — ${r.summary.slice(0, 160)}` : ''}`)
  return [
    'DAHA ÖNCE YAYIMLADIĞIMIZ AYNI OLAY HABERLERİ (okur bunları biliyor; yeniden anlatma, yalnızca hatırlatma bölümünde kısaca an):',
    ...rows,
    'DİKKAT: Bu liste kelime benzerliğiyle seçildi. Kişi adı, yaş, mahalle ya da tarih kaynaktakiyle uyuşmuyorsa o haber FARKLI bir olaydır: haberde hiç anma, iki olayı birleştirme, "ikinci vaka" gibi bağ kurma.',
  ].join('\n')
}

export interface FollowUpContext {
  isFollowUp: boolean
  markers: string[]
  related: RelatedNews[]
  /** Yazar sistem talimatına eklenecek blok (tarih + gerekiyorsa takip kuralları). */
  block: string
}

export function buildFollowUpContext(input: {
  now: number
  sourcePublishedAt?: number | null
  title: string
  body: string
  related: RelatedNews[]
}): FollowUpContext {
  const markers = followUpMarkers(input.title, input.body)
  const isFollowUp = input.related.length > 0 || markers.length > 0
  const parts = [timeContextBlock({ now: input.now, sourcePublishedAt: input.sourcePublishedAt })]
  if (isFollowUp) {
    parts.push(FOLLOW_UP_WRITER_RULES)
    const rb = relatedNewsBlock(input.related)
    if (rb) parts.push(rb)
  }
  return { isFollowUp, markers, related: input.related, block: parts.join('\n\n') }
}

/** Takip haberinin manşeti önceki haberlerden birini tekrarlıyor mu? */
export const HEADLINE_REPEAT_THRESHOLD = 0.6
export function headlineRepeatsPrevious(title: string, previousTitles: string[]): boolean {
  return previousTitles.some((p) => topicSimilarity(title, p) >= HEADLINE_REPEAT_THRESHOLD)
}

export const HEADLINE_REPEAT_REASON = 'takip haberi: manşet önceki haberi tekrarlıyor — manşete ve spota yeni gelişmeyi yaz, ana olayı yalnızca "Olayın Geçmişi" bölümünde kısaca hatırlat'

// ─────────────────────────────── sosyal + Reels ───────────────────────────────

/** Gövdeden «Olayın Geçmişi» hatırlatma bölümünü ayırır (markdown / HTML başlığı). */
export function splitBackgroundSection(content: string): { main: string; background: string } {
  const re = /(?:(?:^|\n)\s*#{2,3}\s*|<h[23][^>]*>\s*)(olayın\s+geçmişi|olayın\s+arka\s+planı|geçmişte\s+ne\s+olmuştu|hatırlatma)\b[^\n]*/iu
  const m = re.exec(content)
  if (!m) return { main: content, background: '' }
  return { main: content.slice(0, m.index).trim(), background: content.slice(m.index).trim() }
}

/** Sosyal editör + Reels için ortak sunucu ve takip kuralları. */
export const PRESENTER_RULES = `SUNUŞ: Tarafsız, profesyonel bir haber sunucusu gibi anlat. Yorum, taraf tutma, duygu sömürüsü, merak tuzağı yok; olguyu sade ve anlaşılır ver, bilgiyi sahibine atfet.
HABER ETİĞİ: ${DEATH_LANGUAGE_RULE} İntihar, kendine zarar verme ve şiddetin yöntemini (silah, ip, ilaç, yükseklik, yer) asla anlatma; bedeni, kanı ve yakınların acısını betimleme. Şüpheliyi yargı kararı olmadan suçlu ilan etme. «Dehşet», «vahşet», «kan donduran», «şok» ve ünlem kullanma.
TAKİP HABERİ: Haber daha önce yaşanmış bir olayın yeni gelişmesiyse (tutuklama, rapor, karar, cenaze vb.) önce YENİ GELİŞMEYİ anlat; ana olayı en fazla tek cümleyle, tarihiyle ve geçmiş zamanla hatırlat. Eski olayı yeni olmuş gibi anlatma.`
