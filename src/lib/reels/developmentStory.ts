/**
 * GELİŞME HABERİ (2 Oca 2027) — aynı olayın seçilen haberleri tek videoda, saat saat anlatılır (saf; istemci + sunucu).
 * Metni yazdıran ve denetleyen kısım developmentWriter.ts'tedir (sunucu).
 * Toplu haberden farkı: haberler ayrı ayrı özetlenmez; metin tek seferde, bir öncekini tekrar etmeden yazılır ve her
 * bölüm saatiyle açılır. Saati yapay zekâ uyduramaz: ya haberin metninde yazar ya da kaynağın yayın saatidir.
 */
import { spokenWording } from './ttsNormalize'

export const DEVELOPMENT_MAX = 12
export const DEVELOPMENT_TITLE = 'Dakika Dakika Gelişmeler'
/** Bölüm başına anlatım: yaklaşık 15-25 saniye. */
export const DEVELOPMENT_TEXT_MAX = 380
/** Editörün elle yazabileceği üst sınır. */
export const DEVELOPMENT_EDIT_MAX = 900

/** olay: saat haberin metninde yazıyor ya da editör girdi · haber: kaynağın haberi geçtiği saat */
export type DevelopmentTimeKind = 'olay' | 'haber'
export type DevelopmentSegment = {
  newsId: string
  /** «14.20»; bilinmiyorsa boş (saat söylenmez) */
  time: string
  /** İstanbul günü «2027-01-02»; bilinmiyorsa boş */
  day: string
  kind: DevelopmentTimeKind
  text: string
}
export type DevelopmentPlan = { title: string; segments: DevelopmentSegment[]; source: 'ai' | 'rules' }

const TIME = /^([01]\d|2[0-3])\.([0-5]\d)$/
export const isClock = (v: string): boolean => TIME.test(v)
/** «9:05», «09.05» → «09.05»; saat değilse boş. */
export function tidyClock(v: unknown): string {
  const m = typeof v === 'string' ? /^\s*(\d{1,2})[.:](\d{2})\s*$/.exec(v) : null
  const t = m ? `${m[1]!.padStart(2, '0')}.${m[2]}` : ''
  return isClock(t) ? t : ''
}

/** Anın İstanbul günü ve saati. */
export function istanbulClock(ms: number | null | undefined): { day: string; time: string } {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return { day: '', time: '' }
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(ms)).map((x) => [x.type, x.value]),
  )
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}.${p.minute}` }
}

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
export const dayLabel = (day: string): string => {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(day)
  return m ? `${Number(m[2])} ${MONTHS[Number(m[1]) - 1] ?? ''}`.trim() : ''
}

/** Birden çok güne yayılan anlatımda gün de söylenir. */
const manyDays = (segs: readonly DevelopmentSegment[]): boolean => new Set(segs.filter((s) => s.time).map((s) => s.day).filter(Boolean)).size > 1

/**
 * Bölümün başında okunan saat. Kaynağın yayın saati olayın saati gibi söylenmez («itibarıyla gelen bilgi»).
 * Aynı dakikadaki ikinci gelişmede saat yinelenmez.
 */
export function developmentCue(segs: readonly DevelopmentSegment[], i: number): string {
  const s = segs[i]!
  if (!s.time) return ''
  const prev = segs[i - 1]
  const sameDay = !!prev?.time && prev.day === s.day
  if (sameDay && prev.time === s.time) return ''
  const day = manyDays(segs) && !sameDay ? dayLabel(s.day) : ''
  const clock = spokenWording(`Saat ${s.time}${s.kind === 'haber' ? ' itibarıyla gelen bilgi' : ''}.`)
  return day ? `${day}, ${clock.charAt(0).toLocaleLowerCase('tr-TR')}${clock.slice(1)}` : clock
}
export const developmentLine = (segs: readonly DevelopmentSegment[], i: number): string => `${developmentCue(segs, i)} ${segs[i]!.text}`.trim()

/** Ekrandaki ve açıklamadaki saat: «14.20» ya da «1 Ocak 23.40». */
export function developmentLabel(segs: readonly DevelopmentSegment[], i: number): string {
  const s = segs[i]!
  return s.time ? [manyDays(segs) ? dayLabel(s.day) : '', s.time].filter(Boolean).join(' ') : ''
}

const stamp = (s: { day: string; time: string }): string | null => (s.time ? `${s.day} ${s.time}` : null)
/** Saat sırası; saati bilinmeyen bölüm kendinden öncekinin yanında kalır. */
export function byTime<T>(items: readonly T[], at: (x: T) => { day: string; time: string }): T[] {
  let last = ''
  return items
    .map((x, i) => ({ x, i, k: (last = stamp(at(x)) ?? last) }))
    .sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : a.i - b.i))
    .map((r) => r.x)
}
export const inTimeOrder = <T,>(items: readonly T[], at: (x: T) => { day: string; time: string }): boolean => byTime(items, at).every((x, i) => x === items[i])

const plain = (s: string): string => s.replace(/\s+/g, ' ').trim()

/** Editörden dönen bölümler; seçilen haberlerin hepsi için geçerli metin yoksa nedeni söylenir. */
export function readSegments(v: unknown, newsIds: readonly string[]): { segments: DevelopmentSegment[] } | { error: string } {
  const list = Array.isArray(v) ? (v as Array<Record<string, unknown>>) : []
  const out: DevelopmentSegment[] = []
  for (const [i, id] of newsIds.entries()) {
    const g = list.find((x) => x && typeof x === 'object' && x.newsId === id)
    const text = typeof g?.text === 'string' ? plain(g.text) : ''
    if (text.length < 25) return { error: `${i + 1}. gelişmenin metni eksik ya da çok kısa` }
    if (text.length > DEVELOPMENT_EDIT_MAX) return { error: `${i + 1}. gelişmenin metni en çok ${DEVELOPMENT_EDIT_MAX} karakter olabilir` }
    const time = typeof g?.time === 'string' ? g.time.trim() : ''
    if (time && !tidyClock(time)) return { error: `${i + 1}. gelişmenin saati geçersiz; 14.20 gibi yazın` }
    out.push({ newsId: id, time: tidyClock(time), day: typeof g?.day === 'string' && dayLabel(g.day) ? g.day : '', kind: g?.kind === 'haber' ? 'haber' : 'olay', text })
  }
  return { segments: out }
}

/** Yaklaşık video süresi (sn): okuma ≈ 14 karakter/sn, bölüm geçişi, açılış ve kapanış. */
export const developmentSeconds = (segs: readonly DevelopmentSegment[]): number =>
  Math.round(segs.reduce((n, _, i) => n + developmentLine(segs, i).length / 14 + 1, 8))

