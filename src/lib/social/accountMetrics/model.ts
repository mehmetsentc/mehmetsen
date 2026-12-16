/**
 * HESAP RAPORLARI — hesap başına günlük takipçi / görüntülenme / beğeni (saf; tarayıcıda da çalışır).
 *
 * Firestore `socialAccountMetrics/{accountId}` (yalnız Admin SDK): hesap başına TEK belge, son 400 gün
 * `daysJson` içinde metin olarak durur. Böylece rapor 65 hesap için 65 okuma yapar, alan başına dizin oluşmaz.
 * Ölçülemeyen değer kayda hiç yazılmaz ve 0 gösterilmez. Gün sınırı Türkiye saatidir.
 */
import type { SocialAccountPlatform } from '../accounts/types'

export const ACCOUNT_METRICS = 'socialAccountMetrics'
export const DAY_MS = 86_400_000
const TR_OFFSET_MS = 3 * 3_600_000
export const KEEP_DAYS = 400
/** Platformdan geriye dönük istenebilen gün sayısı (Instagram / Threads). */
export const BACKFILL_DAYS = 30
export const BACKFILL_PER_RUN = 8

/** f: gün sonu takipçi · t: gün sonu toplam görüntülenme (YouTube) · v/l: o günün görüntülenme ve beğenisi · x: platforma soruldu */
export type DayRow = { f?: number; t?: number; v?: number; l?: number; x?: 1 }
export type Days = Record<string, DayRow>
export type MetricKey = 'followers' | 'views' | 'likes'
export const METRIC_KEYS: MetricKey[] = ['followers', 'views', 'likes']
/** ok · permission: izin gerekli · unsupported: platform/bağlantı vermiyor · error: son okuma başarısız */
export type MetricState = 'ok' | 'permission' | 'unsupported' | 'error'

export interface AccountMetricsDoc {
  accountId: string
  platform: SocialAccountPlatform
  daysJson: string
  latest: { followers: number; at: number } | null
  states: Partial<Record<MetricKey, MetricState>>
  /** hesap düzeyinde sorun (ör. needs_reauth) */
  problem: string | null
  measuredAt: number | null
  nextAt: number | null
  failures: number
}

export const trDay = (ms: number) => new Date(ms + TR_OFFSET_MS).toISOString().slice(0, 10)
export const dayStart = (day: string) => Date.parse(`${day}T00:00:00Z`) - TR_OFFSET_MS
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10)
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS)

export function parseDays(json: unknown): Days {
  if (typeof json !== 'string') return {}
  try {
    const v = JSON.parse(json) as unknown
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Days) : {}
  } catch {
    return {}
  }
}
export function packDays(days: Days): string {
  const keys = Object.keys(days).sort().slice(-KEEP_DAYS)
  return JSON.stringify(Object.fromEntries(keys.map((k) => [k, days[k]])))
}

/** Sorulacak günler: son üç gün her zaman (Meta verisi 48 saate kadar gecikir), sonra eksik günler yeniden eskiye. */
export function daysToFetch(days: Days, today: string): string[] {
  const out = [addDays(today, -1), addDays(today, -2), addDays(today, -3)]
  for (let i = 4; i <= BACKFILL_DAYS && out.length < BACKFILL_PER_RUN; i++) {
    const d = addDays(today, -i)
    if (!days[d]?.x) out.push(d)
  }
  return out
}
export const backfillLeft = (days: Days, today: string) => {
  for (let i = 1; i <= BACKFILL_DAYS; i++) if (!days[addDays(today, -i)]?.x) return true
  return false
}

/** Ertesi gün 03:00–05:00 (TR); hesaplar saate yayılır. */
export function nextDailyRun(now: number, accountId: string): number {
  let h = 0
  for (const c of accountId) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return dayStart(addDays(trDay(now), 1)) + 3 * 3_600_000 + (h % 120) * 60_000
}

