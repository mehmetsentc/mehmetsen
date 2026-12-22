/**
 * TURİZM ŞABLONLARI (Aralık 2026) — haber metninden şablonların çiplerine giden bilgiler (saf, I/O yok):
 *  İŞ DÜNYASI  • Sektör Panosu — büyük rakam (gelir / ziyaretçi), yüzde değişim, geçen yılki değer
 *              • Doluluk       — doluluk yüzdesi, bölge, dönem (yılbaşı, bayram, yaz sezonu …)
 *              • Yatırım Kartı — yatırım tutarı, yatak sayısı, açılış yılı, istihdam
 *  GÜNCEL      • Kalkış Panosu — varış yeri ve durum (SEZON AÇILDI, YENİDEN BAŞLADI, İPTAL …), tarih
 *              • Biniş Kartı   — nereden → nereye, tarih, ulaşım türü
 *              • Tabela        — gezilecek yerin adı ve türü (antik kent, müze, doğa …), ziyaret saatleri, durum
 *  GEZİ        • Polaroid      — üç kısa not (yer adı + metindeki gezi kelimeleri)
 *              • Gezi Rehberi  — GÖR / YE / KAL / YAP maddeleri (metindeki cümlelerden)
 *              • Retro Afiş    — iri yer adı, kısa slogan (metinde kısa bir cümle varsa)
 * Uydurma bilgi üretilmez: metinde olmayan çip gösterilmez.
 */
import { maskInnerDots, unmaskDots } from '@/lib/text/sentenceDots'
import { dateOf } from './kulturFacts'

/** 81 il + turizmde öne çıkan ilçe / bölgeler (özel ad olarak geçerse tanınır). */
export const PLACES = [
  'Adana', 'Adıyaman', 'Afyonkarahisar', 'Ağrı', 'Amasya', 'Ankara', 'Antalya', 'Artvin', 'Aydın', 'Balıkesir', 'Bilecik', 'Bingöl', 'Bitlis', 'Bolu', 'Burdur', 'Bursa',
  'Çanakkale', 'Çankırı', 'Çorum', 'Denizli', 'Diyarbakır', 'Edirne', 'Elazığ', 'Erzincan', 'Erzurum', 'Eskişehir', 'Gaziantep', 'Giresun', 'Gümüşhane', 'Hakkari', 'Hatay',
  'Isparta', 'Mersin', 'İstanbul', 'İzmir', 'Kars', 'Kastamonu', 'Kayseri', 'Kırklareli', 'Kırşehir', 'Kocaeli', 'Konya', 'Kütahya', 'Malatya', 'Manisa', 'Kahramanmaraş',
  'Mardin', 'Muğla', 'Muş', 'Nevşehir', 'Niğde', 'Ordu', 'Rize', 'Sakarya', 'Samsun', 'Siirt', 'Sinop', 'Sivas', 'Tekirdağ', 'Tokat', 'Trabzon', 'Tunceli', 'Şanlıurfa',
  'Uşak', 'Van', 'Yozgat', 'Zonguldak', 'Aksaray', 'Bayburt', 'Karaman', 'Kırıkkale', 'Batman', 'Şırnak', 'Bartın', 'Ardahan', 'Iğdır', 'Yalova', 'Karabük', 'Kilis',
  'Osmaniye', 'Düzce',
  'Kapadokya', 'Bodrum', 'Marmaris', 'Fethiye', 'Kaş', 'Kalkan', 'Datça', 'Alanya', 'Side', 'Kemer', 'Belek', 'Kuşadası', 'Çeşme', 'Alaçatı', 'Ayvalık', 'Cunda',
  'Bozcaada', 'Gökçeada', 'Assos', 'Safranbolu', 'Amasra', 'Uzungöl', 'Ayder', 'Pamukkale', 'Göreme', 'Ürgüp', 'Uçhisar', 'Akyaka', 'Olimpos', 'Kabak', 'Abant',
  'Uludağ', 'Palandöken', 'Sarıkamış', 'Erciyes', 'Kartalkaya', 'Selçuk', 'Şirince', 'Midyat', 'Hasankeyf', 'Halfeti', 'Beypazarı', 'Göynük', 'Mudurnu', 'Taraklı',
  'Kuzey Kıbrıs', 'Ege', 'Akdeniz', 'Karadeniz',
]

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const nameRe = (n: string) => new RegExp(`(?<![\\p{L}])${esc(n)}(?=['’\\s.,;:!?)"”-]|$)`, 'u')
const up = (s: string) => s.toLocaleUpperCase('tr-TR')
const NUM = String.raw`(\d{1,3}(?:\.\d{3})+|\d+(?:,\d+)?)`

