/**
 * MAGAZİN · KÜLTÜR ŞABLONLARI (Aralık 2026) — haber metninden şablonların çiplerine giden bilgiler (saf, I/O yok):
 *  • Dizi / TV  — bölüm numarası, yayın saati («bu akşam 20.00»), final / yeni bölüm / yeni sezon
 *  • Sanatçı    — sanatçı adı (başlığın başındaki özel ad), tırnaklı söz
 *  • Konser     — tarih (gün + ay), saat, mekân, bilet satışı
 *  • Sinema     — film adı (tırnak), vizyon tarihi, tür, süre
 *  • Tiyatro    — oyun adı, sahne, tarih (aralık olabilir), yöneten, prömiyer
 * Uydurma bilgi üretilmez: metinde olmayan çip gösterilmez.
 */

export type KulturFacts = {
  /** başlıktaki vurgulanacak kelime sırası (Paparazzi) */
  emphasis: number
  episode: string | null
  airTime: string | null
  showTag: string | null
  artist: string | null
  quote: string | null
  day: string | null
  month: string | null
  time: string | null
  venue: string | null
  ticketSale: boolean
  title: string | null
  genre: string | null
  duration: string | null
  dateRange: string | null
  director: string | null
  premiere: boolean
  /** «vizyona giriyor / vizyonda» geçiyor */
  vizyon: boolean
}

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
const MONTH_RE = MONTHS.join('|')
const TIME_RE = /\b(?:saat\s+)?([01]?\d|2[0-3])[.:]([0-5]\d)\b/u

const lower = (s: string) => s.toLocaleLowerCase('tr-TR')

export function episodeOf(t: string): string | null {
  const m = /(\d{1,4})\s*\.\s*bölüm/iu.exec(t)
  return m ? `${m[1]}. Bölüm` : null
}

export function airTimeOf(t: string): string | null {
  const m = TIME_RE.exec(t)
  if (!m) return null
  const hm = `${m[1]!.padStart(2, '0')}.${m[2]}`
  const day = /bu\s+akşam/iu.test(t) ? 'Bu akşam' : /yarın\s+akşam|yarın/iu.test(t) ? 'Yarın' : (/(Pazartesi|Salı|Çarşamba|Perşembe|Cuma|Cumartesi|Pazar)/u.exec(t)?.[1] ?? null)
  return day ? `${day} ${hm}` : hm
}

export function showTagOf(t: string): string | null {
  if (/sezon\s+finali|final\s+bölüm|finalinde|final\s+yap/iu.test(t)) return 'FİNAL'
  if (/yeni\s+sezon/iu.test(t)) return 'YENİ SEZON'
  if (/yeni\s+bölüm|bölümünde|fragman/iu.test(t)) return 'YENİ BÖLÜM'
  return null
}

const NOT_NAME = /^(Ünlü|Sevilen|Usta|Genç|Yeni|Dünyaca|Ödüllü|Popüler|Şarkıcı|Oyuncu|Sanatçı|Rap|Pop|Rock|Türk|Ünlüler|Yılın|Bu|Bir|Dizi|Film)$/u

