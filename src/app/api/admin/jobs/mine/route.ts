/**
 * ÜRETİM TAKİBİ — GET /api/admin/jobs/mine → bu kullanıcının son 6 saatteki video işleri (en yeni önce).
 * Tek sorgu (startedAt aralığı, tek alanlı dizin); panel yalnız süren iş varken 15 sn'de bir sorar.
 */
import { json, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { REEL_JOBS_COLLECTION, REEL_JOB_STALE_MS } from '@/lib/reels/reelJobs'
import { trackedFrom, type TrackedJob } from '@/lib/reels/jobTracker'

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
  const snap = await getAdminFirestore().collection(REEL_JOBS_COLLECTION).where('startedAt', '>=', now - WINDOW_MS).orderBy('startedAt', 'desc').limit(80).get()
  const jobs: TrackedJob[] = []
  for (const doc of snap.docs) {
    const d = doc.data() as { by?: string; status: string; startedAt: number; finishedAt?: number | null; error?: string | null; resultJson?: string | null; httpStatus?: number | null; progressJson?: string | null }
    if (d.by !== uid) continue
    const t = trackedFrom(doc.id, d, now, REEL_JOB_STALE_MS)
    if (t) jobs.push(t)
    if (jobs.length >= 20) break
  }
  return json({ jobs, now }, 200)
}
