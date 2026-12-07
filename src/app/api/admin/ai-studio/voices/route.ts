/**
 * SES KLONLAMA (Seslendirme Stüdyosu → Ses klonlama)
 *   GET  /api/admin/ai-studio/voices → sesler (+ örnek ve son test bağlantıları), GPU durumu
 *   POST { action: 'create', name, gender, owner, consent: true, samplePath, sampleText? }
 *        { action: 'test', id, text? }      → kendi GPU'muzda bu sesle deneme seslendirmesi (GPU kapalıysa açılır)
 *        { action: 'approve' | 'reject', id }
 *        { action: 'delete', id }            → örnek kayıt da silinir
 */
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { isAiVoiceId, parseVoiceCreate, testText } from '@/lib/aiStudio/voices'
import { runpodConfigured } from '@/lib/aiStudio/runpod'
import {
  createJob,
  createVoice,
  deleteVoice,
  ensureGpu,
  getGpu,
  getJob,
  getVoice,
  listVoices,
  readUrl,
  reviewVoice,
  setVoiceTest,
  siteBase,
} from '@/lib/aiStudio/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request: Request) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  const [voices, gpu] = await Promise.all([listVoices(), runpodConfigured() ? getGpu().catch(() => null) : Promise.resolve(null)])
  const rows = await Promise.all(
    voices.map(async (v) => {
      const job = v.testJobId ? await getJob(v.testJobId).catch(() => null) : null
      const testUrl = job?.status === 'hazir' && job.outputs[0] ? await readUrl(job.outputs[0].path).catch(() => null) : null
      return {
        ...v,
        sampleUrl: await readUrl(v.samplePath).catch(() => null),
        test: job
          ? { id: job.id, status: job.status, progress: job.progress, message: job.message, error: job.error, url: testUrl, gpuSeconds: job.gpuSeconds }
          : null,
      }
    }),
  )
  return json({ configured: runpodConfigured(), gpu, voices: rows })
}

export async function POST(request: Request) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const body = await readJsonBody(request)
  const action = body.action

  if (action === 'create') {
    const p = parseVoiceCreate(body)
    if (!p.ok) return json({ error: p.error, code: 'invalid' }, 400)
    const voice = await createVoice(auth.ctx.uid, p)
    return json({ voice })
  }

  if (!isAiVoiceId(body.id)) return json({ error: 'Geçersiz ses', code: 'invalid' }, 400)
  const voice = await getVoice(body.id)
  if (!voice) return json({ error: 'Ses bulunamadı', code: 'not_found' }, 404)

  if (action === 'test') {
    if (voice.status === 'reddedildi') return json({ error: 'Reddedilmiş ses test edilemez', code: 'invalid' }, 400)
    const text = testText(body.text)
    const job = await createJob(auth.ctx.uid, 'tts', { text, voiceId: voice.id })
    await setVoiceTest(voice.id, job.id, text)
    let gpuError: string | null = null
    try {
      await ensureGpu(siteBase(request))
    } catch (e) {
      gpuError = (e as Error).message
    }
    return json({ jobId: job.id, gpuError })
  }
  if (action === 'approve' || action === 'reject') {
    if (action === 'approve') {
      const job = voice.testJobId ? await getJob(voice.testJobId) : null
      if (job?.status !== 'hazir') return json({ error: 'Onaylamadan önce sesi test edip dinleyin', code: 'invalid' }, 400)
    }
    await reviewVoice(voice.id, auth.ctx.uid, action === 'approve' ? 'onayli' : 'reddedildi')
    return json({ ok: true })
  }
  if (action === 'delete') {
    return json({ ok: await deleteVoice(voice.id) })
  }
  return json({ error: 'Bilinmeyen işlem', code: 'invalid' }, 400)
}