/** Başlığın başındaki 2–3 büyük harfli kelime (ör. «Deniz Yalın yeni albümünü …» → Deniz Yalın); iyelik eki atılır. */
export function artistOf(headline: string): string | null {
  const words = headline.replace(/[“”"«»]/g, '').split(/\s+/)
  const out: string[] = []
  for (const w of words) {
    const clean = w.replace(/['’][\p{L}]+$/u, '').replace(/[,:;.!?]+$/u, '')
    if (!/^[A-ZÇĞİÖŞÜ][\p{Ll}]+$/u.test(clean) || NOT_NAME.test(clean)) {
      if (out.length) break
      continue
    }
    out.push(clean)
    if (out.length === 3 || clean !== w) break
  }
  return out.length >= 2 ? out.join(' ') : null
}

export function quoteOf(t: string): string | null {
  const q = /[“"«]([^”"»]{10,90})[”"»]/u.exec(t)
  return q ? q[1]!.trim() : null
}

export function dateOf(t: string): { day: string; month: string } | null {
  const m = new RegExp(`\\b(\\d{1,2})\\s+(${MONTH_RE})`, 'u').exec(t)
  return m ? { day: m[1]!, month: m[2]! } : null
}

export function dateRangeOf(t: string): string | null {
  const r = new RegExp(`\\b(\\d{1,2})\\s*[-–]\\s*(\\d{1,2})\\s+(${MONTH_RE})`, 'u').exec(t)
  if (r) return `${r[1]}–${r[2]} ${r[3]}`
  const d = dateOf(t)
  return d ? `${d.day} ${d.month}` : null
}

const VENUE_RE = /((?:[A-ZÇĞİÖŞÜ][\p{L}]+\s+){1,3}(?:Sahnesi|Arena|Salonu|Stadyumu|Stadı|Amfitiyatrosu|Amfi|Kültür Merkezi|Sanat Merkezi|Konser Salonu|Tiyatrosu|Sahne|Hall|Parkı|Meydanı|Kongre Merkezi|Opera Binası))/u

export function venueOf(t: string): string | null {
  const m = VENUE_RE.exec(t)
  if (!m) return null
  const words = m[1]!.trim().split(' ')
  const sentenceStart = m.index === 0 || /[.!?]\s*$/u.test(t.slice(0, m.index))
  return (sentenceStart && words.length > 2 ? words.slice(1) : words).join(' ')
}

const GENRES = ['dram', 'komedi', 'gerilim', 'korku', 'aksiyon', 'animasyon', 'belgesel', 'bilim kurgu', 'romantik', 'macera', 'fantastik', 'polisiye', 'biyografi', 'müzikal']

export function genreOf(t: string): string | null {
  const l = lower(t)
  const g = GENRES.find((x) => new RegExp(`(^|[^\\p{L}])${x}`, 'u').test(l))
  return g ? g.charAt(0).toLocaleUpperCase('tr-TR') + g.slice(1) : null
}

export function durationOf(t: string): string | null {
  const m = /(\d{2,3})\s*dakika/iu.exec(t)
  if (m) {
    const n = Number(m[1])
    return n >= 60 ? `${Math.floor(n / 60)} sa ${n % 60 ? `${n % 60} dk` : ''}`.trim() : `${n} dk`
  }
  return null
}

export function directorOf(t: string): string | null {
  const a = /((?:[A-ZÇĞİÖŞÜ][\p{Ll}]+\s+){1,2}[A-ZÇĞİÖŞÜ][\p{Ll}]+)['’]?(?:ın|in|un|ün|nın|nin|nun|nün)?\s+(?:yönetmenliğini|yönetmenliğinde|rejisiyle|rejisini|sahneye koyduğu)/u.exec(t)
  if (a) return a[1]!.trim()
  const b = /(?:[Yy]önetmen(?:i)?|[Yy]öneten|[Rr]eji)\s*:?\s+((?:[A-ZÇĞİÖŞÜ][\p{Ll}]+\s*){2,3})/u.exec(t)
  return b ? b[1]!.trim() : null
}

export function kulturFacts(input: { headline: string; body: string }): KulturFacts {
  const body = (input.body || '').replace(/\s+/g, ' ').trim()
  const all = `${body} ${input.headline}.`
  const date = dateOf(all)
  const tm = TIME_RE.exec(all)
  const titleQ = /[“"«]([^”"»]{2,48})[”"»]/u.exec(input.headline)
  const bodyQuote = quoteOf(body)
  return {
    emphasis: -1,
    episode: episodeOf(all),
    airTime: airTimeOf(all),
    showTag: showTagOf(all),
    artist: artistOf(input.headline),
    quote: bodyQuote,
    day: date?.day ?? null,
    month: date?.month ?? null,
    time: tm ? `${tm[1]!.padStart(2, '0')}.${tm[2]}` : null,
    venue: venueOf(all),
    ticketSale: /bilet(?:ler)?\s+(?:satışa|satışta)|satışa\s+(?:çık|sun)/iu.test(all),
    title: titleQ ? titleQ[1]!.trim() : null,
    genre: genreOf(all),
    duration: durationOf(all),
    dateRange: dateRangeOf(all),
    director: directorOf(all),
    premiere: /prömiyer|gala/iu.test(all),
    vizyon: /vizyon/iu.test(all),
  }
}
