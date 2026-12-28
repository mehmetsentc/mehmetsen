/**
 * ÜRETİM TAKİBİ — GET /api/admin/jobs/mine → bu kullanıcının son 6 saatteki video işleri (en yeni önce).
 * Tek sorgu (startedAt aralığı, tek alanlı dizin); panel yalnız süren iş varken 15 sn'de bir sorar.
 */
import { json, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { REEL_JOB_STALE_MS } from '@/lib/reels/reelJobs'
import { recentReelJobRows } from '@/lib/jobs/recentReelJobsCache'
import { resumeAiWriteJobIfDead } from '@/services/crawler/editorial/aiWriteJob'
import { newsIdForTitle, trackedFrom, type TrackedJob } from '@/lib/reels/jobTracker'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const WINDOW_MS = 6 * 3600_000

export async function GET(request: Request) {
  // Video stüdyoları sosyal hesap yöneticisi ister; AI yazımını başlatan editör (news:publish) da
  // kendi işlerini görür. Her durumda yalnız isteği yapanın işleri döner.
  let uid: string
  const mgr = await requireAccountManager(request, { mutation: false })
  if ('response' in mgr) {
    const editor = await verifyCmsToken(request, 'news:publish')
    if (!editor) return mgr.response
    uid = editor.uid
  } else uid = mgr.ctx.uid
  const now = Date.now()
  // FinOps: Görev Merkezi ile aynı süreç içi önbellek (son 24 saat); burada son 6 saatin ilk 80'i
  const rows = (await recentReelJobRows(now)).filter((r) => Number(r.data.startedAt ?? 0) >= now - WINDOW_MS).slice(0, 80)
  const jobs: TrackedJob[] = []
  const newsOf = new Map<string, string>()
  for (const doc of rows) {
    const d = { ...doc.data } as { by?: string; newsId?: string; status: string; startedAt: number; finishedAt?: number | null; error?: string | null; resultJson?: string | null; httpStatus?: number | null; progressJson?: string | null; heartbeatAt?: number | null }
    if (d.by !== uid) continue
    // Yayın sırasında sunucu yenilenince yarıda kalan AI yazımı kaldığı yerden sürer
    if (await resumeAiWriteJobIfDead(doc.id, d, now)) d.heartbeatAt = now
    const t = trackedFrom(doc.id, d, now, REEL_JOB_STALE_MS)
    if (t) {
      jobs.push(t)
      const nid = t.digest ? null : newsIdForTitle(d.newsId)
      if (nid) newsOf.set(t.jobId, nid)
    }
    if (jobs.length >= 20) break
  }
  // hangi haberin işi: başlıklar tek toplu okumayla (en çok 20 haber); okunamazsa iş adı yine görünür
  const ids = [...new Set(newsOf.values())]
  if (ids.length) {
    try {
      const db = getAdminFirestore()
      const docs = await db.getAll(...ids.map((id) => db.collection('news').doc(id)), { fieldMask: ['title'] })
      const titles = new Map(docs.filter((x) => x.exists).map((x) => [x.id, String(x.get('title') ?? '').slice(0, 140)]))
      for (const j of jobs) {
        const nid = newsOf.get(j.jobId)
        const title = nid ? titles.get(nid) : null
        if (title) j.subtitle = title
      }
    } catch {
      /* başlıksız devam */
    }
  }
  return json({ jobs, now }, 200)
}
