/**
 * TOPLU ONAY (arka plan) — POST /api/admin/news/bulk-approve { items: [{ id, source, title }] }
 *
 * Eskiden «Toplu Onayla» tarayıcıda tek tek onaylıyor, sayfa beklemede kalıyordu. Artık iş
 * `reelJobs/approve_*` olarak başlar, yanıt hemen döner; her haber, tekil «Onayla» ile aynı sunucu
 * uç noktasından (yetki ve yayın kuralları orada yeniden denetlenir) sırayla onaylanır. Her biri
 * bitince Üretimler paneli «Onaylandı» bildirimi verir. Kullanıcının kendi oturum anahtarı yalnız
 * bu istekte kullanılır; saklanmaz, loglanmaz.
 */
import { NextResponse } from 'next/server'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { REEL_JOBS_COLLECTION, reelJobId, startReelJob } from '@/lib/reels/reelJobs'
import { getAdminFirestore } from '@/lib/firebase/admin'
import type { AiWriteProgress } from '@/lib/reels/jobTracker'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

const PATHS: Record<string, (id: string) => string> = {
  news: (id) => `/api/admin/news/${id}/approve`,
  newsQueue: (id) => `/api/admin/news-queue/${id}/approve`,
  newsDrafts: (id) => `/api/admin/news-drafts/${id}/approve`,
}
const ID_RE = /^[A-Za-z0-9_-]{4,128}$/

export async function POST(request: Request) {
  const auth = await verifyCmsToken(request, 'news:publish', { scopeAware: true })
  if (!auth) return NextResponse.json({ error: 'Yetki yok' }, { status: 401 })
  const authorization = request.headers.get('authorization') ?? ''
  const body = (await request.json().catch(() => ({}))) as { items?: Array<{ id?: unknown; source?: unknown; title?: unknown }> }
  const items = (Array.isArray(body.items) ? body.items : [])
    .map((x) => ({ id: String(x.id ?? ''), source: typeof x.source === 'string' && PATHS[x.source] ? x.source : 'news', title: typeof x.title === 'string' ? x.title.slice(0, 140) : null }))
    .filter((x) => ID_RE.test(x.id))
    .slice(0, 100)
  if (!items.length) return NextResponse.json({ error: 'Onaylanacak haber yok' }, { status: 400 })
  const origin = new URL(request.url).origin
  const jobId = `approve_${reelJobId(null).replace(/^job_/, '')}`
  const ref = getAdminFirestore().collection(REEL_JOBS_COLLECTION).doc(jobId)
  const job = await startReelJob({
    jobId,
    kind: 'build',
    newsId: 'approve',
    by: auth.uid,
    run: async () => {
      const progress: AiWriteProgress = { total: items.length, items: [] }
      await ref.set({ progressJson: JSON.stringify(progress) }, { merge: true }).catch(() => undefined)
      const queue = [...items]
      const worker = async () => {
        while (queue.length) {
          const it = queue.shift()!
          let ok = false
          let note = 'onaylandı'
          try {
            const res = await fetch(`${origin}${PATHS[it.source]!(it.id)}`, { method: 'POST', headers: { Authorization: authorization, Origin: origin }, signal: AbortSignal.timeout(60_000) })
            ok = res.ok
            if (!ok) note = ((await res.json().catch(() => ({}))) as { error?: string }).error?.slice(0, 120) ?? `HTTP ${res.status}`
          } catch (err) {
            note = err instanceof Error ? err.message.slice(0, 120) : 'onaylanamadı'
          }
          progress.items.push({ id: it.id, title: it.title, ok, note, href: `/admin/news/${it.id}/edit` })
          await ref.set({ progressJson: JSON.stringify(progress) }, { merge: true }).catch(() => undefined)
        }
      }
      await Promise.all([worker(), worker(), worker()])
      const okN = progress.items.filter((x) => x.ok).length
      return { result: { approved: okN, failed: progress.items.length - okN } }
    },
  })
  return NextResponse.json({ job, queued: items.length }, { status: 202 })
}
