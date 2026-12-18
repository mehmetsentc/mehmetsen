/**
 * KONU TASARIMLARI — haber metninden bilgi (18 Ara 2026). Saf modül, I/O yok, ücretsiz.
 * Uydurma yok: metinde açıkça yazmayan isim, kulüp, skor, saat, sıra, tarih üretilmez.
 * Emin olunamayan bilgi boş kalır; zorunlu bilgisi eksik tasarım daha sade tasarıma düşer (topicContent → null).
 */
import type { KalipFacts } from './kalipFacts'
import { parseScore } from './scoreParse'

export const TOPIC_IDS = [
  'vefat', 'sanatci_vefat', 'transfer', 'teknik_direktor', 'mac_analizi', 'mac_sonucu', 'haftanin_maclari', 'puan_durumu', 'toplu_sonuclar',
  'yorumcu', 'dizi', 'burc', 'cerceve_galeri', 'cerceve_kose', 'cerceve_baski', 'bilim', 'festival',
] as const
export type TopicId = (typeof TOPIC_IDS)[number]
export const isTopicId = (v: unknown): v is TopicId => typeof v === 'string' && (TOPIC_IDS as readonly string[]).includes(v)

export type TopicRow = { a: string; b?: string; time?: string; day?: string; sa?: number; sb?: number; cells?: string[] }
export type TopicContent = {
  label: string; headline: string; name?: string; role?: string; years?: string; quote?: string; mark?: string
  from?: string; to?: string; facts?: Array<[string, string]>; home?: string; away?: string; sa?: number; sb?: number; goals?: [string[], string[]]
  /** Liste tasarımında liste bulunamazsa haberin başlığı (seçilen tasarım yine kendi görünümüyle çizilir). */
  story?: string
  stats?: Array<[string, number, number]>; teams?: [string, string]; rows?: TopicRow[]; heads?: string[]; meta?: string[]
  date?: [string, string]; big?: [string, string]; sign?: string
}
export type TopicInput = { headline: string; summary?: string | null; category: string; source?: string | null; dateLabel?: string | null; facts: KalipFacts }

