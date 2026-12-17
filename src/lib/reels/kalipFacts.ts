/**
 * KALIP ŞABLONLARI — haber metninden kural tabanlı bilgi (10 Ara 2026). Saf modül, I/O yok, ücretsiz.
 * Uydurma yok: metinde geçmeyen rakam, saat, isim, il üretilmez. Bulunamayan alan boş kalır; düzen
 * (newsStyles9) o alanı çizmez ya da daha sade düzene düşer.
 */
import { TURKEY_PROVINCE_PATHS } from '@/constants/turkeyProvincePaths'
import { sentencesOf, shorten, timelineSteps, type TimelineStep } from './asayisFacts'
import { PROVINCE_PLATES, resolveKonumPlace, type KonumPlace } from './konumLook'
import { parseScore } from './scoreParse'

export type Dir = 'up' | 'down' | null
export type KalipNum = { value: string; label: string; dir: Dir; kind: 'pct' | 'money' | 'unit' | 'count' | 'mag' | 'temp' }

export type KalipFacts = {
  /** başlık dışındaki cümleler */
  sentences: string[]
  /** liste maddeleri (kısaltılmış cümleler, en çok 5) */
  items: string[]
  /** saatli adımlar (yalnız metinde saat varsa) */
  steps: TimelineStep[]
  nums: KalipNum[]
  score: { home: string | null; away: string | null; a: number; b: number } | null
  teams: [string, string] | null
  minute: string | null
  quote: { text: string; who: string | null } | null
  place: KonumPlace | null
  provinces: KonumPlace[]
  temp: string | null
  cond: { key: 'gunes' | 'bulut' | 'yagmur' | 'kar' | 'firtina' | 'sis'; label: string } | null
  wx: Array<[string, string]>
  days: Array<{ day: string; temp: string }>
  level: 'sari' | 'turuncu' | 'kirmizi' | null
  route: { a: string; b: string; info: string | null } | null
  date: { day: string; mon: string; dow: string | null } | null
  /** metindeki ilk tarihe kalan gün (yalnız ileri tarihse; geri sayım düzeni için) */
  daysTo: number | null
  timeRange: string | null
  fixtures: Array<{ time: string; a: string; b: string }>
  ranked: Array<{ name: string; value: string }>
  names11: string[]
  years: string | null
  status: string | null
  event: string | null
}

// binlik noktalı · noktalı ondalık («4.8 büyüklüğünde») · düz; sayının ortasından başlamaz (4.8 → «8» olmasın)
const NUM = '((?<!\\d[.,])(?<!\\d)(?:\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?|\\d+\\.\\d{1,2}(?!\\d)|\\d+(?:,\\d+)?))'
const UP = /yüksel|art(?:ış|tı|arak|an)|zam|rekor|tırman|kazandır|çıktı|aştı/u
const DOWN = /düş|geriled|indir|azal|kaybet|eridi|gerile|ucuzla/u
const dirOf = (s: string): Dir => (DOWN.test(s) ? 'down' : UP.test(s) ? 'up' : null)

const COUNT_UNITS = [
  'şüpheli', 'gözaltı', 'kişi', 'tutuklama', 'zanlı', 'adres', 'paket', 'adet', 'araç', 'silah', 'fişek', 'kök', 'hap',
  'artçı', 'bina', 'yapı', 'ev', 'konut', 'çadır', 'ekip', 'personel', 'yaralı', 'ölü', 'gol', 'puan', 'asist', 'maç', 'galibiyet',
  'il', 'ilçe', 'mahalle', 'okul', 'sefer', 'durak', 'hane', 'abone', 'vatandaş', 'hisse', 'şirket', 'helikopter', 'arazöz',
  'kabul', 'ret', 'oy', 'milletvekili', 'gün', 'hafta', 'öğrenci', 'izleyici', 'yatak', 'vaka', 'köy', 'uçuş',
].join('|')
const UNITS = 'dakika|saat|kilogram|kilo|kg|ton|gram|santimetre|santim|cm|metre|kilometre|km/s|km|saniye|mm|milimetre|litre|hektar|dönüm'
const MONTHS = 'Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık'
const DAYS = 'Pazartesi|Salı|Çarşamba|Perşembe|Cuma|Cumartesi|Pazar'

