/**
 * SES KLONLAMA (Seslendirme Stüdyosu → Ses klonlama)
 *   GET  /api/admin/ai-studio/voices → sesler (+ örnek ve son test bağlantıları), GPU durumu
 *   GET  ?approved=1                     → yalnız onaylı sesler (ses galerisi / Kurgu için, GPU bilgisi yok)
 *   POST { action: 'create', name, gender, owner, consent: true, samplePath, sampleText?, quality?, autoTest? }
 *        { action: 'replace', id, samplePath, sampleText?, quality?, sameOwner: true } → örnek değişir, ses yeniden test/onay bekler
 *        { action: 'revert', id }           → önceki örneğe (ve önceki duruma) döner
 *        { action: 'test', id, text? }      → kendi GPU'muzda bu sesle deneme seslendirmesi (GPU kapalıysa açılır)
 *        { action: 'approve' | 'reject', id }
 *        { action: 'delete', id }            → örnek kayıt da silinir
 */
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { classifyVoiceError, isAiVoiceId, parseVoiceCreate, parseVoiceReplace, testText, type AiVoice } from '@/lib/aiStudio/voices'
import { CardError, createCardJob, readCard } from '@/lib/aiStudio/card'
import { isCardOn } from '@/lib/aiStudio/cardRules'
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
  replaceVoiceSample,
  revertVoiceSample,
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
  if (new URL(request.url).searchParams.get('approved') === '1') {
    const list = (await listVoices()).filter((v) => v.status === 'onayli')
    // dinleme için onaydaki test çıktısı (yeni GPU işi açılmaz)
    const voices = await Promise.all(
      list.map(async (v) => {
        const job = v.testJobId ? await getJob(v.testJobId).catch(() => null) : null
        const out = job?.status === 'hazir' ? job.outputs[0] : null
        return {
          id: v.id,
          name: v.name,
          gender: v.gender,
          owner: v.consent.owner,
          quality: v.quality ?? null,
          previewUrl: out ? await readUrl(out.path).catch(() => null) : null,
        }
      }),
    )
    return json({ voices })
  }
  const [voices, gpu] = await Promise.all([listVoices(), runpodConfigured() ? getGpu().catch(() => null) : Promise.resolve(null)])
  const rows = await Promise.all(
    voices.map(async (v) => {
      const job = v.testJobId ? await getJob(v.testJobId).catch(() => null) : null
      const testUrl = job?.status === 'hazir' && job.outputs[0] ? await readUrl(job.outputs[0].path).catch(() => null) : null
      return {
        ...v,
        sampleUrl: await readUrl(v.samplePath).catch(() => null),
        prevSampleUrl: v.prev ? await readUrl(v.prev.samplePath).catch(() => null) : null,
        test: job
          ? {
              id: job.id,
              status: job.status,
              progress: job.progress,
              message: job.message,
              error: job.error,
              errorInfo: job.status === 'hata' ? classifyVoiceError(job.error) : null,
              url: testUrl,
              gpuSeconds: job.gpuSeconds,
            }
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
    // «Eklenince test et» işaretliyse: kullanıcı GPU ücretini görüp onayladı
    if (body.autoTest === true) {
      const t = await startTest(voice, testText(body.text), auth.ctx.uid, request)
      return json({ voice, ...t })
    }
    return json({ voice })
  }

  if (!isAiVoiceId(body.id)) return json({ error: 'Geçersiz ses', code: 'invalid' }, 400)
  const voice = await getVoice(body.id)
  if (!voice) return json({ error: 'Ses bulunamadı', code: 'not_found' }, 404)

  if (action === 'test') {
    if (voice.status === 'reddedildi') return json({ error: 'Reddedilmiş ses test edilemez', code: 'invalid' }, 400)
    return json(await startTest(voice, testText(body.text), auth.ctx.uid, request))
  }
  if (action === 'replace') {
    const r = parseVoiceReplace(body)
    if (!r.ok) return json({ error: r.error, code: 'invalid' }, 400)
    if (r.samplePath === voice.samplePath) return json({ error: 'Bu kayıt zaten kullanılıyor', code: 'invalid' }, 400)
    const next = await replaceVoiceSample(voice.id, auth.ctx.uid, r)
    if (!next) return json({ error: 'Ses bulunamadı', code: 'not_found' }, 404)
    if (body.autoTest === true) return json({ voice: next, ...(await startTest(next, testText(body.text ?? voice.testText), auth.ctx.uid, request)) })
    return json({ voice: next })
  }
  if (action === 'revert') {
    const next = await revertVoiceSample(voice.id)
    if (!next) return json({ error: 'Geri dönülecek önceki kayıt yok', code: 'invalid' }, 400)
    return json({ voice: next })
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

async function startTest(voice: AiVoice, text: string, uid: string, request: Request): Promise<{ jobId: string | null; gpuError: string | null }> {
  // Açık ses kartı varsa deneme orada yapılır; kart açık değilse kendiliğinden açılmaz.
  if (isCardOn(await readCard('ses'))) {
    try {
      const job = await createCardJob(uid, 'tts', { text, voiceId: voice.id, place: 'kart' })
      await setVoiceTest(voice.id, job.id, text)
      return { jobId: job.id, gpuError: null }
    } catch (e) {
      if (e instanceof CardError) return { jobId: null, gpuError: e.message }
      throw e
    }
  }
  const job = await createJob(uid, 'tts', { text, voiceId: voice.id })
  await setVoiceTest(voice.id, job.id, text)
  let gpuError: string | null = null
  try {
    await ensureGpu(siteBase(request))
  } catch (e) {
    gpuError = (e as Error).message
  }
  return { jobId: job.id, gpuError }
}
