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

export function summarizePublishRecords(rows: Array<{ status?: unknown; platform?: unknown }>, since: number, capped: boolean): PublishWindowStats {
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
    .select('status', 'platform')
    .limit(cap)
    .get()
  return summarizePublishRecords(snap.docs.map((d) => d.data()), since, snap.size >= cap)
}
