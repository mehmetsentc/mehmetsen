/**
 * ASAYİŞ ŞABLONLARI (Aralık 2026) — haber metninden şablonların ihtiyaç duyduğu bilgiler (saf, I/O yok):
 *  • Olay akışı   — saatli adımlar («14.05'te ihbar yapıldı» → 14:05 · İhbar yapıldı); saat yoksa cümle sırası
 *  • Operasyon    — rakam kartları («12 adreste», «8 şüpheli gözaltına», «3.400 paket»)
 *  • Mahkeme      — mahkeme adı, karar durumu (tutukluluk / tahliye / beraat …), sonraki duruşma, tırnaklı alıntı
 *  • Uyarı        — dolandırıcılık türü (SMS, telefon, kargo …), örnek mesaj ve genel korunma maddeleri
 *  • Olay haritası — yer adından değişmeyen bir «temsili harita» tohumu
 * Uydurma bilgi üretilmez: metinde olmayan saat / rakam / tarih gösterilmez (yalnız genel korunma önerileri sabittir).
 */
import { maskInnerDots, unmaskDots } from '@/lib/text/sentenceDots'

export type TimelineStep = { time: string | null; text: string }
export type StatCard = { value: string; label: string }
export type CourtFacts = {
  court: string | null
  status: string | null
  nextHearing: string | null
  quote: string | null
}
export type ScamFacts = { kind: string; message: string | null; tips: string[] }

export type AsayisFacts = {
  steps: TimelineStep[]
  stats: StatCard[]
  court: CourtFacts
  scam: ScamFacts
  /** temsili haritanın tohumu (yer adından) */
  mapSeed: number
  /** sokak / mahalle adı (harita kartı için) */
  street: string | null
}

const MONTHS = 'Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık'

