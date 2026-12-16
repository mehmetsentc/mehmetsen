/**
 * KURGU — klon sesle seslendirme (kendi GPU sunucumuz; ücretli — yalnız kullanıcının düğmesiyle başlar).
 *   POST { action: 'start', voiceId, text }        → AI Stüdyo «tts» işi açılır, GPU kapalıysa açılır → { jobId, gpuError }
 *   GET  ?job=<id>                                  → iş durumu (sırada / çalışıyor / hazır / hata + anlaşılır neden)
 *   POST { action: 'import', jobId, startMs? }      → hazır çıktı projenin ses izine eklenir → { project }
 */
import { splitGuard } from '@/lib/drafts/editRev'
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { isAiJobId, AI_LIMITS } from '@/lib/aiStudio/model'
import { classifyVoiceError, isAiVoiceId } from '@/lib/aiStudio/voices'
import { createJob, ensureGpu, getJob, getVoice, siteBase } from '@/lib/aiStudio/store'
import { addAudioFromAiJob, getEditProject } from '@/lib/edit/editStore'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

type Ctx = { params: Promise<{ id: string }> }

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

export async function GET(request: Request, { params }: Ctx) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  await params
  const jobId = new URL(request.url).searchParams.get('job')
  if (!isAiJobId(jobId)) return json({ error: 'Geçersiz iş', code: 'invalid' }, 400)
  const job = await getJob(jobId)
  if (!job || job.type !== 'tts' || !job.input.voiceId) return json({ error: 'İş bulunamadı', code: 'not_found' }, 404)
  return json({
    job: {
      id: job.id,
      status: job.status,
      progress: job.progress,
      message: job.message,
      error: job.error,
      errorInfo: job.status === 'hata' ? classifyVoiceError(job.error) : null,
    },
  })
}

export async function POST(request: Request, { params }: Ctx) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const id = (await params).id
  const body = await readJsonBody(request)
  if (!(await getEditProject(id))) return json({ error: 'Proje bulunamadı', code: 'not_found' }, 404)

  if (body.action === 'start') {
    if (!isAiVoiceId(body.voiceId)) return json({ error: 'Klon ses seçin', code: 'invalid' }, 400)
    const voice = await getVoice(body.voiceId)
    if (!voice || voice.status !== 'onayli') return json({ error: 'Bu klon ses onaylı değil (Seslendirme Stüdyosu → Ses klonlama)', code: 'invalid' }, 400)
    const text = clean(body.text, AI_LIMITS.ttsText)
    if (text.length < 3) return json({ error: 'Seslendirilecek metni yazın', code: 'invalid_text' }, 400)
    const job = await createJob(auth.ctx.uid, 'tts', { text, voiceId: voice.id })
    let gpuError: string | null = null
    try {
      await ensureGpu(siteBase(request))
    } catch (e) {
      gpuError = (e as Error).message
    }
    return json({ jobId: job.id, gpuError })
  }

  if (body.action === 'import') {
    if (!isAiJobId(body.jobId)) return json({ error: 'Geçersiz iş', code: 'invalid' }, 400)
    const job = await getJob(body.jobId)
    if (!job || job.type !== 'tts' || !job.input.voiceId) return json({ error: 'İş bulunamadı', code: 'not_found' }, 404)
    const out = job.outputs.find((o) => o.kind === 'audio')
    if (job.status !== 'hazir' || !out) return json({ error: 'Seslendirme henüz hazır değil', code: 'not_ready' }, 409)
    const voice = await getVoice(job.input.voiceId)
    const r = await addAudioFromAiJob(
      auth.ctx.uid,
      id,
      { id: job.id, outputPath: out.path, contentType: out.contentType, text: job.input.text, voiceName: voice?.name ?? 'Klon ses' },
      body.startMs,
      Date.now(),
      splitGuard(body).guard,
    )
    if (!r.ok) return json({ error: r.message, code: r.code }, r.status)
    return json({ project: r.value })
  }

  return json({ error: 'Bilinmeyen işlem', code: 'invalid' }, 400)
}