/** Metinde ilk geçen yer (ilçe / bölge önce gelirse o). */
export function placeIn(t: string): string | null {
  let best: { p: string; i: number } | null = null
  for (const p of PLACES) {
    const m = nameRe(p).exec(t)
    if (m && (!best || m.index < best.i || (m.index === best.i && p.length > best.p.length))) best = { p, i: m.index }
  }
  return best?.p ?? null
}

export type Money = { value: string; unit: string }

const CUR: Record<string, string> = { dolar: '$', $: '$', avro: '€', euro: '€', '€': '€', lira: '₺', tl: '₺', '₺': '₺', sterlin: '£' }

/** «58,2 milyar dolar», «4,2 milyar liralık», «₺4,2 milyar», «57 milyon ziyaretçi» → { value, unit } */
export function moneyOf(t: string): Money | null {
  const a = new RegExp(`${NUM}\\s*(milyar|milyon|bin)?\\s*(dolar|avro|euro|lira|TL|\\$|€|sterlin)`, 'iu').exec(t)
  if (a) return { value: a[1]!, unit: [a[2], CUR[a[3]!.toLocaleLowerCase('tr-TR')]].filter(Boolean).join(' ') }
  const b = new RegExp(`([₺$€])\\s*${NUM}\\s*(milyar|milyon|bin)?`, 'u').exec(t)
  if (b) return { value: b[2]!, unit: [b[3], b[1]].filter(Boolean).join(' ') }
  return null
}

export function countOf(t: string): Money | null {
  const m = new RegExp(`${NUM}\\s*(milyar|milyon|bin)?\\s*(turist|ziyaretçi|yolcu|misafir|kişi)`, 'iu').exec(t)
  if (!m || (!m[2] && Number(m[1]!.replace(/\./g, '').replace(',', '.')) < 1000)) return null
  return { value: m[1]!, unit: [m[2], m[3]].filter(Boolean).join(' ') }
}

