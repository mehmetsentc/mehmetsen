/**
 * POST /api/admin/news/share-status { ids: string[] } — Haberler listesi için paylaşım özeti.
 *
 * Her haber için:
 *   - shared: hangi hesapta, hangi biçimde (gönderi / hikâye / reels / video hikâye) yayımlandı
 *     (ortak paylaşım defteri `socialPublishRecords` + eski ana hesap alanları haber belgesinde)
 *   - videos: bu haber için tamamlanmış video üretimi sayısı (`reelJobs`, build/render)
 *
 * Yalnız okur; liste sayfası açıldığında bir kez çağrılır (yoklama yok).
 */
import { cardRecords } from '@/lib/social/accounts/cardLedger'
import { requireActor } from '@/lib/social/accounts/connect/actorRoute'
import { json, readJsonBody } from '@/lib/social/accounts/connect/routeHelpers'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { getSocialAccount } from '@/lib/social/accounts/accountStore'
import { REEL_JOBS_COLLECTION } from '@/lib/reels/reelJobs'
import { legacySharesFromNewsDoc, mergeShares, type ShareEntry, type ShareStatus } from '@/lib/social/shareStatus'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NEWS_RE = /^[A-Za-z0-9_-]{1,128}$/
const MAX_IDS = 100
const IN_CHUNK = 30

function chunks<T>(arr: T[], n: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n))
  return out
}

export async function POST(request: Request) {
  const auth = await requireActor(request, { mutation: false })
  if ('response' in auth) return auth.response
  const body = await readJsonBody(request).catch(() => ({}) as Record<string, unknown>)
  const raw = Array.isArray(body.ids) ? body.ids : []
  const ids = [...new Set(raw.filter((v): v is string => typeof v === 'string' && NEWS_RE.test(v)))].slice(0, MAX_IDS)
  if (!ids.length) return json({ status: {} })

  const db = getAdminFirestore()
  const ledger = new Map<string, ShareEntry[]>()
  const videos = new Map<string, number>()
  const accountIds = new Set<string>()
  const rows: Array<{ newsId: string; accountId: string; platform: string; format: string; at: number }> = []

  await Promise.all(
    chunks(ids, IN_CHUNK).map(async (part) => {
      const [rec, jobs] = await Promise.all([
        db.collection(Collections.SOCIAL_PUBLISH_RECORDS).where('newsId', 'in', part).get(),
        db.collection(REEL_JOBS_COLLECTION).where('newsId', 'in', part).get(),
      ])
      for (const d of rec.docs) {
        const r = d.data() as { newsId?: string; accountId?: string; platform?: string; format?: string; status?: string; updatedAt?: number }
        if (r.status !== 'succeeded' || !r.newsId || !r.accountId) continue
        rows.push({ newsId: r.newsId, accountId: r.accountId, platform: String(r.platform ?? ''), format: String(r.format ?? ''), at: Number(r.updatedAt ?? 0) })
        accountIds.add(r.accountId)
      }
      for (const d of jobs.docs) {
        const j = d.data() as { newsId?: string; kind?: string; status?: string }
        if (!j.newsId || j.status !== 'done' || (j.kind !== 'build' && j.kind !== 'render')) continue
        videos.set(j.newsId, (videos.get(j.newsId) ?? 0) + 1)
      }
    }),
  )

  // Kart paylaşımları ayrı kimlikle yazılır. Yalnız tek haberin ekranında okunur; listede haber başına ek sorgu olmasın.
  if (ids.length === 1) {
    for (const r of await cardRecords(ids[0]!)) {
      if (r.status !== 'succeeded' || !r.accountId) continue
      rows.push({ newsId: ids[0]!, accountId: r.accountId, platform: r.platform, format: r.format, at: r.updatedAt })
      accountIds.add(r.accountId)
    }
  }

  const names = new Map<string, string>()
  await Promise.all(
    [...accountIds].map(async (id) => {
      const a = await getSocialAccount(id).catch(() => null)
      if (a) names.set(id, a.username ? `${a.displayName} (@${a.username})` : a.displayName)
    }),
  )
  for (const r of rows) {
    const list = ledger.get(r.newsId) ?? []
    list.push({ platform: r.platform, format: r.format, account: names.get(r.accountId) ?? null, at: r.at || null })
    ledger.set(r.newsId, list)
  }

  const newsSnaps = await db.getAll(...ids.map((id) => db.collection(Collections.NEWS).doc(id)))
  const status: Record<string, ShareStatus> = {}
  newsSnaps.forEach((sn, i) => {
    const id = ids[i]!
    const legacy = sn.exists ? legacySharesFromNewsDoc(sn.data() as Record<string, unknown>) : []
    status[id] = { shared: mergeShares(ledger.get(id) ?? [], legacy), videos: videos.get(id) ?? 0 }
  })
  return json({ status })
}
