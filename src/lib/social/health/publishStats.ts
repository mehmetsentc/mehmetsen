/**
 * Faz 01.2 — yayın defteri özeti (tüm hesaplar). Sayaçlar tek kaynaktan: socialPublishRecords.
 * Alan maskesiyle, sınırlı ve isteğe bağlı okunur (yoklama yok). `capped` = pencerede daha fazla kayıt olabilir.
 */
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'

export interface PublishWindowStats {
  since: number
  total: number
  capped: boolean
  byStatus: Record<string, number>
  byPlatform: Record<string, Record<string, number>>
}

/** Kurum sayaçlarına müşteri (çalışma alanı) yayınları girmez. */
const corporate = (r: { workspaceId?: unknown }) => !r.workspaceId

export function summarizePublishRecords(rows: Array<{ status?: unknown; platform?: unknown; workspaceId?: unknown }>, since: number, capped: boolean): PublishWindowStats {
  const byStatus: Record<string, number> = {}
  const byPlatform: Record<string, Record<string, number>> = {}
  for (const r of rows) {
    const status = typeof r.status === 'string' ? r.status : 'unknown'
    const platform = typeof r.platform === 'string' ? r.platform : 'unknown'
    byStatus[status] = (byStatus[status] ?? 0) + 1
    const p = (byPlatform[platform] ??= {})
    p[status] = (p[status] ?? 0) + 1
  }
  return { since, total: rows.length, capped, byStatus, byPlatform }
}

export async function publishWindowStats(now: number, hours: number, cap = 3000): Promise<PublishWindowStats> {
  const since = now - hours * 3_600_000
  const snap = await getAdminFirestore()
    .collection(Collections.SOCIAL_PUBLISH_RECORDS)
    .where('updatedAt', '>=', since)
    .select('status', 'platform', 'workspaceId')
    .limit(cap)
    .get()
  return summarizePublishRecords(snap.docs.map((d) => d.data()).filter(corporate), since, snap.size >= cap)
}

const OVERVIEW_TTL_MS = 60_000
let overviewCache: { at: number; value: { generatedAt: number; day: PublishWindowStats; week: PublishWindowStats } } | null = null

/**
 * Genel Bakış: 24 saat ve 7 gün. Faz 03 — eskiden iki ayrı sorguydu ve son 24
 * saatin kayıtları iki kez okunuyordu (alan maskesi okuma ücretini düşürmez).
 * Şimdi tek sorgu, en yeniden eskiye (tek alan dizini) ve 60 sn süreç içi önbellek.
 * `capped` yalnız pencerenin kendisi kesildiyse true olur.
 */
export async function publishOverviewStats(now: number, cap = 3000): Promise<{ generatedAt: number; day: PublishWindowStats; week: PublishWindowStats }> {
  if (overviewCache && now - overviewCache.at < OVERVIEW_TTL_MS && now >= overviewCache.at) return overviewCache.value
  const weekSince = now - 7 * 24 * 3_600_000
  const daySince = now - 24 * 3_600_000
  const snap = await getAdminFirestore()
    .collection(Collections.SOCIAL_PUBLISH_RECORDS)
    .where('updatedAt', '>=', weekSince)
    .orderBy('updatedAt', 'desc')
    .select('status', 'platform', 'updatedAt', 'workspaceId')
    .limit(cap)
    .get()
  const rows = snap.docs.map((d) => d.data() as { status?: unknown; platform?: unknown; updatedAt?: unknown; workspaceId?: unknown }).filter(corporate)
  const day = rows.filter((r) => typeof r.updatedAt === 'number' && r.updatedAt >= daySince)
  const capped = snap.docs.length >= cap
  const value = {
    generatedAt: now,
    day: summarizePublishRecords(day, daySince, capped && day.length === rows.length),
    week: summarizePublishRecords(rows, weekSince, capped),
  }
  overviewCache = { at: now, value }
  return value
}

export function resetOverviewCache(): void {
  overviewCache = null
}