const clean = (s: string) => s.replace(/\s+/g, ' ').trim()
/** Sıcaklık: «-4 derece», «eksi 18,5 derece», «sıfırın altında 12 derece»; «5 derece artacak» sıcaklık değil, değişimdir. */
const TEMP = `((?<![\\d°])[-−]\\s?|eksi\\s+|sıfırın\\s+altında\\s+)?${NUM}\\s*(?:°\\s?C?|derece(?!\\s+(?:birden\\s+|daha\\s+)?(?:art|düş|azal|yüksel|soğu|ısın)))`
const tempText = (m: RegExpMatchArray | RegExpExecArray) => `${m[1] ? '-' : ''}${m[2]}°`
const isYear = (v: string) => /^(19|20)\d\d$/.test(v)

function labelBefore(s: string, idx: number, words = 3): string {
  const head = s.slice(0, idx).split(/[,;:]\s/u).pop() ?? ''
  const pre = head.replace(/[«»"“”(]/g, ' ').trim().split(/\s+/).slice(-words)
  return pre.join(' ').replace(/^(ve|ile|de|da|ise|bu|bir)\s+/iu, '').replace(/[,;:]+$/u, '')
}

function numbersIn(text: string): KalipNum[] {
  const out: KalipNum[] = []
  const seen = new Set<string>()
  const push = (n: KalipNum) => {
    const key = `${n.kind}:${n.value}`
    if (seen.has(key) || out.length >= 8) return
    seen.add(key)
    out.push(n)
  }
  for (const s of sentencesOf(text)) {
    const d = dirOf(s)
    for (const m of s.matchAll(new RegExp(`${NUM}\\s*büyüklüğünde`, 'gu'))) push({ value: m[1]!, label: 'büyüklüğünde', dir: null, kind: 'mag' })
    for (const m of s.matchAll(new RegExp(`(?:%\\s?|yüzde\\s+)${NUM}`, 'giu'))) {
      push({ value: `%${m[1]}`, label: labelBefore(s, m.index ?? 0) || 'oran', dir: d, kind: 'pct' })
    }
    for (const m of s.matchAll(new RegExp(`([₺$€])\\s?${NUM}|${NUM}\\s*(milyar|milyon|bin)?\\s*(TL|lira|dolar|euro|avro)\\b`, 'giu'))) {
      const v = m[1] ? `${m[1]}${m[2]}` : `${m[3]}${m[4] ? ` ${m[4]}` : ''} ${m[5]!.replace(/^lira$/iu, 'TL')}`
      if (m[3] && isYear(m[3])) continue
      push({ value: v, label: labelBefore(s, m.index ?? 0) || 'tutar', dir: d, kind: 'money' })
    }
    for (const m of s.matchAll(new RegExp(TEMP, 'giu'))) push({ value: tempText(m), label: labelBefore(s, m.index ?? 0) || 'sıcaklık', dir: null, kind: 'temp' })
    for (const m of s.matchAll(new RegExp(`${NUM}(\\s*(?:milyar|milyon|bin))?\\s*(${UNITS})\\b`, 'giu'))) {
      if (isYear(m[1]!)) continue
      push({ value: `${m[1]}${m[2] ?? ''} ${m[3]!.replace(/^kilogram$|^kilo$/iu, 'kg').replace(/^santimetre$|^santim$/iu, 'cm').replace(/^milimetre$/iu, 'mm')}`, label: labelBefore(s, m.index ?? 0) || '', dir: d, kind: 'unit' })
    }
    for (const m of s.matchAll(new RegExp(`${NUM}(?:\\s+(milyar|milyon|bin))?\\s+((?:${COUNT_UNITS})[\\p{L}]*)`, 'giu'))) {
      if (isYear(m[1]!) || m[1] === '0') continue
      // kısa birimler (oy, il, ev, ret) yalnız bilinen eklerle: «oyun», «ilk», «retweet» sayılmaz
      if (/^(oy|il|ev|ret)/iu.test(m[3]!) && !/^(oy|il|ev|ret)(?:lar|ler|a|e|u|ü|ı|i|da|de|uyla|iyle|le|la|de|den|in|un)?$/iu.test(m[3]!)) continue
      push({ value: `${m[1]!}${m[2] ? ` ${m[2]}` : ''}`, label: m[3]!.replace(/(?:sı|si|su|sü|ı|i|u|ü|ya|ye|na|ne|da|de|ta|te|dan|den)$/u, (x) => (m[3]!.length > 5 ? '' : x)), dir: null, kind: 'count' })
    }
  }
  return out
}

const QUOTE_RE = /[«“"]([^«»“”"]{15,240})[»”"]/u
const NAME = '([A-ZÇĞİÖŞÜ][\\p{L}.]+(?:\\s+[A-ZÇĞİÖŞÜ][\\p{L}.]+){1,3})'

function quoteOf(text: string): KalipFacts['quote'] {
  const t = clean(text)
  const m = QUOTE_RE.exec(t)
  if (!m) return null
  const before = t.slice(Math.max(0, (m.index ?? 0) - 160), m.index)
  const after = t.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 120)
  const w1 = new RegExp(`${NAME}[^.]{0,60}$`, 'u').exec(before)
  const w2 = new RegExp(`^[^.]{0,20}?(?:dedi|diye konuştu|ifadesini kullandı)`, 'u').test(after) && w1 ? w1 : null
  const who = (w2 ?? w1)?.[1] ?? null
  return { text: m[1]!.trim().replace(/[.,]$/u, ''), who: who && who.split(' ').length <= 4 ? who : null }
}

const PROV_RE = TURKEY_PROVINCE_PATHS.map((p) => ({ slug: p.slug, re: new RegExp(`(?:^|[\\s,(«"“])${p.name}(?=['’\\s,.;:)»”"]|$)`, 'u') }))
function provincesIn(text: string): KonumPlace[] {
  const out: KonumPlace[] = []
  const hits = PROV_RE.map((p) => ({ p, i: text.search(p.re) })).filter((h) => h.i >= 0).sort((a, b) => a.i - b.i)
  for (const h of hits) {
    const k = resolveKonumPlace(h.p.slug)
    if (k && PROVINCE_PLATES[k.slug] && !out.some((o) => o.slug === k.slug)) out.push(k)
    if (out.length >= 8) break
  }
  return out
}

const COND: Array<[RegExp, NonNullable<KalipFacts['cond']>]> = [
  [/fırtına|lodos|kuvvetli rüzgâr|kuvvetli rüzgar/u, { key: 'firtina', label: 'Fırtına' }],
  [/kar yağış|kar yağ|tipi|karla/u, { key: 'kar', label: 'Kar yağışlı' }],
  [/sağanak|yağmur|yağışlı/u, { key: 'yagmur', label: 'Yağmurlu' }],
  [/sis|pus/u, { key: 'sis', label: 'Sisli' }],
  [/bulut/u, { key: 'bulut', label: 'Bulutlu' }],
  [/güneşli|açık|sıcak hava|kavurucu/u, { key: 'gunes', label: 'Güneşli' }],
]

function wxOf(text: string): Array<[string, string]> {
  const out: Array<[string, string]> = []
  const nem = new RegExp(`nem(?:\\s*oranı)?[^.\\d%]{0,20}%\\s?${NUM}|%\\s?${NUM}\\s*nem`, 'iu').exec(text)
  if (nem) out.push(['Nem', `%${nem[1] ?? nem[2]}`])
  const wind = new RegExp(`${NUM}\\s*(?:km/s|kilometre)[^.]{0,30}rüzg|rüzg[^.]{0,40}?${NUM}\\s*(?:km|kilometre)`, 'iu').exec(text)
  if (wind) out.push(['Rüzgâr', `${wind[1] ?? wind[2]} km/s`])
  const rain = new RegExp(`${NUM}\\s*(?:mm|milimetre|kilogram)\\b[^.]{0,20}(?:yağış|yağmur)?`, 'iu').exec(text)
  if (rain && /yağ/u.test(text)) out.push(['Yağış', `${rain[1]} mm`])
  const feel = new RegExp(`hissedilen[^.\\d]{0,30}(-?${NUM.slice(1, -1)})`, 'iu').exec(text)
  if (feel) out.push(['Hissedilen', `${feel[1]}°`])
  const uv = /UV[^.\d]{0,15}(\d{1,2})/u.exec(text)
  if (uv) out.push(['UV', uv[1]!])
  return out.slice(0, 3)
}

function daysOf(text: string): KalipFacts['days'] {
  const out: KalipFacts['days'] = []
  const re = new RegExp(`(Bugün|Yarın|${DAYS})[^.]{0,40}?(-?\\d{1,2})\\s*(?:°|derece)`, 'gu')
  for (const m of text.matchAll(re)) {
    if (out.some((d) => d.day === m[1])) continue
    out.push({ day: m[1]!, temp: `${m[2]}°` })
    if (out.length >= 5) break
  }
  return out
}

function teamsOf(t: string): [string, string] | null {
  const m = /([A-ZÇĞİÖŞÜ][\p{L}]+(?:\s+[A-ZÇĞİÖŞÜ][\p{L}]+){0,2})\s*(?:[-–]|ile)\s*([A-ZÇĞİÖŞÜ][\p{L}]+(?:\s+[A-ZÇĞİÖŞÜ][\p{L}]+){0,2})(?:['’][\p{L}]+)?\s+(?:maç|derbi|karşılaş|arasında|mücadele)/u.exec(t)
  return m ? [m[1]!, m[2]!] : null
}

function routeOf(t: string): KalipFacts['route'] {
  const m = /([A-ZÇĞİÖŞÜ][\p{L}]+(?:\s+[A-ZÇĞİÖŞÜ][\p{L}]+)?)\s*(?:[-–]|ile)\s*([A-ZÇĞİÖŞÜ][\p{L}]+(?:\s+[A-ZÇĞİÖŞÜ][\p{L}]+)?)(?:['’][\p{L}]+)?\s+(?:arası|arasında|hattı|hattında|seferleri|yolu)/u.exec(t)
  const m2 = m ? null : /([A-ZÇĞİÖŞÜ][\p{L}]+)['’](?:dan|den|tan|ten)\s+([A-ZÇĞİÖŞÜ][\p{L}]+)['’](?:a|e|ya|ye|na|ne)\b/u.exec(t)
  if (!m && !m2) return null
  const dur = /(\d{1,3})\s*dakika/u.exec(t)
  const stops = /(\d{1,3})\s*durak/u.exec(t)
  const info = [stops ? `${stops[1]} durak` : null, dur ? `${dur[1]} dakika` : null].filter(Boolean).join(' · ')
  const r = (m ?? m2)!
  return { a: r[1]!, b: r[2]!, info: info || null }
}

function fixturesOf(t: string): KalipFacts['fixtures'] {
  const out: KalipFacts['fixtures'] = []
  const re = /(?:saat\s+)?([01]?\d|2[0-3])[.:]([0-5]\d)(?:['’](?:te|ta|de|da))?\s*[:,]?\s*([A-ZÇĞİÖŞÜ][\p{L}]+(?:\s+[A-ZÇĞİÖŞÜ][\p{L}]+){0,2})\s*[-–]\s*([A-ZÇĞİÖŞÜ][\p{L}]+(?:\s+[A-ZÇĞİÖŞÜ][\p{L}]+){0,2})/gu
  for (const m of t.matchAll(re)) {
    out.push({ time: `${m[1]!.padStart(2, '0')}.${m[2]}`, a: m[3]!, b: m[4]! })
    if (out.length >= 5) break
  }
  return out
}

function rankedOf(t: string): KalipFacts['ranked'] {
  const out: KalipFacts['ranked'] = []
  // «Kerem Arslan 14 golle», «Ali Veli (12 gol)», «X yüzde 9,9 yükselişle»
  const NAME1 = '([A-ZÇĞİÖŞÜ][\\p{L}.]+(?:\\s+[A-ZÇĞİÖŞÜ][\\p{L}.]+){0,3})'
  const N = `(?:${NUM.slice(1, -1)})`
  const re = new RegExp(`${NAME1}\\s*\\(?\\s*(${N}\\s*(?:gol|puan|asist|sayı|izleyici)|%\\s?${N}|yüzde\\s+${N})`, 'gu')
  for (const m of t.matchAll(re)) {
    if (out.some((o) => o.name === m[1])) continue
    out.push({ name: m[1]!, value: m[2]!.replace(/^yüzde\s+/u, '%').replace(/(gol|puan|asist|sayı|izleyici)$/u, ' $1').replace(/\s+/g, ' ') })
    if (out.length >= 5) break
  }
  return out
}

function names11Of(t: string): string[] {
  const m = /ilk\s*11[^:]{0,40}:\s*([^.]+)/iu.exec(t)
  if (!m) return []
  const names = m[1]!.split(/,|\s+ve\s+|;|-/u).map((s) => s.trim()).filter((s) => /^[A-ZÇĞİÖŞÜ]/u.test(s) && s.length < 24)
  return names.length >= 11 ? names.slice(0, 11) : []
}

const STATUS: Array<[RegExp, string]> = [
  [/tutuklan/iu, 'Tutuklandı'],
  [/gözaltına alın|gözaltında/iu, 'Gözaltında'],
  [/firari|kaçtı|aranıyor/iu, 'Şüpheli aranıyor'],
  [/soruşturma\s+(?:başlat|sürüyor)/iu, 'Soruşturma sürüyor'],
  [/adli kontrol/iu, 'Adli kontrol'],
  [/beraat/iu, 'Beraat'],
]
const EVENT: Array<[RegExp, string]> = [
  [/silahlı saldırı|kurşunla|vurularak/iu, 'Silahlı saldırı'],
  [/bıçaklı saldırı|bıçakla|bıçaklanarak/iu, 'Bıçaklı saldırı'],
  [/cinayet|öldürül/iu, 'Cinayet'],
  [/soygun|gasp/iu, 'Soygun'],
  [/hırsızlık|çaldı|çalan/iu, 'Hırsızlık'],
  [/kaza|çarpış/iu, 'Kaza'],
  [/uyuşturucu/iu, 'Uyuşturucu'],
]

const MON_LIST = MONTHS.split('|')
/** Tarihli süreç adımları: «3 Kasım'da teklif sunuldu» → { time: '3 Kas', text } (en az iki tarihli cümle). */
function datedSteps(sentences: string[], max = 5): TimelineStep[] {
  const re = new RegExp(`(\\d{1,2})\\s+(${MONTHS})(?:['’]?(?:da|de|ta|te|ında|inde|unda|ünde|nda|nde))?`, 'u')
  const out: TimelineStep[] = []
  for (const s of sentences) {
    const m = re.exec(s)
    if (!m) continue
    const rest = clean(s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).replace(/^[\s,]+|[\s,.]+$/g, '')
    if (!rest) continue
    out.push({ time: `${m[1]} ${m[2]!.slice(0, 3)}`, text: shorten(rest.charAt(0).toLocaleUpperCase('tr-TR') + rest.slice(1), 46) })
    if (out.length >= max) break
  }
  return out.length >= 2 ? out : []
}

/** Tarihe kalan gün: ay geçmişse gelecek yıl; 400 günden uzak ya da geçmiş tarih → null. */
function daysUntil(day: number, mon: string, now: number): number | null {
  const mi = MON_LIST.indexOf(mon)
  if (mi < 0) return null
  const d0 = new Date(now)
  const today = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), d0.getUTCDate())
  let t = Date.UTC(d0.getUTCFullYear(), mi, day)
  if (t < today) t = Date.UTC(d0.getUTCFullYear() + 1, mi, day)
  const n = Math.round((t - today) / 86400000)
  return n > 0 && n <= 400 ? n : null
}

export function kalipFacts(input: { headline: string; body: string; place?: string | null; now?: number }): KalipFacts {
  const body = clean(input.body || '')
  const all = clean(`${input.headline}. ${body}`)
  const sentences = sentencesOf(body).filter((s) => clean(s) !== clean(input.headline))
  const steps0 = timelineSteps(body, 4)
  const timed = steps0.filter((s) => s.time).map((s) => {
    const t = s.text.replace(/^['’]?(?:teki|deki|daki|taki|te|de|ta|da)\s+/u, '')
    return { ...s, text: t.charAt(0).toLocaleUpperCase('tr-TR') + t.slice(1) }
  })
  const steps = timed.length >= 2 ? timed : datedSteps(sentencesOf(body))
  const score = parseScore(input.headline) ?? parseScore(body.slice(0, 300))
  const minute = /(\d{1,3})\s*(?:\.|['’])\s*(?:dakika|dk)|(\d{1,3})\.\s*dakika|dakika\s*(\d{1,3})/u.exec(all)
  const tempM = new RegExp(TEMP, 'iu').exec(all)
  const cond = COND.find(([re]) => re.test(all.toLocaleLowerCase('tr-TR')))?.[1] ?? null
  const lvl = /(sarı|turuncu|kırmızı)\s*(?:kod|uyarı|alarm)/iu.exec(all)?.[1]?.toLocaleLowerCase('tr-TR') ?? null
  const dm = new RegExp(`(\\d{1,2})\\s+(${MONTHS})(?:\\s+(${DAYS}))?`, 'u').exec(all)
  const tr = /([01]?\d|2[0-3])[.:]([0-5]\d)\s*(?:[-–]|ile)\s*([01]?\d|2[0-3])[.:]([0-5]\d)/u.exec(all)
  const yrs = /(\d{1,2})\s*(?:\+\s*\d\s*)?yıllık/u.exec(all)
  const place = resolveKonumPlace(input.place) ?? null
  const provinces = provincesIn(all)
  if (place && !provinces.some((p) => p.slug === place.slug)) provinces.unshift(place)
  return {
    sentences,
    items: sentences.slice(0, 5).map((s) => shorten(s, 64)),
    steps,
    nums: numbersIn(all),
    score,
    teams: score?.home && score.away ? [score.home, score.away] : teamsOf(all),
    minute: minute ? `${minute[1] ?? minute[2] ?? minute[3]}'` : null,
    quote: quoteOf(body) ?? quoteOf(input.headline),
    place: place ?? provinces[0] ?? null,
    provinces: provinces.slice(0, 8),
    temp: tempM ? tempText(tempM) : null,
    cond,
    wx: wxOf(all),
    days: daysOf(all),
    level: lvl === 'sarı' ? 'sari' : lvl === 'turuncu' ? 'turuncu' : lvl === 'kırmızı' ? 'kirmizi' : null,
    route: routeOf(all),
    date: dm ? { day: dm[1]!, mon: dm[2]!, dow: dm[3] ?? null } : null,
    daysTo: dm ? daysUntil(Number(dm[1]), dm[2]!, input.now ?? Date.now()) : null,
    timeRange: tr ? `${tr[1]!.padStart(2, '0')}.${tr[2]} – ${tr[3]!.padStart(2, '0')}.${tr[4]}` : null,
    fixtures: fixturesOf(all),
    ranked: rankedOf(all),
    names11: names11Of(all),
    years: yrs ? `${yrs[1]} yıl` : null,
    status: STATUS.find(([re]) => re.test(all))?.[1] ?? null,
    event: EVENT.find(([re]) => re.test(all))?.[1] ?? null,
  }
}
