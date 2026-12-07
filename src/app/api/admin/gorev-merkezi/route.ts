/**
 * GÖREV MERKEZİ — GET /api/admin/gorev-merkezi → son 24 saatin işleri, adım adım.
 *  - arka plan işleri (`reelJobs`: haber videosu, paylaşım, AI yazım, stüdyolar): yalnız isteği yapanın
 *  - AI Stüdyo GPU işleri (`aiStudioJobs`): sosyal hesap yöneticisi görür (hepsi)
 * Gizli değer yok: yalnız başlık, durum, adımlar ve hazır video adresi (herkese açık Reels adresi).
 */
import { json, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { REEL_JOBS_COLLECTION, REEL_JOB_STALE_MS } from '@/lib/reels/reelJobs'
import { trackedFrom } from '@/lib/reels/jobTracker'
import { aiJobSteps, finishSteps, parseSteps, type JobSteps } from '@/lib/jobs/jobSteps'
import { AI_JOB_LABEL, type AiJob } from '@/lib/aiStudio/model'
import { getGpu } from '@/lib/aiStudio/store'
import type { GorevTask } from '@/lib/jobs/gorevTypes'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const WINDOW_MS = 24 * 3600_000

/** Adım kaydı olmayan (eski / başka tür) iş için basit üç adım. */
function simpleSteps(status: 'running' | 'done' | 'failed', startedAt: number, finishedAt: number | null, error: string | null): JobSteps {
  const base: JobSteps = {
    steps: [
      { id: 'basla', label: 'Başladı', state: 'done', startedAt, finishedAt: startedAt },
      { id: 'calis', label: 'Çalışıyor', state: 'run', startedAt },
      { id: 'bitti', label: 'Tamamlandı', state: 'wait' },
    ],
    updatedAt: finishedAt ?? startedAt,
  }
  if (status === 'running') return base
  if (status === 'done') return finishSteps({ ...base, steps: base.steps.map((x) => (x.id === 'bitti' ? { ...x, state: 'run' } : x.id === 'calis' ? { ...x, state: 'done', finishedAt } : x)) }, true, finishedAt ?? startedAt)
  return finishSteps(base, false, finishedAt ?? startedAt, error)
}

export async function GET(request: Request) {
  let uid: string
  let manager = false
  const mgr = await requireAccountManager(request, { mutation: false })
  if ('response' in mgr) {
    const editor = await verifyCmsToken(request, 'news:publish')
    if (!editor) return mgr.response
    uid = editor.uid
  } else {
    uid = mgr.ctx.uid
    manager = true
  }
  const db = getAdminFirestore()
  const now = Date.now()
  const tasks: GorevTask[] = []

  const snap = await db.collection(REEL_JOBS_COLLECTION).where('startedAt', '>=', now - WINDOW_MS).orderBy('startedAt', 'desc').limit(150).get()
  const newsIds = new Set<string>()
  for (const doc of snap.docs) {
    const d = doc.data() as { by?: string; kind?: string; newsId?: string; status: string; startedAt: number; finishedAt?: number | null; error?: string | null; resultJson?: string | null; httpStatus?: number | null; progressJson?: string | null; stepsJson?: string | null }
    if (d.by !== uid) continue
    const t = trackedFrom(doc.id, d, now, REEL_JOB_STALE_MS)
    if (!t) continue
    let steps = parseSteps(d.stepsJson) ?? simpleSteps(t.status, t.startedAt, t.finishedAt, t.error)
    // süre sınırında ölen iş: çalışan adım kırmızı
    if (t.status === 'failed' && steps.steps.some((x) => x.state === 'run')) steps = finishSteps(steps, false, t.finishedAt ?? now, t.error)
    if (d.newsId) newsIds.add(d.newsId)
    tasks.push({
      id: doc.id,
      source: 'is',
      label: t.label,
      title: null,
      newsId: d.newsId ?? null,
      href: t.href,
      status: t.status,
      startedAt: t.startedAt,
      finishedAt: t.finishedAt,
      error: t.error,
      outputUrl: t.outputUrl,
      steps,
    })
    if (tasks.length >= 40) break
  }

  // haber başlıkları (tek toplu okuma)
  if (newsIds.size) {
    const refs = [...newsIds].slice(0, 40).map((id) => db.collection(Collections.NEWS).doc(id))
    const docs = await db.getAll(...refs).catch(() => [])
    const titles = new Map(docs.filter((x) => x.exists).map((x) => [x.id, String((x.data() as { title?: unknown }).title ?? '').slice(0, 140)]))
    for (const t of tasks) if (t.newsId) t.title = titles.get(t.newsId) || null
  }

  if (manager) {
    const [ai, gpu] = await Promise.all([
      db.collection('aiStudioJobs').where('createdAt', '>=', now - WINDOW_MS).orderBy('createdAt', 'desc').limit(30).get().catch(() => null),
      getGpu().catch(() => null),
    ])
    for (const doc of ai?.docs ?? []) {
      const j = doc.data() as AiJob
      const status = j.status === 'hazir' ? 'done' : j.status === 'hata' || j.status === 'iptal' ? 'failed' : 'running'
      tasks.push({
        id: j.id,
        source: 'gpu',
        label: `AI Stüdyo · ${AI_JOB_LABEL[j.type] ?? j.type}`,
        title: (j.input.text ?? j.input.prompt ?? '').slice(0, 140) || null,
        newsId: null,
        href: '/admin/ai-studyo',
        status,
        startedAt: j.createdAt,
        finishedAt: j.finishedAt,
        error: j.status === 'iptal' ? 'İptal edildi' : j.error,
        outputUrl: null,
        steps: aiJobSteps({ ...j, gpuStatus: gpu?.status ?? null }),
      })
    }
  }

  tasks.sort((a, b) => (a.status === 'running' ? 0 : 1) - (b.status === 'running' ? 0 : 1) || b.startedAt - a.startedAt)
  return json({ tasks, now }, 200)
}
