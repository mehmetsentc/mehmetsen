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
import { planFilm } from '@/lib/aiStudio/filmPlan'
import { getBalance, runpodConfigured } from '@/lib/aiStudio/runpod'
import {
  cancelJob,
  createJob,
  ensureGpu,
  gpuWatchdog,
  keepWarm,
  listJobs,
  getVoice,
  listVoices,
  shutdownGpu,
  siteBase,
  withUrls,
  DEFAULT_PRESENTER_URL,
} from '@/lib/aiStudio/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

export async function GET(request: Request) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  const configured = runpodConfigured()
  const presenterUrl = DEFAULT_PRESENTER_URL
  const [wd, jobs, balance, voices] = await Promise.all([
    configured ? gpuWatchdog().catch((e) => ({ gpu: null, stopped: null, error: (e as Error).message })) : Promise.resolve(null),
    listJobs(40),
    configured ? getBalance() : Promise.resolve(null),
    listVoices().catch(() => []),
  ])
  return json({
    configured,
    gpu: wd && 'gpu' in wd ? wd.gpu : null,
    stopped: wd?.stopped ?? null,
    jobs: await withUrls(jobs),
    balance,
    presenterUrl,
    voices: voices.filter((v) => v.status === 'onayli').map((v) => ({ id: v.id, name: v.name, gender: v.gender })),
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
    if (p.input.voiceId) {
      const v = await getVoice(p.input.voiceId)
      if (!v || v.status !== 'onayli') return json({ error: 'Bu ses henüz onaylanmadı (Seslendirme Stüdyosu → Ses klonlama)', code: 'invalid' }, 400)
    }
    // FİLM: sahne planı yoksa AI çıkarır (editör önce «Sahne planı» ile görüp düzeltebilir)
    if (p.type === 'film' && !p.input.scenes) {
      try {
        const plan = await planFilm(p.input.text, { character: p.input.character })
        p.input.scenes = plan.scenes
        p.input.character = plan.character || p.input.character
      } catch (e) {
        return json({ error: (e as Error).message, code: 'plan' }, 502)
      }
    }
    if (p.type === 'ceviri') {
      const { libraryVideoForReel } = await import('@/lib/reels/libraryVideo')
      const lv = await libraryVideoForReel(p.input.videoItemId!)
      if ('error' in lv) return json({ error: lv.error, code: 'invalid' }, 400)
    }
    const job = await createJob(auth.ctx.uid, p.type, p.input)
    let gpuError: string | null = null
    try {
      await ensureGpu(siteBase(request))
    } catch (e) {
      gpuError = (e as Error).message
    }
    return json({ job, estimateSec: estimateSeconds(p.type, p.input), gpuError })
  }
  if (action === 'film-plan') {
    const story = typeof body.text === 'string' ? body.text.replace(/\s+/g, ' ').trim() : ''
    if (story.length < 10) return json({ error: 'Filmin hikâyesini yazın', code: 'invalid' }, 400)
    try {
      const n = Number(body.scenes)
      return json(await planFilm(story, { character: typeof body.character === 'string' ? body.character : null, scenes: Number.isFinite(n) && n > 0 ? n : undefined }))
    } catch (e) {
      return json({ error: (e as Error).message, code: 'plan' }, 502)
    }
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