// ── rapor ────────────────────────────────────────────────────────────────────

export const PERIODS = ['gun', 'hafta', 'ay'] as const
export type Period = (typeof PERIODS)[number]
export const PERIOD_DAYS: Record<Period, number> = { gun: 1, hafta: 7, ay: 30 }

/** value null = ölçüm yok; partial = dönemin bir kısmı ölçülmüş */
export type Cell = { value: number | null; partial: boolean }
export type Figures = { followersChange: Cell; views: Cell; likes: Cell }
export type Bucket = Figures & { from: string; to: string; followersEnd: number | null }
const NONE: Cell = { value: null, partial: false }

/** Gün sonu sayaçlarının farkı (takipçi; YouTube toplam görüntülenme). En az iki ölçüm ister. */
function change(days: Days, from: string, to: string, k: 'f' | 't'): Cell {
  const n = daysBetween(from, to) + 1
  const pts: Array<[number, number]> = []
  for (let i = -1; i < n; i++) {
    const v = days[addDays(from, i)]?.[k]
    if (v !== undefined) pts.push([i, v])
  }
  if (pts.length < 2) return NONE
  const a = pts[0]!
  const b = pts[pts.length - 1]!
  return { value: b[1] - a[1], partial: a[0] !== -1 || b[0] !== n - 1 }
}
function sum(days: Days, from: string, to: string, k: 'v' | 'l'): Cell {
  const n = daysBetween(from, to) + 1
  let total = 0
  let seen = 0
  for (let i = 0; i < n; i++) {
    const v = days[addDays(from, i)]?.[k]
    if (v === undefined) continue
    total += v
    seen++
  }
  return seen ? { value: total, partial: seen < n } : NONE
}
export function figures(days: Days, from: string, to: string): Figures {
  const views = sum(days, from, to, 'v')
  return { followersChange: change(days, from, to, 'f'), views: views.value !== null ? views : change(days, from, to, 't'), likes: sum(days, from, to, 'l') }
}

/** Biten son dönem (dün / son 7 gün / son 30 gün) ve bir önceki eşit dönem. */
export function summary(days: Days, period: Period, today: string): { from: string; to: string; now: Figures; before: Figures } {
  const n = PERIOD_DAYS[period]
  const to = addDays(today, -1)
  const from = addDays(today, -n)
  return { from, to, now: figures(days, from, to), before: figures(days, addDays(from, -n), addDays(from, -1)) }
}

/** Ayrıntı tablosu: son 30 gün · son 12 hafta (Pzt–Paz) · son 12 ay; yeniden eskiye, ölçüm olmayan dönem atlanır. */
export function buckets(days: Days, period: Period, today: string): Bucket[] {
  const last = addDays(today, -1)
  const out: Bucket[] = []
  let to = last
  for (let i = 0; i < (period === 'gun' ? 30 : 12); i++) {
    const d = new Date(`${to}T00:00:00Z`)
    const from = period === 'gun' ? to : period === 'hafta' ? addDays(to, -((d.getUTCDay() + 6) % 7)) : `${to.slice(0, 7)}-01`
    const f = figures(days, from, to)
    let followersEnd: number | null = null
    for (let x = to; x >= from && followersEnd === null; x = addDays(x, -1)) followersEnd = days[x]?.f ?? null
    if (followersEnd !== null || f.views.value !== null || f.likes.value !== null) out.push({ from, to, ...f, followersEnd })
    to = addDays(from, -1)
  }
  return out
}

export interface AccountReportRow {
  id: string
  platform: SocialAccountPlatform
  name: string
  owner: string
  status: string
  followers: number | null
  measuredAt: number | null
  states: Partial<Record<MetricKey, MetricState>>
  problem: string | null
  now: Figures
  before: Figures
}
export interface AccountReport {
  enabled: boolean
  period: Period
  from: string
  to: string
  rows: AccountReportRow[]
}
