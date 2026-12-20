import 'server-only'

/**
 * FinOps (19 Ara 2026): son 24 saatin `reelJobs` kayıtları için süreç içi önbellek.
 *
 * Görev Merkezi (`/api/admin/gorev-merkezi`) ve üretim takibi (`/api/admin/jobs/mine`) panel
 * açık kaldıkça 3–30 sn'de bir son 24 saatin 150 işini baştan okuyordu (≈150 bin okuma/gün).
 * Biten bir iş bir daha değişmez; yalnız yeni ve süren işler değişir. Bu yüzden:
 *  - 10 dakikada bir (ve ilk istekte) eskisi gibi tam sorgu,
 *  - arada yalnız (a) en yeni işten sonra başlayanlar ve (b) bitmemiş / yeni bitmiş işler okunur.
 * Dönen kayıtlar tam sorguyla birebir aynı biçimdedir (startedAt'e göre yeniden eskiye).
 * `REEL_JOBS_RECENT_CACHE=0` önbelleği kapatır (her istekte eski tam sorgu).
 */
import { getAdminFirestore } from '@/lib/firebase/admin'

export type ReelJobRow = { id: string; data: Record<string, unknown> }

const COLLECTION = 'reelJobs'
export const RECENT_JOBS_WINDOW_MS = 24 * 3600_000
export const RECENT_JOBS_LIMIT = 150
const FULL_REFRESH_MS = 10 * 60_000
/** Bittikten sonra son yazımlar (adım kaydı, sonuç) gelebilir: bu süre boyunca yeniden okunur. */
const SETTLE_GRACE_MS = 3 * 60_000
const MAX_REFRESH_IDS = 100
const OVERLAP_MS = 15_000

type Cache = { rows: Map<string, ReelJobRow>; fullAt: number }
let cache: Cache | null = null
let inflight: Promise<ReelJobRow[]> | null = null

function num(v: unknown): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

/** Değişebilecek kayıt: bitmemiş ya da kısa süre önce bitmiş. */
export function needsRefresh(data: Record<string, unknown>, now: number): boolean {
  const status = String(data.status ?? '')
  if (status !== 'done' && status !== 'failed') return true
  const finishedAt = num(data.finishedAt)
  return !finishedAt || now - finishedAt < SETTLE_GRACE_MS
}

function sorted(rows: Iterable<ReelJobRow>, now: number): ReelJobRow[] {
  return [...rows]
    .filter((r) => num(r.data.startedAt) >= now - RECENT_JOBS_WINDOW_MS)
    .sort((a, b) => num(b.data.startedAt) - num(a.data.startedAt))
    .slice(0, RECENT_JOBS_LIMIT)
}

async function fullLoad(now: number): Promise<ReelJobRow[]> {
  const snap = await getAdminFirestore()
    .collection(COLLECTION)
    .where('startedAt', '>=', now - RECENT_JOBS_WINDOW_MS)
    .orderBy('startedAt', 'desc')
    .limit(RECENT_JOBS_LIMIT)
    .get()
  return snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
}

async function incremental(c: Cache, now: number): Promise<void> {
  const db = getAdminFirestore()
  const col = db.collection(COLLECTION)
  let newest = 0
  for (const r of c.rows.values()) newest = Math.max(newest, num(r.data.startedAt))
  // Kaydı birkaç saniye geç yazılan iş atlanmasın diye en yeni işin az öncesinden okunur.
  const since = Math.max(newest - OVERLAP_MS, now - RECENT_JOBS_WINDOW_MS)

  const fresh = await col.where('startedAt', '>', since).orderBy('startedAt', 'desc').limit(RECENT_JOBS_LIMIT).get()
  for (const d of fresh.docs) c.rows.set(d.id, { id: d.id, data: d.data() as Record<string, unknown> })

  const freshIds = new Set(fresh.docs.map((d) => d.id))
  const ids = [...c.rows.values()]
    .filter((r) => !freshIds.has(r.id) && num(r.data.startedAt) >= now - RECENT_JOBS_WINDOW_MS && needsRefresh(r.data, now))
    .sort((a, b) => num(b.data.startedAt) - num(a.data.startedAt))
    .slice(0, MAX_REFRESH_IDS)
    .map((r) => r.id)
  if (ids.length) {
    const docs = await db.getAll(...ids.map((id) => col.doc(id)))
    for (const d of docs) {
      if (d.exists) c.rows.set(d.id, { id: d.id, data: d.data() as Record<string, unknown> })
      else c.rows.delete(d.id)
    }
  }
}

async function load(now: number): Promise<ReelJobRow[]> {
  if (process.env.REEL_JOBS_RECENT_CACHE === '0') return fullLoad(now)
  if (!cache || now - cache.fullAt >= FULL_REFRESH_MS) {
    const rows = await fullLoad(now)
    cache = { rows: new Map(rows.map((r) => [r.id, r])), fullAt: now }
    return rows
  }
  await incremental(cache, now)
  return sorted(cache.rows.values(), now)
}

/** Son 24 saatin işleri (en yeni önce, en çok 150) — tam sorguyla aynı sonuç, çok daha az okuma. */
export async function recentReelJobRows(now = Date.now()): Promise<ReelJobRow[]> {
  // Aynı anda gelen istekler (birden çok sekme) tek okumayı paylaşır.
  if (inflight) return inflight
  inflight = load(now)
    .catch((err) => {
      cache = null
      throw err
    })
    .finally(() => {
      inflight = null
    })
  return inflight
}

/** Testler için. */
export function __resetRecentReelJobsCache(): void {
  cache = null
  inflight = null
}