const DAYS = 'Pazartesi|Salı|Çarşamba|Perşembe|Cumartesi|Cuma|Pazar'
const MONTHS = 'Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık'
const WORD = '\\p{Lu}[\\p{L}]+'
const NAME = `${WORD}(?:\\s+${WORD}){1,3}`
const B = '(?<![\\p{L}\\d])'
const E = '(?![\\p{L}\\d])'
const one = (s: string) => s.replace(/\s+/g, ' ').trim()
const bare = (s: string) => one(s).replace(/^[“”"'‘’«»\s]+|[“”"'‘’«»\s.,]+$/gu, '')
const cap = (s: string) => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1)
const last = (s: string) => s.trim().split(/\s+/).pop() ?? ''

// ---------------------------------------------------------------- vefat

const DEATH = '(?:hayatını\\s+kaybetti|yaşamını\\s+yitirdi|vefat\\s+etti|hayata\\s+(?:veda\\s+etti|gözlerini\\s+yumdu)|son\\s+yolculuğuna\\s+uğurlan|öldü(?!r)|aramızdan\\s+ayrıldı)'
/** Olay, kaza, şiddet, salgın, çocuk: anma tasarımı kullanılmaz (mevcut hassas haber kuralı geçerli kalır). */
const NOT_OBITUARY = /(?<!\p{L})(?:kaza(?!n|k)|sel(?:de|e)?(?!\p{L})|çığ(?:da|ın)?(?!\p{L})|dizi(?:de|sinde)(?!\p{L})|akıma\s+kap|\d+\s+(?:kişi|yaralı|ölü)|(?<!\d)1?\d\s+yaşında)|çarp(?!ıcı)|devril|saldırı|silah|bıçak|kurşun|vurul|cinayet|öldürül|katled|darp|yangın|yanarak|patlama|deprem|düş(?:en|erek|tü|mesi)|boğul|zehir|intihar|salgın|ebola|bebek|çocuk|öğrenci|doğumda|asker|şehit|polis|işçi|maden|motosiklet|otomobil|sürücü|elektrik|soruşturma|gözaltı|şüpheli|karakter/iu
const KIN = /['’]\p{L}+\s+(?:\p{Ll}+\s+)?(?:babası|annesi|eşi|kardeşi|ağabeyi|ablası|oğlu|kızı|torunu|dedesi|anneannesi|babaannesi|kayınpederi|kayınvalidesi)/iu
const TITLES = /^(?:(?:Usta|Ünlü|Eski|Emekli|Duayen|Efsane|Sanatçı|Oyuncu|Şarkıcı|Yönetmen|Gazeteci|Yazar|Prof|Dr|Doç|Başkanı|Türk|Sinema|Tiyatro)\.?\s+)+/u
const ARTIST = '(?:(?:ses|tiyatro|sinema|saz|halk\\s+müziği|müzik|dizi|opera|bale|devlet)\\s+)?(?:sanatçısı|sanatçı|oyuncusu|oyuncu|şarkıcı|türkücü|yönetmeni|yönetmen|ressam|müzisyen|besteci|bestekâr|bestekar|şair|komedyen|piyanist|solisti|solist|heykeltıraş|tiyatrocu|karikatürist)'

export type Obituary = { name: string; artist: string | null }
/** Adı bilinen bir kişinin olaysız vefat haberi mi? (başlıktan; değilse null) */
export function obituaryOf(headline: string | null | undefined, summary?: string | null): Obituary | null {
  const h = one(headline ?? '')
  const s = one(summary ?? '')
  if (!new RegExp(DEATH, 'iu').test(h) || NOT_OBITUARY.test(`${h} ${s}`)) return null
  const m = new RegExp(`(${NAME})(?:,?\\s+\\d{2,3}\\s+yaşında(?:yken)?)?,?\\s+(?:[\\p{Ll}]+\\s+){0,4}?${DEATH}`, 'u').exec(h)
  const name = m?.[1]?.replace(TITLES, '')
  if (!name || !/\s/.test(name)) return null
  // «usta sanatçı X» ile «ses sanatçısı X» birlikte geçerse daha açık olanı yazılır
  const roles = KIN.test(h) ? [] : [...`${h}. ${s}`.matchAll(new RegExp(`${B}(${ARTIST})\\s+(?:${name})${E}`, 'giu'))].map((x) => one(x[1]!).toLocaleLowerCase('tr-TR')).sort((a, b) => b.length - a.length)
  return { name, artist: roles[0] ? cap(roles[0]) : null }
}

/** «1948 – 2026» yalnız metinde yazıyorsa ya da doğum yılı ile yaş birbirini doğruluyorsa; yoksa «85 yaşında». */
function lifeYears(text: string, headline: string, name: string, dateLabel?: string | null): string | undefined {
  const r = /\(?((?:18|19|20)\d\d)\s*[-–]\s*((?:19|20)\d\d)\)?/u.exec(text)
  if (r && Number(r[2]) - Number(r[1]) > 10 && Number(r[2]) - Number(r[1]) < 115) return `${r[1]} – ${r[2]}`
  const age = /(\d{2,3})\s+yaşında(?:yken|ki)?/u.exec(text)?.[1]
  const now = /(20\d\d)/.exec(dateLabel ?? '')?.[1]
  const born = text.split(/(?<=[.!?])\s+/u).find((x) => /doğ(?:du|an|umlu|muş)/u.test(x) && x.includes(last(name)))
  const year = born ? /((?:18|19|20)\d\d)/u.exec(born)?.[1] : null
  if (age && year && now && [0, 1].includes(Number(now) - Number(year) - Number(age))) return `${year} – ${now}`
  return age && !new RegExp(`${age}\\s+yaş`, 'u').test(headline) ? `${age} yaşında` : undefined
}

// ---------------------------------------------------------------- söz sahibi

type SpeakerKind = 'coach' | 'pundit' | 'other'
export type Statement = { quote: string; name: string; role: string | null; kind: SpeakerKind | null }
const ROLE_RE: Array<[RegExp, SpeakerKind]> = [
  [new RegExp(`((?:${WORD}\\s+){1,3})(?:Teknik\\s+Direktörü|teknik\\s+direktörü)\\s+(${NAME})`, 'u'), 'coach'],
  [new RegExp(`(?:[Tt]eknik\\s+[Dd]irektör|[Bb]aşantrenör(?:ü)?)\\s+(${NAME})`, 'u'), 'coach'],
  [new RegExp(`((?:[Ff]utbol\\s+|[Ss]por\\s+)?[Yy]orumcusu|[Yy]orumcu|[Ss]por\\s+yazarı|[Ee]ski\\s+hakem)\\s+(${NAME})`, 'u'), 'pundit'],
  [new RegExp(`((?:${WORD}\\s+){1,3}(?:Başkanı|Kaptanı))\\s+(${NAME})`, 'u'), 'other'],
]
function speakersIn(text: string): Array<{ name: string; role: string; kind: SpeakerKind }> {
  const out: Array<{ name: string; role: string; kind: SpeakerKind }> = []
  for (const [re, kind] of ROLE_RE) for (const m of text.matchAll(new RegExp(re.source, 'gu'))) {
    const name = one(m[m.length - 1]!)
    const role = m.length === 3 ? (kind === 'coach' ? `${one(m[1]!)} Teknik Direktörü` : cap(one(m[1]!))) : 'Teknik direktör'
    if (!out.some((o) => o.name === name)) out.push({ name, role, kind })
  }
  return out
}

const QUOTE_MAX = 150
/** Tırnak içi söz uzunsa ilk tam cümlesi; o da uzunsa kullanılmaz (söz kısaltılmaz, değiştirilmez). */
function usableQuote(q: string): string | null {
  const t = bare(q)
  if (t.length >= 12 && t.length <= QUOTE_MAX) return t
  const f = bare(t.split(/(?<=[.!?])\s+/u)[0] ?? '')
  return f.length >= 20 && f.length <= QUOTE_MAX ? f : null
}

/** «Riera: "Ben sihirbaz değilim"» → söz, kişi, unvan. Söz ile kişi açıkça bağlı değilse null. */
export function statementOf(headline: string, body: string, facts?: Pick<KalipFacts, 'quote'>): Statement | null {
  const people = speakersIn(`${headline}.\n${body}`)
  const person = (n: string) => {
    const p = people.find((x) => last(x.name) === last(n))
    const full = p?.name ?? (n.includes(' ') ? n : new RegExp(`${B}(${WORD}\\s+(?:${WORD}\\s+)?${last(n)})${E}`, 'u').exec(body)?.[1]) ?? n
    // unvan isme karışmasın: «Bakanı Yair Lapid» → Yair Lapid
    const plain = full.replace(/^(?:(?:Cumhurbaşkanı|Başbakan|Başbakanı|Bakan|Bakanı|Milletvekili|Başkan|Başkanı|Prof|Dr)\.?\s+)+(?=\S+\s)/u, '')
    return { name: plain, role: p?.role ?? null, kind: p?.kind ?? null }
  }
  const colon = /^([^:“"]{3,60}):\s*(.+)$/u.exec(one(headline))
  if (colon && new RegExp(`^(?:[\\p{L}]+\\s+)*${WORD}$`, 'u').test(colon[1]!.trim())) {
    const p = person(colon[1]!.trim())
    // tek sözcüklük «Flaş:», «Analiz:» kişi değildir: metinde adı soyadı geçmeli
    if (p.name.includes(' ')) { const quote = usableQuote(colon[2]!); if (quote) return { quote, ...p } }
  }
  const inHead = /[“"«]([^”"»]{12,})[”"»]/u.exec(headline)
  const named = people.find((p) => headline.includes(last(p.name)))
  if (inHead && named) { const quote = usableQuote(inHead[1]!); if (quote) return { quote, ...named } }
  if (facts?.quote?.who) { const quote = usableQuote(facts.quote.text); if (quote) return { quote, ...person(facts.quote.who) } }
  return null
}

/** Fosforlu kalemle işaretlenecek söz: yan yana en uzun iki sözcük (son sözcük — fiil — hariç). */
export function markOf(quote: string): string | undefined {
  const w = quote.split(' ')
  let best = ''
  for (let i = 0; i + 2 < w.length; i++) {
    if (/[,;:.!?]$/u.test(w[i]!) || [w[i]!, w[i + 1]!].some((x) => x.replace(/[^\p{L}]/gu, '').length < 5)) continue
    const p = `${w[i]} ${w[i + 1]!.replace(/[,;:.!?]+$/u, '')}`
    if (p.length > best.length) best = p
  }
  return best || undefined
}

// ---------------------------------------------------------------- futbol listeleri

const TEAM = '\\p{Lu}[\\p{L}.]*(?:\\s+(?:\\p{Lu}[\\p{L}.]*|\\d{2,4})){0,3}'
/** Metin parçaları: satır, virgül, noktalı virgül ve cümle sonu. Parçanın TAMAMI eşleşmeli; cümle içinden takım adı tahmin edilmez. */
const segments = (text: string) => text.split(/[\n;,]|\.\s+(?=[\p{Lu}\d])|\.$/u).map((x) => one(x).replace(/^[-*•–]\s*/u, '').replace(/\.$/u, '')).filter(Boolean)
const DAY_HEAD = new RegExp(`^(?:\\d{1,2}\\s+(?:${MONTHS})\\s*)?(${DAYS})(?:\\s+günü)?(?:\\s*[:–-]\\s*|\\s+|$)`, 'u')
const TIME = '(?:saat\\s+)?([01]?\\d|2[0-3])[.:]([0-5]\\d)'
const notTeam = (s: string) => new RegExp(`^(?:${DAYS}|${MONTHS}|Saat|Maç|Hafta)${E}`, 'u').test(s)

export function fixturesIn(text: string): TopicRow[] {
  const out: TopicRow[] = []
  let day: string | undefined
  const f1 = new RegExp(`^${TIME}\\s*[:–-]?\\s*(${TEAM})\\s*[-–]\\s*(${TEAM})$`, 'u')
  const f2 = new RegExp(`^(${TEAM})\\s*[-–]\\s*(${TEAM})\\s*[:(–-]?\\s*${TIME}\\)?$`, 'u')
  for (let s of segments(text)) {
    const d = DAY_HEAD.exec(s)
    if (d) { day = d[1]; s = s.slice(d[0].length) }
    const a = f1.exec(s), b = a ? null : f2.exec(s)
    const r = a ? { a: a[3]!, b: a[4]!, time: `${a[1]!.padStart(2, '0')}.${a[2]}` } : b ? { a: b[1]!, b: b[2]!, time: `${b[3]!.padStart(2, '0')}.${b[4]}` } : null
    if (!r || notTeam(r.a) || notTeam(r.b) || out.some((o) => o.a === r.a && o.b === r.b)) continue
    out.push({ ...r, ...(day ? { day } : {}) })
  }
  return out
}

export function resultsIn(text: string): TopicRow[] {
  const out: TopicRow[] = []
  const r1 = new RegExp(`^(${TEAM})\\s*[:–-]?\\s*(\\d{1,3})\\s*[-–]\\s*(\\d{1,3})\\s*[:–-]?\\s*(${TEAM})$`, 'u')
  const r2 = new RegExp(`^(${TEAM})\\s*[-–]\\s*(${TEAM})\\s*[:(–-]?\\s*(\\d{1,3})\\s*[-–]\\s*(\\d{1,3})\\)?$`, 'u')
  for (let s of segments(text)) {
    s = s.replace(DAY_HEAD, '')
    const a = r1.exec(s), b = a ? null : r2.exec(s)
    const r = a ? { a: a[1]!, b: a[4]!, sa: Number(a[2]), sb: Number(a[3]) } : b ? { a: b[1]!, b: b[2]!, sa: Number(b[3]), sb: Number(b[4]) } : null
    if (!r || notTeam(r.a) || notTeam(r.b) || out.some((o) => o.a === r.a && o.b === r.b)) continue
    out.push(r)
  }
  return out
}

const CLUB = "\\p{Lu}[\\p{L}\\p{M}.]*(?:[-\\s]+(?:\\p{Lu}[\\p{L}\\p{M}.]*|\\d{2,4}))*"
const SUFFIX = "(?:['’]\\p{L}+|\\s+(?:deplasmanında|karşısında|evinde|sahasında))"
const FILLER = "(?:\\s+\\p{Ll}[\\p{L}\\p{M}]*){0,4}"
const WIN_V = 'yen(?:di|erek|erken|mişti|diği)|mağlup\\s+et(?:ti|ti\\p{L}*|erek|erken)|geçti|devirdi|kazandı|kazanırken|kazanarak'
const LOSE_V = 'yenil(?:di|erek|irken|mesine)|kaybet(?:ti|erek|irken|mesine)|mağlup\\s+ol(?:du|arak|urken|masına)'
/**
 * Cümle içindeki sonuçlar: «Monaco, Lincoln Red Imps'i 6-0 yenerken», «Braga ise Egnatia'yı 4-2 mağlup etti»,
 * «Ajax, taraftarı önünde Getafe'ye 2-1 kaybetti», «Panathinaikos ile Brighton 1-1 berabere kaldı»,
 * «Midtjylland–Hajduk Split ve Inter Escaldes–Aarhus maçları golsüz tamamlandı», «aynı skorla kazandı».
 * Özne ile rakibin sınırı virgül, «ise», «ile» ya da çizgiyle belli olmalı; «dört golle yendi» gibi skorsuz cümle yazılmaz.
 */
export function resultsProse(text: string): TopicRow[] {
  const out: TopicRow[] = []
  let last: [number, number] | null = null
  const add = (a: string, b: string, sa: number, sb: number) => {
    a = one(a); b = one(b)
    if (!a || !b || a === b || notTeam(a) || notTeam(b) || out.some((o) => o.a === a && o.b === b)) return
    out.push({ a, b, sa, sb })
  }
  const head = `(?:^|\\s)(${CLUB})(?:,|\\s+ise)`
  const win = new RegExp(`${head}${FILLER}\\s+(${CLUB})${SUFFIX}${FILLER}\\s+(?:(\\d{1,2})\\s*[-–]\\s*(\\d{1,2})|aynı\\s+skorla)\\s+(?:${WIN_V})`, 'u')
  const lose = new RegExp(`${head}${FILLER}\\s+(${CLUB})${SUFFIX}${FILLER}\\s+(\\d{1,2})\\s*[-–]\\s*(\\d{1,2})\\s+(?:${LOSE_V})`, 'u')
  const draw = new RegExp(`(?:^|\\s)(${CLUB})\\s+ile\\s+(${CLUB})${FILLER}\\s+(\\d{1,2})\\s*[-–]\\s*(\\d{1,2})\\s+berabere`, 'u')
  const nil = new RegExp(`(${CLUB})\\s*[–—]\\s*(${CLUB})(?=\\s+ve\\s|\\s+maç|\\s*,)`, 'gu')
  for (const sent of text.split(/(?<!\d)[.!?](?:\s+|$)|\n+/u)) {
    if (/golsüz/iu.test(sent)) for (const m of sent.matchAll(nil)) add(m[1]!, m[2]!, 0, 0)
    // bağlaçta böl: «… 6-0 yenerken Riga, …», «… 5-1 geçti, Atalanta …»
    for (const part of sent.split(new RegExp(`(?<=\\s(?:${WIN_V}|${LOSE_V}))[\\s,]+`, 'u'))) {
      const w = win.exec(part), l = w ? null : lose.exec(part), d = w || l ? null : draw.exec(part)
      if (w) {
        const sc: [number, number] | null = w[3] ? [Math.max(+w[3], +w[4]!), Math.min(+w[3], +w[4]!)] : last
        if (sc && sc[0] > sc[1]) { add(w[1]!, w[2]!, sc[0], sc[1]); last = sc }
      } else if (l) {
        const hi = Math.max(+l[3]!, +l[4]!), lo = Math.min(+l[3]!, +l[4]!)
        if (hi > lo) { add(l[1]!, l[2]!, lo, hi); last = [hi, lo] }
      } else if (d && d[3] === d[4]) add(d[1]!, d[2]!, +d[3]!, +d[4]!)
    }
  }
  return out
}

/** Puan durumu: satırlar sıra numarasıyla 1'den başlayıp sırayla gitmeli. Sütun anlamı başlık satırından okunur; yoksa yalnız puan. */
export function standingsIn(text: string): { heads: string[]; rows: TopicRow[] } | null {
  let heads: string[] = []
  const rows: Array<{ a: string; nums: string[] }> = []
  const line = new RegExp(`^(\\d{1,2})[.)]?\\s*[-–|]?\\s*(${TEAM.replace('|\\d{2,4}', '')})\\s*[:|–-]?\\s*((?:[+\\-−]?\\d{1,3}[\\s|]*)+)(?:puan)?\\.?$`, 'u')
  for (const l of text.split(/\n|;/u).map(one).filter(Boolean)) {
    const h = l.split(/[\s|]+/u).filter((x) => /^(?:O|G|B|M|A|Y|AV|P|OM)$/u.test(x))
    if (h.length >= 3 && h.includes('P') && !/\d/.test(l)) { heads = h; continue }
    const m = line.exec(l)
    if (!m || Number(m[1]) !== rows.length + 1) continue
    rows.push({ a: one(m[2]!), nums: m[3]!.trim().split(/[\s|]+/u) })
  }
  if (rows.length < 4) return null
  const full = heads.length > 0 && rows.every((r) => r.nums.length === heads.length)
  if (!full && !rows.every((r) => r.nums.length === 1)) return null
  const pts = rows.map((r) => Number(full ? r.nums[heads.indexOf('P')] : r.nums[0]))
  // puanlar azalarak gitmiyorsa tablo yanlış okunmuştur
  if (pts.some((p, i) => !Number.isFinite(p) || (i > 0 && p > pts[i - 1]!))) return null
  const keep = full ? ['O', 'AV', 'P'].filter((k) => heads.includes(k)) : ['P']
  return { heads: keep, rows: rows.map((r) => ({ a: r.a, cells: full ? keep.map((k) => r.nums[heads.indexOf(k)]!) : [r.nums[0]!] })) }
}

const LEAGUE = /(Süper Lig|(?:TFF\s+)?1\. Lig|Premier Lig|La Liga|Serie A|Bundesliga|Ligue 1|Şampiyonlar Ligi|Avrupa Ligi|Konferans Ligi|Sultanlar Ligi|Efeler Ligi)/u
export function leagueLabel(text: string): string | null {
  const l = LEAGUE.exec(text)?.[1]
  const w = /(\d{1,2})(?:\.|['’]\p{L}+)\s*hafta/u.exec(text)?.[1]
  return l ? (w ? `${l} · ${w}. hafta` : l) : w ? `${w}. hafta` : null
}

const STATS: Array<[string, string]> = [
  ['topla\\s+oynama', 'Topla oynama (%)'], ['isabetli\\s+şut', 'İsabetli şut'], ['(?<!isabetli\\s)şut', 'Şut'],
  ['köşe\\s+vuruşu|korner', 'Köşe vuruşu'], ['pas\\s+isabeti', 'Pas isabeti (%)'], ['faul', 'Faul'],
]
/** «Topla oynama: yüzde 58 - 42», «isabetli şut 9-4»: yalnız adı bilinen istatistik ve hemen ardından iki sayı. */
function statsIn(text: string): Array<[string, number, number]> {
  const out: Array<[string, number, number]> = []
  for (const [re, name] of STATS) {
    const m = new RegExp(`(?:${re})(?:\\s+(?:oranı|sayısı))?\\s*[:(]?\\s*(?:%|yüzde\\s+)?(\\d{1,2})\\s*[-–]\\s*%?(\\d{1,2})(?![\\d.])`, 'iu').exec(text)
    if (m) out.push([name, Number(m[1]), Number(m[2])])
  }
  return out.slice(0, 3)
}

/** «Goller: Arslan 12, Er 47 (Boğaz FK), Demir 55 (Karadeniz SK)» → takım başına gol listesi; yalnız bu biçimde. */
function goalsIn(text: string, home: string, away: string): [string[], string[]] | undefined {
  const m = /Gol(?:ler)?\s*:\s*([^\n]+)/u.exec(text)
  if (!m) return undefined
  const side = (t: string) => {
    const g = new RegExp(`([^()]+)\\(\\s*${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\)`, 'iu').exec(m[1]!)
    return (g?.[1] ?? '').split(/,|\sve\s/u).map((x) => bare(x)).filter((x) => /^\p{Lu}[\p{L}. ]*\s\d{1,3}/u.test(x)).map((x) => x.replace(/(\d{1,3})[^\d]*$/u, '$1’'))
  }
  const g: [string[], string[]] = [side(home), side(away)]
  return g[0].length + g[1].length ? g : undefined
}

const GOAL_CUE = /\bgol|öne\s+geçir|öne\s+geçti|eşitle|farkı\s+(?:açtı|ikiye|üçe|dörde)|skoru\s+(?:ilan|belirle|\d)|ağlara|filelere|topu\s+ağlar/iu
const NOT_GOAL = /kırmızı\s+kart|sarı\s+kart|kaçırdı|iptal|ofsayt|direğe|direkten|kurtardı|yakalad|yakalayamad/iu
const NAME_STOP = new Set(['Maçın', 'Maç', 'Maçta', 'İlk', 'İkinci', 'Karşılaşmanın', 'Karşılaşmada', 'Mücadelenin', 'Mücadelede', 'Ev', 'Konuk', 'Konferans', 'Ligi', 'Lig', 'UEFA', 'Süper', 'Şampiyonlar', 'Avrupa', 'Türkiye', 'Kupası', 'Bu', 'Ardından', 'Son', 'Dakikalar', 'Uzatma', 'Penaltıdan', 'Penaltı'])

/**
 * Cümle içindeki goller: «Maçın 43. dakikasında Folcarelli, Trabzonspor'u öne geçirdi», «Kızılyıldız 64. dakikada
 * Bamba Dieng ile skoru eşitledi», «Tomás Händel'in 85. dakikadaki golü…». Her gol cümlesinde tek oyuncu adı ve dakika
 * olmalı; takımı yazılmayan gol, skora göre eksik kalan takıma verilir. Toplam gol skorla birebir tutmazsa, kendi kalesine
 * gol ya da belirsiz cümle varsa hiçbir şey yazılmaz (uydurma yok).
 */
export function proseGoals(text: string, home: string, away: string, sa: number, sb: number): [string[], string[]] | undefined {
  if (sa + sb === 0 || sa + sb > 8 || /kendi\s+kalesine/iu.test(text)) return undefined
  const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const teamRe = (t: string) => new RegExp(`(?<![\\p{L}])${esc(t)}(?:['’]\\p{L}+)?(?![\\p{L}])(\\s+(?:ağlarına|kalesine|filelerine))?`, 'iu')
  const goals: Array<{ min: number; label: string; side: 0 | 1 | null }> = []
  for (const raw of text.split(/(?<![\d+])[.!?]\s+|\n+/u)) {
    const sent = raw.trim()
    const mm = /(\d{1,3})(?:\s*\+\s*(\d{1,2}))?\.\s*dakika/iu.exec(sent)
    if (!mm || !GOAL_CUE.test(sent) || NOT_GOAL.test(sent)) continue
    const mins = [...sent.matchAll(/(\d{1,3})(?:\s*\+\s*\d{1,2})?\.\s*dakika/giu)]
    if (mins.length !== 1) return undefined
    const names = [...sent.matchAll(/(?<![\p{L}'’])(\p{Lu}[\p{Ll}\p{M}]+(?:[-\s]+\p{Lu}[\p{Ll}\p{M}]+){0,2})(?:['’]\p{L}+)?/gu)]
      .map((x) => x[1]!.split(/\s+/u).filter((w) => !NAME_STOP.has(w)).join(' '))
      .filter((n) => n && !teamRe(n).test(home) && !teamRe(n).test(away) && !new RegExp(`^${esc(n)}$`, 'iu').test(home) && !new RegExp(`^${esc(n)}$`, 'iu').test(away))
      .filter((n) => !home.includes(n) && !away.includes(n))
    const uniq = [...new Set(names)]
    if (uniq.length !== 1) return undefined
    const th = teamRe(home).exec(sent), ta = teamRe(away).exec(sent)
    let side: 0 | 1 | null = null
    if (th && !ta) side = th[1] ? 1 : 0
    else if (ta && !th) side = ta[1] ? 0 : 1
    else if (th && ta) return undefined
    const min = Number(mm[1]) + (mm[2] ? Number(mm[2]) / 100 : 0)
    if (goals.some((g) => g.min === min)) continue
    goals.push({ min, label: `${uniq[0]} ${mm[1]}${mm[2] ? `+${mm[2]}` : ''}’`, side })
  }
  if (goals.length !== sa + sb) return undefined
  const need = [sa - goals.filter((g) => g.side === 0).length, sb - goals.filter((g) => g.side === 1).length]
  if (need[0]! < 0 || need[1]! < 0) return undefined
  const open = goals.filter((g) => g.side === null)
  if (open.length && need[0]! > 0 && need[1]! > 0) return undefined
  for (const g of open) g.side = need[0]! > 0 ? 0 : 1
  goals.sort((a, b) => a.min - b.min)
  return [goals.filter((g) => g.side === 0).map((g) => g.label), goals.filter((g) => g.side === 1).map((g) => g.label)]
}

// ---------------------------------------------------------------- transfer

const CLUBS = [
  'Galatasaray', 'Fenerbahçe', 'Beşiktaş', 'Trabzonspor', 'Başakşehir', 'Samsunspor', 'Göztepe', 'Konyaspor', 'Alanyaspor', 'Antalyaspor', 'Kayserispor', 'Gaziantep FK', 'Çaykur Rizespor', 'Rizespor',
  'Kasımpaşa', 'Eyüpspor', 'Kocaelispor', 'Gençlerbirliği', 'Fatih Karagümrük', 'Çorum FK', 'Amedspor', 'Erzurumspor', 'Bodrum FK', 'Sivasspor', 'Hatayspor', 'Adana Demirspor', 'Ankaragücü', 'Bursaspor',
  'Sakaryaspor', 'Boluspor', 'Manisa FK', 'Sarıyer', 'Ümraniyespor', 'Pendikspor', 'Iğdır FK', 'Esenler Erokspor', 'Bandırmaspor', 'İstanbulspor', 'Altay', 'Eskişehirspor', 'Denizlispor', 'Giresunspor',
  'Real Madrid', 'Barcelona', 'Atletico Madrid', 'Sevilla', 'Valencia', 'Villarreal', 'Real Sociedad', 'Real Betis', 'Celta Vigo', 'Manchester City', 'Manchester United', 'Liverpool', 'Chelsea', 'Arsenal', 'Tottenham',
  'Newcastle', 'Aston Villa', 'West Ham', 'Everton', 'Brighton', 'Fulham', 'Crystal Palace', 'Nottingham Forest', 'Wolverhampton', 'Leeds United', 'Juventus', 'Inter', 'Milan', 'Roma', 'Napoli', 'Lazio', 'Fiorentina', 'Atalanta', 'Bologna', 'Torino',
  'Bayern Münih', 'Borussia Dortmund', 'Bayer Leverkusen', 'Leipzig', 'Stuttgart', 'Eintracht Frankfurt', 'Wolfsburg', 'Schalke', 'PSG', 'Marsilya', 'Lyon', 'Monaco', 'Lille', 'Nice', 'Ajax', 'PSV', 'Feyenoord', 'Benfica', 'Porto', 'Sporting',
  'Celtic', 'Rangers', 'Club Brugge', 'Anderlecht', 'Zenit', 'Spartak Moskova', 'Shakhtar', 'Olympiakos', 'Panathinaikos', 'PAOK', 'AEK', 'Kızılyıldız', 'Partizan', 'Al Nassr', 'Al Hilal', 'Al Ittihad', 'Al Ahli', 'Inter Miami',
].sort((a, b) => b.length - a.length).join('|')
/** Tamamlanmış transfer. Söylenti, ilgi ya da liste haberinde «şu kulüpten şu kulübe» bandına isim yazılmaz. */
const DONE = /transfer\s+etti|kadrosuna\s+(?:kattı|dahil\s+etti)|renklerine\s+bağladı|imzayı\s+attı|imza\s+attı|sözleşme\s+imzaladı|transfer\s+oldu/iu
const DOUBT = /iddia|gündem|ilgilen|listesin|an\s+meselesi|yakın|görüşme|teklif|istiyor|mı\?|mi\?/iu
const TR_NUM: Record<string, string> = { bir: '1', iki: '2', üç: '3', dört: '4', beş: '5' }

function transferOf(headline: string, text: string): Pick<TopicContent, 'from' | 'to' | 'facts'> {
  const facts: Array<[string, string]> = []
  const doubt = DOUBT.test(headline)
  const yrs = doubt ? null : /(?<![\d.,])(\d(?:[.,]5)?|bir|iki|üç|dört|beş)\s*(?:yıllığına|yıllık\s+(?:yeni\s+)?(?:sözleşme|imza|anlaşma|kontrat))/iu.exec(text)
  if (yrs) facts.push([`${TR_NUM[yrs[1]!.toLocaleLowerCase('tr-TR')] ?? yrs[1]} yıl`, 'sözleşme'])
  const MONEY = '(\\d+(?:[.,]\\d+)?)\\s*(milyon|bin)?\\s*(euro|avro|dolar|TL|lira)'
  const fee = doubt ? null : new RegExp(`${MONEY}\\p{L}*\\s+(?:\\p{Ll}+\\s+){0,2}bonservis`, 'iu').exec(text) ?? new RegExp(`bonservis\\p{L}*\\s+(?:\\p{Ll}+\\s+){0,3}${MONEY}`, 'iu').exec(text)
  if (fee) { const u = fee[3]!.toLocaleLowerCase('tr-TR'); facts.push([`${fee[1]}${fee[2] ? ` ${fee[2]}` : ''} ${/euro|avro/.test(u) ? '€' : u === 'dolar' ? '$' : 'TL'}`, 'bonservis']) }
  const age = /(\d{2})\s+yaşındaki\s+(?:\p{L}+\s+){0,3}?(?:futbolcu|oyuncu|kaleci|stoper|bek|golcü|santrfor|forvet|orta\s+saha|kanat|sol|sağ|milli)/iu.exec(text)
  if (age) facts.push([age[1]!, 'yaşında'])
  const out: Pick<TopicContent, 'from' | 'to' | 'facts'> = facts.length ? { facts } : {}
  if (!DONE.test(headline) || doubt) return out
  const from = new RegExp(`${B}(${CLUBS})['’](?:dan|den|tan|ten)${E}`, 'u').exec(headline)?.[1]
  const m = new RegExp(`^(${CLUBS})(?:,|\\s)|${B}(${CLUBS})['’](?:y?a|y?e)${E}`, 'u').exec(headline)
  const to = m?.[1] ?? m?.[2]
  return to && to !== from ? { ...out, to, ...(from ? { from } : {}) } : out
}

// ---------------------------------------------------------------- dizi, burç, bilim, festival

const CHANNEL = 'Netflix|Disney\\+|Amazon Prime Video|Prime Video|Apple TV|HBO Max|BluTV|Gain|Exxen|Tabii|TRT 1|TRT|Kanal D|Show TV|ATV|Star TV|NOW|TV8'
const NOT_TITLE = new RegExp(`^(?:(?:${CHANNEL}|Yeni|Ünlü|Son|Bu|Popüler|Sevilen|Fenomen|Türk|Kore|Mini|Dijital|Gençlik|Polisiye|Komedi|Dram|Reyting|Bir|Merakla|İlk|O|Hangi)\\s+)+`, 'u')
export function seriesName(headline: string, body: string): string | null {
  for (const t of [headline, body]) {
    const q = /(?<!\p{L})[“"«‘']([^”"»’'\n]{2,40})[”"»’']\s+(?:adlı\s+|isimli\s+)?dizi/u.exec(t)
    if (q) return bare(q[1]!)
    for (const m of t.matchAll(/((?:\p{Lu}[\p{L}\d]*\s+){1,5})dizisi/gu)) {
      const n = `${one(m[1]!)} `.replace(NOT_TITLE, '').trim()
      if (n) return n
    }
  }
  return null
}

export const SIGNS = ['Koç', 'Boğa', 'İkizler', 'Yengeç', 'Aslan', 'Başak', 'Terazi', 'Akrep', 'Yay', 'Oğlak', 'Kova', 'Balık'] as const
/** Metindeki burçlar (yalnız astroloji haberinde çağrılır; «aslan», «yay», «kova» başka anlama da gelir). */
export const signsIn = (text: string): string[] => SIGNS.filter((s) => new RegExp(`${B}${s}${E}`, 'u').test(text))

function bigMeasure(text: string): [string, string] | undefined {
  const m = /(?<![\d.,])((?:\d{1,3}(?:\.\d{3})+|\d+(?:,\d+)?)(?:\s+(?:milyar|milyon|bin)(?:\s+\d{1,3})?)?)\s+(ışık\s+yılı|kilometre|metre|ton|kilogram|yıllık|yıl\s+önce|derece|tür|gezegen|yıldız|galaksi)/iu.exec(text)
  return m ? [one(m[1]!), one(m[2]!).toLocaleLowerCase('tr-TR')] : undefined
}

function eventDate(text: string): [string, string] | undefined {
  const r = new RegExp(`(\\d{1,2})\\s*[-–]\\s*(\\d{1,2})\\s+(${MONTHS})`, 'u').exec(text)
  if (r) return [`${r[1]}-${r[2]}`, r[3]!]
  for (const s of text.split(/(?<=[.!?])\s+|\n/u)) {
    const m = new RegExp(`(?<![\\d.])(\\d{1,2})\\s+(${MONTHS})`, 'u').exec(s)
    if (m && /başla|başlı|düzenlen|yapıl|gerçekleş|açıl|buluş|sahne/u.test(s)) return [m[1]!, m[2]!]
  }
  return undefined
}

// ---------------------------------------------------------------- hepsi

/** Zorunlu bilgisi haberde olmayan tasarımın yerine çizilen tasarım (kendisi de çizilemezse bir sonraki). */
export const TOPIC_FALLBACK = {
  sanatci_vefat: 'vefat', vefat: 'gundem', transfer: 'futbol', teknik_direktor: 'futbol', mac_analizi: 'futbol', mac_sonucu: 'futbol', haftanin_maclari: 'futbol', puan_durumu: 'futbol', toplu_sonuclar: 'futbol',
  yorumcu: 'mac_analizi', dizi: 'sinema', burc: 'astroloji', bilim: 'teknoloji', festival: 'etkinlik', cerceve_galeri: 'gundem', cerceve_kose: 'gundem', cerceve_baski: 'gundem',
} as const satisfies Record<TopicId, string>

const ROWS_MIN = 3
/** Tasarımın içeriği; zorunlu bilgi haberde yoksa null (çağıran yedek tasarımı çizer). */
export function topicContent(id: TopicId, e: TopicInput): TopicContent | null {
  const headline = one(e.headline), summary = one(e.summary ?? '')
  const source = (e.source ?? '').trim() || e.facts.sentences.join('\n')
  const text = `${headline}.\n${summary}\n${source}`
  const base = (label: string): TopicContent => ({ label, headline })
  switch (id) {
    case 'vefat':
    case 'sanatci_vefat': {
      const o = obituaryOf(headline, summary)
      const years = o ? lifeYears(text, headline, o.name, e.dateLabel) : undefined
      if (id === 'vefat') return { ...base('Vefat'), ...(years ? { years } : {}) }
      if (!o) return null
      return { ...base(o.artist ? 'Sanat dünyasının kaybı' : 'Vefat'), name: o.name, ...(years ? { years } : {}), ...(o.artist ? { role: o.artist } : {}) }
    }
    case 'transfer': return { ...base('Transfer'), ...transferOf(headline, text) }
    case 'teknik_direktor':
    case 'yorumcu': {
      const s = statementOf(headline, `${summary}\n${source}`, e.facts)
      if (!s) return null
      const mark = id === 'yorumcu' ? markOf(s.quote) : undefined
      return { ...base(id === 'yorumcu' ? 'Yorum' : 'Açıklama'), quote: s.quote, name: s.name, ...(s.role ? { role: s.role } : {}), ...(mark ? { mark } : {}) }
    }
    case 'mac_analizi': {
      const stats = e.facts.teams ? statsIn(text) : []
      return { ...base('Maç analizi'), ...(stats.length && e.facts.teams ? { stats, teams: e.facts.teams } : {}) }
    }
    case 'mac_sonucu': {
      const s = parseScore(headline) ?? e.facts.score
      if (!s?.home || !s.away) return null
      const goals = goalsIn(source, s.home, s.away) ?? proseGoals(`${summary}\n${source}`, s.home, s.away, s.a, s.b)
      return { ...base(leagueLabel(text) ?? 'Maç sonucu'), home: s.home, away: s.away, sa: s.a, sb: s.b, ...(goals ? { goals } : {}) }
    }
    case 'haftanin_maclari': {
      const rows = fixturesIn(source)
      return { label: leagueLabel(text) ?? e.category, headline: 'Haftanın maçları', rows: rows.length >= ROWS_MIN ? rows : [], story: headline }
    }
    case 'toplu_sonuclar': {
      const rows = resultsIn(source)
      if (rows.length < ROWS_MIN) for (const r of resultsProse(`${summary}\n${source}`)) if (!rows.some((o) => o.a === r.a && o.b === r.b)) rows.push(r)
      return { label: leagueLabel(text) ?? e.category, headline: 'Toplu sonuçlar', rows: rows.length >= ROWS_MIN ? rows : [], story: headline }
    }
    case 'puan_durumu': {
      const t = standingsIn(source)
      return t ? { label: leagueLabel(text) ?? e.category, headline: 'Puan durumu', ...t } : { label: leagueLabel(text) ?? e.category, headline: 'Puan durumu', rows: [], story: headline }
    }
    case 'dizi': {
      const name = seriesName(headline, `${summary}\n${source}`)
      if (!name) return null
      const when = new RegExp(`${B}(${DAYS})(?:\\s+(?:günü|akşamı))?(?:\\s+saat)?\\s+([01]?\\d|2[0-3])[.:]([0-5]\\d)`, 'u').exec(text)
      const meta = [
        /yeni\s+bölüm/iu.test(text) ? 'Yeni bölüm' : new RegExp(`${B}(${CHANNEL})${E}`, 'u').exec(text)?.[1],
        /(\d{1,2})\.\s*sezon/u.exec(text)?.[0] ?? /(\d{1,3})\.\s*bölüm/u.exec(text)?.[0],
        when ? `${when[1]} ${when[2]}.${when[3]}` : undefined,
      ].filter((x): x is string => !!x)
      return { ...base('Dizi'), name, ...(meta.length ? { meta } : {}) }
    }
    case 'burc': {
      const inHead = signsIn(headline), all = inHead.length ? inHead : signsIn(summary)
      const label = /haftalık/iu.test(text) ? 'Haftalık yorum' : /aylık/iu.test(text) ? 'Aylık yorum' : /günlük|bugün/iu.test(text) ? 'Günlük yorum' : 'Astroloji'
      return { ...base(label), ...(all.length === 1 ? { sign: all[0] } : {}) }
    }
    case 'bilim': { const big = bigMeasure(`${headline}. ${summary}`); return { ...base('Bilim'), ...(big ? { big } : {}) } }
    case 'festival': { const date = eventDate(text); return { ...base(/şenli[kğ]/iu.test(headline) ? 'Şenlik' : 'Festival'), ...(date ? { date } : {}) } }
    case 'cerceve_baski': { const m = new RegExp(`(${MONTHS})\\s+(20\\d\\d)`, 'u').exec(e.dateLabel ?? ''); return { ...base(e.category), ...(m ? { meta: [`${m[1]} ${m[2]}`] } : {}) } }
    default: return base(e.category)
  }
}
