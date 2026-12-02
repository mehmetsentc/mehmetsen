import type { NaEvent, TicketOffer } from '@/types/event'

/**
 * Client-safe event identity + dedupe helpers (no env/secret access), shared by
 * the server aggregator, daily sync, and the client merge in `useEvents`.
 */

/** FNV-1a base36 hash — deterministic and dependency-free. */
function stableHash(input: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(36)
}

/**
 * Content fingerprint for incremental sync. When unchanged, Firestore writes
 * are skipped even though providers are re-scraped daily.
 */
export function buildEventFingerprint(
  event: Pick<
    NaEvent,
    | 'title'
    | 'description'
    | 'category'
    | 'citySlug'
    | 'venue'
    | 'startsAt'
    | 'endsAt'
    | 'coverImageUrl'
    | 'ticketUrl'
    | 'lat'
    | 'lng'
  >
): string {
  const parts = [
    event.title,
    event.description ?? '',
    event.category,
    event.citySlug,
    event.venue ?? '',
    event.startsAt,
    event.endsAt ?? '',
    event.coverImageUrl ?? '',
    event.ticketUrl ?? '',
    event.lat ?? '',
    event.lng ?? '',
  ]
  return stableHash(parts.join('|'))
}

/**
 * Identity key for an event, independent of its source. Two events that share a
 * normalized title + start time + venue are considered the same real-world
 * event even if they came from different platforms (or both Firestore and a
 * ticket provider).
 */
export function eventIdentityKey(parts: {
  title: string
  startsAt: string
  venue?: string
}): string {
  const norm = (s: string) =>
    s
      .toLocaleLowerCase('tr-TR')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
  return [norm(parts.title), parts.startsAt, norm(parts.venue ?? '')].join('|')
}

/** How "complete" an event is — used to pick the best of two duplicates. */
function richness(e: NaEvent): number {
  return (
    (e.coverImageUrl ? 1 : 0) +
    (e.ticketUrl ? 1 : 0) +
    (e.lat !== undefined && e.lng !== undefined ? 1 : 0) +
    (e.description ? 1 : 0)
  )
}

/**
 * Dedupes a list of events. Earlier sources win ties only via richness; when an
 * identity key repeats we keep the richer record. Also collapses exact `id`
 * duplicates. Order of first appearance is otherwise preserved.
 */
export function dedupeEvents(events: NaEvent[]): NaEvent[] {
  const byKey = new Map<string, NaEvent>()
  const order: string[] = []

  for (const event of events) {
    const key = eventIdentityKey({
      title: event.title,
      startsAt: event.startsAt,
      venue: event.venue,
    })
    const existing = byKey.get(key)
    if (!existing) {
      byKey.set(key, event)
      order.push(key)
    } else if (richness(event) > richness(existing)) {
      byKey.set(key, event)
    }
  }

  return order.map((key) => byKey.get(key)!)
}

const DISPLAY_TIME_WINDOW_MIN = 2