/** «yüzde 8,4 arttı», «%8,4 artış», «yüzde 3 geriledi» → { pct: '8,4', up: true } */
export function changeOf(t: string): { pct: string; up: boolean } | null {
  const m = /(?:yüzde\s*|%\s*)(\d+(?:,\d+)?)\s*(?:oranında\s*|lik\s*|'?lik\s*)?(artış|arttı|artarak|yükseldi|yükseliş|büyüdü|büyüme|düşüş|düştü|azaldı|geriledi|daraldı)/iu.exec(t)
  if (!m) return null
  return { pct: m[1]!, up: !/düş|azal|geril|daral/iu.test(m[2]!) }
}

/** «geçen yıl … 53,7 milyar» → '53,7' (yalnız aynı cümlede) */
export function previousOf(t: string): string | null {
  const m = new RegExp(`(?:geçen yıl|bir önceki yıl|önceki yıl|geçen yılın aynı dönemi)[^.]*?${NUM}\\s*(?:milyar|milyon|bin)?`, 'iu').exec(t)
  return m ? m[1]! : null
}

export function occupancyOf(t: string): number | null {
  const a = /dolulu(?:k|ğu)(?:\s*oranı)?[^.]{0,40}?(?:yüzde\s*|%\s*)(\d{1,3})/iu.exec(t)
  const b = /(?:yüzde\s*|%\s*)(\d{1,3})(?:'?(?:e|a|ye|ya|lik|lık))?\s*(?:doluluk)/iu.exec(t)
  const v = Number((a ?? b)?.[1])
  return Number.isFinite(v) && v > 0 && v <= 100 ? v : null
}

const PERIODS: Array<[RegExp, string]> = [
  [/yılbaşı/iu, 'Yılbaşı'],
  [/kurban bayramı/iu, 'Kurban Bayramı'],
  [/ramazan bayramı/iu, 'Ramazan Bayramı'],
  [/bayram/iu, 'Bayram tatili'],
  [/sömestr|ara tatil|yarıyıl/iu, 'Yarıyıl tatili'],
  [/yaz sezonu|yaz aylar/iu, 'Yaz sezonu'],
  [/kış sezonu|kayak sezonu/iu, 'Kış sezonu'],
  [/hafta sonu/iu, 'Hafta sonu'],
]
export function periodOf(t: string): string | null {
  for (const [re, l] of PERIODS) if (re.test(t)) return l
  return null
}

export function bedsOf(t: string): string | null {
  const m = new RegExp(`${NUM}\\s*yatak`, 'iu').exec(t)
  return m ? `${m[1]} yatak` : null
}
export function openingYearOf(t: string): string | null {
  const m = /(20[2-9]\d)\s*(?:yılında|yılı içinde|'?(?:de|da|te|ta))?\s*(?:açıl|hizmete|kapılarını)/iu.exec(t)
  return m ? m[1]! : null
}
export function jobsOf(t: string): string | null {
  const m = new RegExp(`${NUM}\\s*kişiye\\s*istihdam`, 'iu').exec(t)
  return m ? `${m[1]} kişiye iş` : null
}

const STATUS: Array<[RegExp, string]> = [
  [/yeniden başla|tekrar başla|yeniden açıl/iu, 'YENİDEN BAŞLADI'],
  [/sezon(?:u|unu)?\s*(?:açıldı|açılıyor|açtı|açıyor|başladı)/iu, 'SEZON AÇILDI'],
  [/iptal/iu, 'İPTAL'],
  [/ertelen/iu, 'ERTELENDİ'],
  [/kapatıldı|kapandı|kapanıyor|kapalı/iu, 'KAPANDI'],
  [/rekor/iu, 'REKOR'],
  [/zam|fiyat(?:lar)?\s*art/iu, 'ZAM'],
  [/açıldı|açılıyor|hizmete girdi|başladı|başlıyor/iu, 'BAŞLADI'],
]
export function statusOf(t: string): string {
  for (const [re, s] of STATUS) if (re.test(t)) return s
  return 'GÜNCEL'
}

/** «İstanbul'dan Kars'a» → ['İstanbul', 'Kars'] */
export function routeOf(t: string): [string, string] | null {
  const m = /([A-ZÇĞİÖŞÜ][\p{Ll}]+)['’](?:dan|den|tan|ten)\s+([A-ZÇĞİÖŞÜ][\p{Ll}]+)['’](?:ya|ye|a|e)(?![\p{L}])/u.exec(t)
  return m ? [m[1]!, m[2]!] : null
}
export function transportOf(t: string): string | null {
  const l = t.toLocaleLowerCase('tr-TR')
  if (/tren|ekspres/u.test(l)) return 'Tren'
  if (/uçuş|uçak|havayolu|sefer(?:ler)?i? .*hava/u.test(l)) return 'Uçak'
  if (/feribot|vapur|deniz otobüsü|gemi|kruvaziyer/u.test(l)) return 'Deniz yolu'
  if (/otobüs/u.test(l)) return 'Otobüs'
  if (/sefer/u.test(l)) return 'Sefer'
  return null
}

export type SiteKind = 'antik' | 'doga' | 'kale' | 'cami' | 'muze'
const SITE_RE = /((?:[A-ZÇĞİÖŞÜ][\p{L}]+\s+){1,3}(Antik Kenti|Antik Kent|Ören Yeri|Müzesi|Kalesi|Sarayı|Camii|Külliyesi|Mağarası|Milli Parkı|Tabiat Parkı|Şelalesi|Kanyonu|Gölü|Yaylası|Plajı|Koyu|Manastırı|Kilisesi|Höyüğü|Tapınağı|Kervansarayı|Hanı))/u
export function siteOf(t: string): { name: string; kind: SiteKind } | null {
  const m = SITE_RE.exec(t)
  if (!m) return null
  const k = m[2]!
  const kind: SiteKind = /Antik|Ören|Höyük|Tapınak/u.test(k) ? 'antik' : /Müze/u.test(k) ? 'muze' : /Kale|Saray|Kervansaray|Han/u.test(k) ? 'kale' : /Cami|Külliye|Manastır|Kilise/u.test(k) ? 'cami' : 'doga'
  return { name: m[1]!.trim(), kind }
}
export function hoursOf(t: string): string | null {
  const m = /\b([01]?\d|2[0-3])[.:]([0-5]\d)\s*[-–]\s*([01]?\d|2[0-3])[.:]([0-5]\d)\b/u.exec(t)
  return m ? `${m[1]!.padStart(2, '0')}.${m[2]}–${m[3]!.padStart(2, '0')}.${m[4]}` : null
}
export function visitStatusOf(t: string): string | null {
  const l = t.toLocaleLowerCase('tr-TR')
  if (/ziyarete kapat|ziyarete kapalı|kapatıldı/u.test(l)) return 'Ziyarete kapalı'
  if (/ziyarete açıl|ziyarete açık|kapılarını açtı|yeniden açıldı/u.test(l)) return 'Ziyarete açık'
  if (/ücretsiz/u.test(l)) return 'Ücretsiz'
  return null
}

const TRAVEL_NOUNS = [
  'taş evler', 'taş sokaklar', 'dar sokaklar', 'gün batımı', 'gün doğumu', 'serpme kahvaltı', 'kahvaltı', 'yayla', 'şelale', 'koy', 'plaj', 'kumsal', 'çarşı', 'pazar',
  'müze', 'kale', 'manastır', 'balon', 'peri bacaları', 'ahşap evler', 'konaklar', 'bağlar', 'zeytinlik', 'lavanta', 'orman', 'göl', 'kanyon', 'mağara', 'liman', 'sahil',
  'antik kent', 'tarihi çarşı', 'yöresel lezzetler', 'yemekler', 'el sanatları', 'kayak', 'kar', 'termal', 'kaplıca',
]
/** Polaroid notları: yer adı + metinde geçen en fazla iki gezi kelimesi (metindeki yazılışıyla). */
export function notesOf(t: string, place: string | null): string[] {
  const l = t.toLocaleLowerCase('tr-TR')
  const found: Array<{ w: string; i: number }> = []
  for (const w of TRAVEL_NOUNS) {
    const i = l.search(new RegExp(`(?<![\\p{L}])${esc(w)}`, 'u'))
    if (i >= 0 && !found.some((f) => f.w.includes(w) || w.includes(f.w))) found.push({ w, i })
  }
  found.sort((a, b) => a.i - b.i)
  const out = found.slice(0, place ? 2 : 3).map((f) => f.w)
  return place ? [out[0], place, out[1]].filter((x): x is string => !!x) : out
}

const sentences = (t: string) =>
  maskInnerDots(t.replace(/\s+/g, ' '))
    .split(/(?<=[.!?…])\s+(?=[A-ZÇĞİÖŞÜ0-9“"'])/u)
    .map((s) => unmaskDots(s).trim().replace(/[.!]+$/u, ''))
    .filter((s) => s.length > 6)

export type GuideItem = { tag: 'GÖR' | 'YE' | 'KAL' | 'YAP'; text: string }
const GUIDE: Array<[GuideItem['tag'], RegExp]> = [
  ['YE', /yemek|lezzet|mutfa|kahvaltı|tadı|tadın|tatlı|kebap|muhlama|hamsi|balık|yenmeli|yiyin|meşhur .*(?:yemeği|tatlısı)/iu],
  ['KAL', /konakla|otel|pansiyon|butik|kamp|kalın|kalabilir|yatak|bungalov|ev(?:ler)?(?:i)? kiral/iu],
  ['YAP', /yürüyüş|rafting|dalış|tur(?:u|una|lar)|tekne|paraşüt|kayak|bisiklet|safari|balon|trekking|sörf/iu],
  ['GÖR', /gör|ziyaret|manzara|yayla|şelale|müze|kale|antik|cami|kilise|göl|kanyon|mağara|koy|plaj|sokak|çarşı/iu],
]
/** Gezi Rehberi maddeleri: her cümle bir türe; aynı türden ikinci madde ancak başka tür yoksa. */
export function guideOf(body: string, max = 3, maxLen = 44): GuideItem[] {
  const all: GuideItem[] = []
  for (const s of sentences(body)) {
    const g = GUIDE.find(([, re]) => re.test(s))
    if (!g) continue
    let text = s
    if (text.length > maxLen) {
      const cut = text.slice(0, maxLen)
      const sp = cut.lastIndexOf(' ')
      text = `${cut.slice(0, sp > maxLen * 0.6 ? sp : maxLen).replace(/[,;:]$/u, '')}…`
    }
    all.push({ tag: g[0], text })
  }
  const out: GuideItem[] = []
  for (const it of all) if (out.length < max && !out.some((o) => o.tag === it.tag)) out.push(it)
  for (const it of all) if (out.length < max && !out.includes(it)) out.push(it)
  return out
}

/** Retro afiş sloganı: metinde 34 karakterden kısa bir cümle varsa. */
export function taglineOf(body: string, headline: string): string | null {
  const h = headline.toLocaleLowerCase('tr-TR')
  const c = headline.indexOf(':')
  if (c > 0 && headline.length - c - 1 <= 34 && headline.length - c - 1 >= 6) return headline.slice(c + 1).trim()
  for (const s of sentences(body)) if (s.length <= 34 && !h.includes(s.toLocaleLowerCase('tr-TR'))) return s
  return null
}

export type TurizmFacts = {
  place: string | null
  placeUpper: string | null
  money: Money | null
  count: Money | null
  change: { pct: string; up: boolean } | null
  previous: string | null
  occupancy: number | null
  period: string | null
  beds: string | null
  openingYear: string | null
  jobs: string | null
  status: string
  dateLabel: string | null
  route: [string, string] | null
  transport: string | null
  site: { name: string; kind: SiteKind } | null
  hours: string | null
  visit: string | null
  notes: string[]
  guide: GuideItem[]
  tagline: string | null
}

export function turizmFacts(input: { headline: string; body: string; place?: string | null }): TurizmFacts {
  const all = `${input.headline}. ${input.body}`
  const place = placeIn(all) ?? (input.place?.trim() || null)
  const d = dateOf(all)
  return {
    place,
    placeUpper: place ? up(place) : null,
    money: moneyOf(all),
    count: countOf(all),
    change: changeOf(all),
    previous: previousOf(input.body),
    occupancy: occupancyOf(all),
    period: periodOf(all),
    beds: bedsOf(all),
    openingYear: openingYearOf(all),
    jobs: jobsOf(all),
    status: statusOf(all),
    dateLabel: d ? `${d.day} ${d.month}` : null,
    route: routeOf(all),
    transport: transportOf(all),
    site: siteOf(all),
    hours: hoursOf(all),
    visit: visitStatusOf(all),
    notes: notesOf(all, place),
    guide: guideOf(input.body),
    tagline: taglineOf(input.body, input.headline),
  }
}