export function sentencesOf(text: string): string[] {
  return maskInnerDots(text.replace(/\s+/g, ' '))
    .split(/(?<=[.!?…])\s+(?=[A-ZÇĞİÖŞÜ0-9"“'])/u)
    .map((s) => unmaskDots(s).trim())
    .filter((s) => s.length > 3)
}

/** Cümleyi kelime sınırında kısaltır (sonuna nokta koymaz). */
export function shorten(s: string, max: number): string {
  const t = s.replace(/[.!?…]+$/u, '').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max + 1)
  const i = cut.lastIndexOf(' ')
  return `${(i > max * 0.5 ? cut.slice(0, i) : t.slice(0, max)).replace(/[,;:–-]+$/u, '')}…`
}

const capFirst = (s: string) => (s ? s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1) : s)

const TIME_RE = /\b(?:saat\s+)?([01]?\d|2[0-3])[.:]([0-5]\d)(?:\s*(?:'|’)?(?:te|ta|de|da|sularında|civarında|itibarıyla|itibariyle))?\b/iu

/** Olay akışı: saatli cümleler (en çok 4); 2'den az saat varsa ilk cümleler sırayla. */
export function timelineSteps(text: string, max = 3): TimelineStep[] {
  const ss = sentencesOf(text)
  const timed: TimelineStep[] = []
  for (const s of ss) {
    const m = TIME_RE.exec(s)
    if (!m) continue
    const time = `${m[1]!.padStart(2, '0')}:${m[2]}`
    const rest = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).replace(/^[\s,]+|[\s,]+$/g, '').replace(/\s+/g, ' ')
    timed.push({ time, text: capFirst(shorten(rest, 46)) })
    if (timed.length >= max) break
  }
  if (timed.length >= 2) return timed
  return ss.slice(0, max).map((s) => ({ time: null, text: shorten(s, 40) }))
}

const UNIT = [
  'adres(?:te|e)?', 'şüpheli', 'kişi', 'gözaltı', 'zanlı', 'paket', 'kilo(?:gram)?', 'kg', 'gram', 'adet', 'araç', 'silah', 'tabanca', 'fişek',
  'litre', 'ton', 'kök', 'hap', 'uyuşturucu', 'tutuklama', 'tutuklandı', 'operasyon', 'ekip', 'personel', 'polis', 'jandarma', 'milyon', 'bin',
].join('|')
const STAT_RE = new RegExp(`(\\d{1,3}(?:\\.\\d{3})+|\\d+(?:,\\d+)?)\\s+((?:${UNIT})[\\p{L}]*(?:\\s+[\\p{L}]+){0,3})`, 'giu')

const STOP_TAIL = /\s+(ve|ile|de|da|ki|bir|olarak|için|sonra|üzerine|edildi|alındı|yapıldı|düzenlendi|ele|geçirildi)$/iu

/** Operasyon: rakam + birim kartları (en çok 3, aynı birim bir kez). Yıl gibi sayılar atlanır. */
export function statCards(text: string, max = 3): StatCard[] {
  const out: StatCard[] = []
  const seen = new Set<string>()
  for (const m of text.replace(/\s+/g, ' ').matchAll(STAT_RE)) {
    const value = m[1]!
    const n = Number(value.replace(/\./g, '').replace(',', '.'))
    if (/^(19|20)\d\d$/.test(value) || n === 0) continue
    let label = m[2]!.trim().replace(/[.,;:]+$/u, '')
    // etiket 3 kelimeyi aşmasın, bağlaçla bitmesin
    label = label.split(' ').slice(0, 3).join(' ')
    for (let i = 0; i < 3 && STOP_TAIL.test(label); i++) label = label.replace(STOP_TAIL, '')
    const key = label.split(' ')[0]!.toLocaleLowerCase('tr-TR').slice(0, 5)
    // aynı sayı ya da aynı birim bir kez («8 gözaltı» başlıkta, «8 şüpheli gözaltına» metinde)
    if (seen.has(key) || seen.has(`#${value}`)) continue
    seen.add(key)
    seen.add(`#${value}`)
    out.push({ value, label })
    if (out.length >= max) break
  }
  return out
}

const COURT_RE = /((?:[A-ZÇĞİÖŞÜ][\p{L}]+\s+){0,2}(?:\d+\.\s*)?(?:Ağır Ceza|Asliye Ceza|Asliye Hukuk|Sulh Ceza Hakimliği|Sulh Ceza|Çocuk|İdare|Anayasa|Aile)(?:\s+Mahkemesi)?)/u
const STATUS: Array<[RegExp, string]> = [
  [/beraat/iu, 'Beraat kararı'],
  [/tahliye/iu, 'Tahliye edildi'],
  [/tutukluluğ(?:un|u)\s+devam|tutukluluk\s+hâli?nin\s+devam/iu, 'Tutukluluk sürüyor'],
  [/tutuklan(?:dı|arak)|tutuklama\s+karar/iu, 'Tutuklandı'],
  [/adli\s+kontrol/iu, 'Adli kontrol'],
  [/(\d+)\s+yıl(?:\s+\d+\s+ay)?\s+hapis/iu, ''],
  [/müebbet|ağırlaştırılmış/iu, 'Müebbet hapis'],
  [/ertelen(?:di)?/iu, 'Duruşma ertelendi'],
  [/iddianame\s+kabul/iu, 'İddianame kabul edildi'],
]

/** Mahkeme: mahkeme adı, durum rozeti, sonraki duruşma tarihi, tırnaklı alıntı. */
export function courtFacts(text: string): CourtFacts {
  const t = text.replace(/\s+/g, ' ')
  const court = COURT_RE.exec(t)?.[1]?.trim() ?? null
  let status: string | null = null
  for (const [re, label] of STATUS) {
    const m = re.exec(t)
    if (!m) continue
    status = label || `${m[0].replace(/\s+/g, ' ').replace(/^./u, (c) => c.toLocaleUpperCase('tr-TR'))} cezası`
    break
  }
  const hearing = new RegExp(`(\\d{1,2}\\s+(?:${MONTHS}))(?:\\s+\\d{4})?(?:'?[dt][ae])?[^.]{0,40}?(?:duruşma|ertelen|görülmeye)|(?:duruşma|dava)[^.]{0,40}?(\\d{1,2}\\s+(?:${MONTHS}))`, 'iu').exec(t)
  const nextHearing = hearing ? (hearing[1] ?? hearing[2] ?? null) : null
  const q = /[“"«]([^”"»]{12,140})[”"»]/u.exec(t)
  return { court, status, nextHearing, quote: q ? q[1]!.trim() : null }
}

const SCAM_KINDS: Array<[RegExp, string, string[]]> = [
  [/kargo/iu, 'KARGO DOLANDIRICILIĞI', ['Bağlantıya tıklamayın', 'Kart bilgisi paylaşmayın', 'Kargoyu firmanın kendi uygulamasından sorgulayın']],
  [/sms|kısa mesaj|mesaj/iu, 'SMS DOLANDIRICILIĞI', ['Bağlantıya tıklamayın', 'Şifre ve kart bilgisi paylaşmayın', 'Şüphelenirseniz kurumu kendiniz arayın']],
  [/polis|savcı|asker|jandarma|kendini.*(?:memur|yetkili)/iu, 'SAHTE YETKİLİ UYARISI', ['Devlet telefonla para istemez', 'Kimseye para ya da altın teslim etmeyin', 'Şüphelenirseniz 155\'i arayın']],
  [/banka|kredi kartı|hesap/iu, 'BANKA DOLANDIRICILIĞI', ['Banka şifrenizi hiç kimse istemez', 'Gelen bağlantılara tıklamayın', 'Bankanızı kendiniz arayın']],
  [/ilan|kiralık|satılık|kapora/iu, 'SAHTE İLAN UYARISI', ['Görmeden kapora göndermeyin', 'Satıcının kimliğini doğrulayın', 'Güvenli ödeme yolunu kullanın']],
  [/yatırım|kripto|borsa|kazanç/iu, 'SAHTE YATIRIM UYARISI', ['Garantili kazanç vaadine inanmayın', 'Lisanssız sitelere para yatırmayın', 'SPK listesinden kontrol edin']],
  [/telefon|aranıp|arayarak/iu, 'TELEFON DOLANDIRICILIĞI', ['Telefonda kişisel bilgi vermeyin', 'Para isteyen aramayı kapatın', 'Şüphelenirseniz 155\'i arayın']],
]

/** Uyarı: dolandırıcılık türü + metindeki tırnaklı örnek mesaj + genel korunma maddeleri. */
export function scamFacts(text: string): ScamFacts {
  const t = text.replace(/\s+/g, ' ')
  const hit = SCAM_KINDS.find(([re]) => re.test(t))
  const q = /[“"«]([^”"»]{8,110})[”"»]/u.exec(t)
  return {
    kind: hit ? hit[1] : 'DİKKAT: YENİ DOLANDIRICILIK',
    message: q ? q[1]!.trim() : null,
    tips: hit ? hit[2] : ['Tanımadığınız bağlantılara tıklamayın', 'Şifre ve kart bilgisi paylaşmayın', 'Şüphelenirseniz 155\'i arayın'],
  }
}

/** Haberde geçen cadde / sokak / mahalle / bulvar adı (harita kartı). */
export function streetOf(text: string): string | null {
  const m = /((?:[A-ZÇĞİÖŞÜ][\p{L}]+\s+){1,3}(?:Caddesi|Cadde|Sokağı|Sokak|Bulvarı|Mahallesi|Meydanı|Yolu|Kavşağı|Köprüsü))/u.exec(text)
  if (!m) return null
  const words = m[1]!.trim().split(' ')
  // cümle başındaki büyük harfli kelime sokak adına dahil değil («Kaza Çarşı Caddesi'nde» → Çarşı Caddesi)
  const sentenceStart = m.index === 0 || /[.!?]\s*$/u.test(text.slice(0, m.index))
  return (sentenceStart && words.length > 2 ? words.slice(1) : words).join(' ')
}

export function seedOf(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function asayisFacts(input: { headline: string; body: string; place?: string | null }): AsayisFacts {
  const text = `${input.body || ''}`.trim() || input.headline
  // metin önce (başlıktaki tırnak / rakam metindekini gölgelemesin), başlık sonra
  const all = `${text} ${input.headline}.`
  const court = courtFacts(all)
  const scam = scamFacts(all)
  // başlık tırnağı (ör. «“Kargonuz bekliyor” mesajıyla …») örnek mesaj / alıntı sayılmaz; metinde yoksa boş
  if (scam.message && !text.includes(scam.message)) scam.message = null
  if (court.quote && !text.includes(court.quote)) court.quote = null
  // sokak adına yer adı karışmasın («Yeni Mahalle Çarşı Caddesi» → Çarşı Caddesi)
  const place = input.place?.trim()
  const streetText = place ? all.split(place).join(', ') : all
  return {
    steps: timelineSteps(text),
    stats: statCards(all),
    court,
    scam,
    mapSeed: seedOf(`${place ?? ''}|${input.headline}`),
    street: streetOf(streetText),
  }
}