const foldCache = new Map<string, string>()
function foldDisplay(value: string): string {
  const hit = foldCache.get(value)
  if (hit !== undefined) return hit
  const out = foldDisplayRaw(value)
  if (foldCache.size > 20_000) foldCache.clear()
  foldCache.set(value, out)
  return out
}
function foldDisplayRaw(value: string): string {
  return value
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function titlesCompatible(a: string, b: string): boolean {
  const na = foldDisplay(a)
  const nb = foldDisplay(b)
  if (!na || !nb) return false
  if (na === nb) return true
  const shorter = na.length <= nb.length ? na : nb
  const longer = na.length <= nb.length ? nb : na
  return shorter.length >= 6 && longer.includes(shorter)
}

function venuesCompatible(a?: string, b?: string): boolean {
  const na = foldDisplay(a ?? '')
  const nb = foldDisplay(b ?? '')
  if (!na || !nb) return true
  if (na === nb) return true
  const shorter = na.length <= nb.length ? na : nb
  const longer = na.length <= nb.length ? nb : na
  return shorter.length >= 4 && longer.includes(shorter)
}

/**
 * İstanbul günü ve dakikası. Türkiye 2016'dan beri sabit UTC+3 (yaz saati yok); eskiden her
 * çağrıda iki Intl.DateTimeFormat kuruluyordu ve binlerce etkinliğin ikili karşılaştırmasında
 * Etkinlik Masası'nı dakikalarca kilitliyordu. Sonuç ayrıca önbelleklenir.
 */
const IST_OFFSET_MS = 3 * 3600_000
const dmCache = new Map<string, { date: string; minutes: number } | null>()
function istanbulDateAndMinutes(iso: string): { date: string; minutes: number } | null {
  const hit = dmCache.get(iso)
  if (hit !== undefined) return hit
  const t = new Date(iso).getTime()
  let out: { date: string; minutes: number } | null = null
  if (!Number.isNaN(t)) {
    const d = new Date(t + IST_OFFSET_MS)
    out = { date: d.toISOString().slice(0, 10), minutes: d.getUTCHours() * 60 + d.getUTCMinutes() }
  }
  if (dmCache.size > 20_000) dmCache.clear()
  dmCache.set(iso, out)
  return out
}

function biletixEventCode(url?: string): string | null {
  const value = url?.trim()
  if (!value) return null
  const performance = value.match(/\/performance\/([A-Za-z0-9]+)/i)
  if (performance) return performance[1].toUpperCase()
  const event = value.match(/\/etkinlik\/([A-Za-z0-9]+)/i)
  return event?.[1]?.toUpperCase() ?? null
}

function sameDisplayOccurrence(a: NaEvent, b: NaEvent): boolean {
  if ((a.citySlug ?? '') !== (b.citySlug ?? '') || !a.citySlug) return false
  const timeA = istanbulDateAndMinutes(a.startsAt)
  const timeB = istanbulDateAndMinutes(b.startsAt)
  if (!timeA || !timeB || timeA.date !== timeB.date) return false
  if (Math.abs(timeA.minutes - timeB.minutes) > DISPLAY_TIME_WINDOW_MIN) return false
  if (!venuesCompatible(a.venue, b.venue)) return false
  const codeA = biletixEventCode(a.ticketUrl)
  const codeB = biletixEventCode(b.ticketUrl)
  if (codeA && codeB) return codeA === codeB
  return titlesCompatible(a.title, b.title)
}

/**
 * Kaynak güvenilirliği (yüksek = önce). Editörün kendi kaydı en önde; resmî / büyük bilet
 * platformları sonra; toplayıcı siteler en sonda. Listede olmayan kaynak 40 sayılır.
 */
export const EVENT_SOURCE_TRUST: Record<string, number> = {
  firestore: 120,
  admin: 120,
  'init-script': 110,
  biletix: 100,
  passo: 96,
  ticketmaster: 92,
  biletinial: 90,
  mobilet: 85,
  bubilet: 80,
  biletino: 72,
  bugece: 70,
  etkinlikio: 50,
  generic: 30,
}
export const sourceTrust = (source?: string): number => EVENT_SOURCE_TRUST[(source || 'firestore').toLowerCase()] ?? 40

const SOURCE_LABEL: Record<string, string> = { biletix: 'Biletix', passo: 'Passo', ticketmaster: 'Ticketmaster', biletinial: 'Biletinial', mobilet: 'Mobilet', bubilet: 'Bubilet', biletino: 'Biletino', bugece: 'Bugece', etkinlikio: 'etkinlik.io' }
export function sourceLabel(e: Pick<NaEvent, 'source' | 'provider'>): string {
  const s = (e.source || 'firestore').toLowerCase()
  if (SOURCE_LABEL[s]) return SOURCE_LABEL[s]
  if (e.provider) return e.provider
  if (['firestore', 'admin', 'init-script'].includes(s)) return 'NaHaber'
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** Yayınlanacak kayıt: önce görseli olan, sonra güvenilir kaynak, sonra dolu kayıt. */
export function eventPriority(e: NaEvent): number {
  return (e.coverImageUrl ? 10_000 : 0) + sourceTrust(e.source) * 10 + richness(e) + (e.venue ? 2 : 0)
}

function offersOf(e: NaEvent): TicketOffer[] {
  if (e.offers?.length) return e.offers
  return e.ticketUrl ? [{ source: (e.source || 'firestore').toLowerCase(), label: sourceLabel(e), url: e.ticketUrl, eventId: e.id }] : []
}

/** İki kopyayı birleştirir: kazanan yayınlanır, diğerinin bilet sayfası seçenek olur. */
function pickRicher(a: NaEvent, b: NaEvent): NaEvent {
  const winner = eventPriority(b) > eventPriority(a) ? b : a
  const loser = winner === a ? b : a
  const offers: TicketOffer[] = []
  for (const o of [...offersOf(winner), ...offersOf(loser)].sort((x, y) => (x.eventId === winner.id ? -1 : 0) - (y.eventId === winner.id ? -1 : 0) || sourceTrust(y.source) - sourceTrust(x.source))) {
    if (!offers.some((p) => p.source === o.source || p.url === o.url)) offers.push(o)
  }
  return {
    ...winner,
    coverImageUrl: winner.coverImageUrl || loser.coverImageUrl,
    ticketUrl: winner.ticketUrl || loser.ticketUrl,
    venue: winner.venue || loser.venue,
    address: winner.address || loser.address,
    description: (winner.description?.length ?? 0) >= 40 ? winner.description : loser.description || winner.description,
    ...(offers.length ? { offers } : {}),
  }
}

/** Başlık kelimeleri (2+ harf, sık geçen dolgu sözcükleri hariç). */
const STOP = new Set(['konser', 'konseri', 'concert', 'live', 'canli', 'performans', 'gosteri', 'show', 'tour', 'turne', 'ile', 've', 'the', 'and', 'with', 'feat', 'ft', 'special', 'ozel', 'etkinlik', 'etkinligi', 'gecesi', 'night', 'party', 'parti'])
function titleTokens(t: string): Set<string> {
  return new Set(foldDisplay(t).split(' ').filter((w) => w.length >= 2 && !STOP.has(w)))
}
/** Farklı platformların yazımları: «Sezen Aksu Konseri» = «SEZEN AKSU», «Duman - Akustik» ⊃ «Duman». */
export function titlesLikelySame(a: string, b: string): boolean {
  if (titlesCompatible(a, b)) return true
  const A = titleTokens(a)
  const B = titleTokens(b)
  if (!A.size || !B.size) return false
  let common = 0
  for (const w of A) if (B.has(w)) common++
  const small = Math.min(A.size, B.size)
  return common >= 1 && common / small >= (small <= 2 ? 1 : 0.67)
}

/**
 * Farklı platformlardaki aynı etkinlik: aynı il ve gün, başlık uyumlu; mekân uyumlu ya da
 * saat farkı 90 dk'dan az (kapı açılış / başlangıç saati farkı). Aynı kaynağın iki kaydı
 * ayrı seans sayılır (bu kurala girmez).
 */
export function sameEventAcrossSources(a: NaEvent, b: NaEvent): boolean {
  if ((a.source || 'firestore') === (b.source || 'firestore')) return false
  if (!a.citySlug || a.citySlug !== b.citySlug) return false
  const ta = istanbulDateAndMinutes(a.startsAt)
  const tb = istanbulDateAndMinutes(b.startsAt)
  if (!ta || !tb || ta.date !== tb.date) return false
  if (!titlesLikelySame(a.title, b.title)) return false
  const near = Math.abs(ta.minutes - tb.minutes) <= 90 || ta.minutes === 0 || tb.minutes === 0
  const vA = foldDisplay(a.venue ?? '')
  const vB = foldDisplay(b.venue ?? '')
  if (vA && vB && !venuesCompatible(a.venue, b.venue) && !venueTokensOverlap(vA, vB)) {
    // mekân adlarında ortak kelime yoksa yalnız saat neredeyse aynıysa (≤ 15 dk) birleştir
    return Math.abs(ta.minutes - tb.minutes) <= 15
  }
  return near
}
const VENUE_STOP = new Set(['salon', 'salonu', 'sahne', 'sahnesi', 'merkez', 'merkezi', 'kultur', 'sanat', 'center', 'centre', 'hall', 'stage', 'park', 'parki', 'otel', 'hotel'])
function venueTokensOverlap(a: string, b: string): boolean {
  const B = new Set(b.split(' '))
  return a.split(' ').some((w) => w.length >= 4 && !VENUE_STOP.has(w) && B.has(w))
}

/**
 * Presentation-only collapse for listing cards. Same artist/city/day/time
 * (or same Biletix event code) becomes one row. Distinct sessions stay split.
 * Firestore documents are not deleted.
 */
export function collapseDisplayDuplicates(events: NaEvent[]): NaEvent[] {
  const unique = dedupeEvents(events)
  const parent = unique.map((_, index) => index)
  const find = (index: number): number => {
    if (parent[index] !== index) parent[index] = find(parent[index])
    return parent[index]
  }

  // küme başına kaynaklar: farklı platform eşleşmesi aynı kaynağın iki seansını tek kümeye sokmasın
  const srcs = unique.map((e) => new Set([(e.source || 'firestore').toLowerCase()]))
  const join = (i: number, j: number) => {
    const ri = find(i)
    const rj = find(j)
    if (ri === rj) return
    parent[rj] = ri
    for (const x of srcs[rj]!) srcs[ri]!.add(x)
  }
  for (let i = 0; i < unique.length; i += 1) {
    for (let j = i + 1; j < unique.length; j += 1) {
      if (sameDisplayOccurrence(unique[i], unique[j])) join(i, j)
      else if (sameEventAcrossSources(unique[i], unique[j])) {
        const si = srcs[find(i)]!
        const sj = srcs[find(j)]!
        if (![...sj].some((x) => si.has(x))) join(i, j)
      }
    }
  }

  const clusters = new Map<number, NaEvent[]>()
  unique.forEach((event, index) => {
    const root = find(index)
    const list = clusters.get(root) ?? []
    list.push(event)
    clusters.set(root, list)
  })

  const emitted = new Set<number>()
  const display: NaEvent[] = []
  unique.forEach((_, index) => {
    const root = find(index)
    if (emitted.has(root)) return
    emitted.add(root)
    const cluster = clusters.get(root) ?? []
    let winner = cluster[0]
    for (let i = 1; i < cluster.length; i += 1) {
      winner = pickRicher(winner, cluster[i])
    }
    if (winner) display.push(winner)
  })
  return display
}
