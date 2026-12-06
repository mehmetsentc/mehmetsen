/**
 * AI STÜDYO (kendi GPU sunucumuz)
 *   GET  /api/admin/ai-studio → GPU durumu, işler (+ çıktı bağlantıları), bakiye
 *   POST /api/admin/ai-studio { action: 'job', type, text, … }   → iş oluştur, GPU kapalıysa aç
 *                              { action: 'gpu-start' | 'gpu-stop' | 'keep-warm' }
 *                              { action: 'cancel', id }
 * Yalnız sosyal hesap / medya yöneticileri.
 */
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { isAiJobId, parseJobRequest, estimateSeconds } from '@/lib/aiStudio/model'
import { getBalance, runpodConfigured } from '@/lib/aiStudio/runpod'
import {
  cancelJob,
  createJob,
  ensureGpu,
  gpuWatchdog,
  keepWarm,
  listJobs,
  shutdownGpu,
  withUrls,
  DEFAULT_PRESENTER_URL,
} from '@/lib/aiStudio/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

function siteBase(request: Request): string {
  const env = process.env.AI_STUDIO_SITE_BASE?.trim()
  if (env) return env.replace(/\/$/, '')
  if (process.env.VERCEL_ENV === 'production') return 'https://www.nahaber.com'
  return new URL(request.url).origin
}

export async function GET(request: Request) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  const configured = runpodConfigured()
  const presenterUrl = DEFAULT_PRESENTER_URL
  const [wd, jobs, balance] = await Promise.all([
    configured ? gpuWatchdog().catch((e) => ({ gpu: null, stopped: null, error: (e as Error).message })) : Promise.resolve(null),
    listJobs(40),
    configured ? getBalance() : Promise.resolve(null),
  ])
  return json({
    configured,
    gpu: wd && 'gpu' in wd ? wd.gpu : null,
    stopped: wd?.stopped ?? null,
    jobs: await withUrls(jobs),
    balance,
    presenterUrl,
  })
}

export async function POST(request: Request) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const body = await readJsonBody(request)
  const action = body.action

  if (action === 'job') {
    const p = parseJobRequest(body)
    if (!p.ok) return json({ error: p.error, code: 'invalid' }, 400)
    const job = await createJob(auth.ctx.uid, p.type, p.input)
    let gpuError: string | null = null
    try {
      await ensureGpu(siteBase(request))
    } catch (e) {
      gpuError = (e as Error).message
    }
    return json({ job, estimateSec: estimateSeconds(p.type, p.input), gpuError })
  }
  if (action === 'gpu-start') {
    try {
      const gpu = await ensureGpu(siteBase(request))
      await keepWarm()
      return json({ gpu })
    } catch (e) {
      return json({ error: (e as Error).message, code: 'gpu' }, 502)
    }
  }
  if (action === 'gpu-stop') {
    try {
      await shutdownGpu('elle')
      return json({ ok: true })
    } catch (e) {
      return json({ error: (e as Error).message, code: 'gpu' }, 502)
    }
  }
  if (action === 'keep-warm') {
    await keepWarm()
    return json({ ok: true })
  }
  if (action === 'cancel') {
    if (!isAiJobId(body.id)) return json({ error: 'Geçersiz iş', code: 'invalid' }, 400)
    return json({ ok: await cancelJob(body.id) })
  }
  return json({ error: 'Bilinmeyen işlem', code: 'invalid' }, 400)
}
