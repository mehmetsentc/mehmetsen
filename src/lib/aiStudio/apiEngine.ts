/**
 * AI STÜDYO'NUN ÜCRETSİZ MOTORU: `v2v` dışındaki bütün işler GPU açılmadan, API Merkezi'ndeki ücretsiz servislerle üretilir.
 * İşler aynı `aiStudioJobs` listesindedir. Hak bitince iş `bekliyor` olur ve yenilenince kendiliğinden sürer.
 * İlerletme: iş oluşturulunca, stüdyo ekranı açıkken ve 5 dakikalık zamanlayıcıda.
 */
import 'server-only'
import { randomUUID } from 'node:crypto'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { mediaEngineOn, pollMedia, quotePaid, startMedia, type MediaOutcome, type MediaRequest } from '@/lib/apiCenter/media'
import type { UpstreamError } from '@/lib/apiCenter/types'
import { beginWork, isDraining } from '@/lib/jobs/drain'
import { serviceKind } from './freeCapacity'
import { paidCalls, paidKind, usdText } from './paid'
import { IMAGE_SIZES, isVideoPath, type AiJob, type AiJobApiState, type AiJobInput, type AiJobOutput, type AiJobType } from './model'
import { attachBroll, bucket, clearWork, createJob, jobsCol, outputPlan, readUrl } from './store'

const SECOND = 1000
const MINUTE = 60 * SECOND
export const LOCK = 6 * MINUTE
const MAX_FAILS = 3
const MAX_WAIT = 14 * 24 * 60 * MINUTE
const CLIP_SECONDS = 5
const FRAME = { dikey: [720, 1280], yatay: [1280, 720] } as const

const FRESH: AiJobApiState = { nextAt: 0, lockUntil: 0, tries: 0, fails: 0, starting: false, task: null, prompt: null }

/** `from`: yarıda kalan aynı iş. Hazır parçaları yeni iş devralır; ücretsiz hak ikinci kez harcanmaz. */
export async function createApiJob(uid: string, type: AiJobType, input: AiJobInput, from?: AiJob): Promise<AiJob> {
  const old = from?.status === 'hata' && isStepJob(type) ? from.api : null
  const kept: Partial<AiJobApiState> = old && (old.parts || old.lines !== undefined)
    ? { work: old.work ?? from!.id, ...(old.parts ? { parts: old.parts } : {}), ...(old.images ? { images: old.images } : {}), ...(old.lines !== undefined ? { lines: old.lines } : {}), ...(old.voice ? { voice: old.voice } : {}) }
    : {}
  const job = await createJob(uid, type, input, { status: 'bekliyor', engine: 'api', api: { ...FRESH, ...kept }, message: 'Sıraya alındı' })
  // Ara dosyaların sahibi artık yeni iş: eskisi silinince dosyalar gitmesin.
  if (kept.work) await jobsCol().doc(from!.id).update({ api: FRESH })
  return job
}

const clock = (t: number) => new Date(t).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
export const waitMessage = (reason: string, until: number) => (reason === 'QUOTA_EXHAUSTED' ? `Ücretsiz hak bitti; ${clock(until)} sonrasında kendiliğinden sürecek` : 'Servis dolu; birazdan yeniden denenecek')
const FAIL: Partial<Record<UpstreamError, string>> = {
  INVALID_REQUEST: 'servis bu tarifi kabul etmedi; tarifi değiştirip yeniden deneyin', INVALID_CREDENTIAL: 'API anahtarı geçersiz; API Merkezi → Görsel ve video bölümünden yenileyin',
  TIMEOUT: 'servis zamanında yanıt vermedi; sonuç belirsiz', MODEL_UNAVAILABLE: 'model şu an kullanılamıyor',
}
export const failMessage = (provider: string, code: UpstreamError) => `${provider}: ${FAIL[code] ?? 'üretim tamamlanamadı'}`
export const NO_SERVICE = 'Kullanılabilir ücretsiz servis yok. API Merkezi → Görsel ve video bölümünden servis bağlayın.'

const PAID_PROBLEM: Record<string, string> = {
  PAID_FORBIDDEN: 'Ücretli kullanım onaylı değil: API Merkezi → AI servisleri.', SPENDING_CAP_REQUIRED: 'Bu servis için günlük ve aylık bütçe onaylanmamış: API Merkezi → AI servisleri.', PRICE_UNKNOWN: 'Modelin fiyatı bilinmediği için üretim başlatılmadı.',
  PRICE_CHANGED: 'Servisin fiyatı onayladığınız tutarı aştı; üretim başlatılmadı.', QUOTA_EXHAUSTED: 'Onaylı bütçe bu üretime yetmiyor; üretim başlatılmadı.', LICENSE_RESTRICTED: 'Servisin planı ticari kullanıma izin vermiyor.', PRIVACY_RESTRICTED: 'Tarif kişisel ya da gizli veri içeriyor; bu servise gönderilmedi.',
}
export const paidProblem = (reason: string) => PAID_PROBLEM[reason] ?? 'Seçilen ücretli servis şu an kullanılamıyor; üretim başlatılmadı.'

/** Onaydan önce gösterilen toplam tutar. Dış çağrı yapmaz. */
export async function quoteJob(type: AiJobType, input: AiJobInput, choice: { provider: string; model: string }): Promise<{ ok: true; usd: number; calls: number } | { ok: false; error: string }> {
  const kind = paidKind(type, input)
  if (!kind) return { ok: false, error: 'Bu araçta ücretli servis seçeneği yok.' }
  const list = paidCalls(type, input)
  if (!list.length) return { ok: false, error: 'Tutarı görmek için önce planı çıkarın.' }
  let usd = 0
  let calls = 0
  const seen = new Map<string, number>()
  for (const c of list) {
    const key = JSON.stringify([c.width, c.height, c.seconds, c.image, c.prompt.length, c.lyrics?.length])
    let one = seen.get(key)
    if (one === undefined) {
      const r = await quotePaid(kind, { prompt: c.prompt, width: c.width, height: c.height, seconds: c.seconds, image: c.image ? { dataUri: 'data:image/jpeg;base64,', url: 'https://example.com/a.jpg' } : null, lyrics: c.lyrics, taskId: 'teklif' }, choice)
      if (!r.ok) return { ok: false, error: r.reason === 'NOT_SUPPORTED' || r.reason === 'NOT_CONFIGURED' ? 'Seçilen model bu ölçüyü ya da girdiyi desteklemiyor.' : paidProblem(r.reason) }
      seen.set(key, (one = r.usd))
    }
    usd += one * c.times
    calls += c.times
  }
  return { ok: true, usd: Math.ceil(usd * 10_000) / 10_000, calls }
}

/** Yalnız Türkçe görünen tarif çevrilir; İngilizce yazılmış tarif bozulmaz. */
export const looksTurkish = (t: string) => /[çğışöüÇĞİŞÖÜ]/.test(t) || /\b(ve|bir|ile|olan|gibi|kadar|sokakta|adam|deniz)\b/i.test(t)
export async function englishPrompt(text: string): Promise<string> {
  if (!looksTurkish(text) || text.length > 800) return text
  const { toEnglish } = await import('@/lib/draw/freeDraw')
  return toEnglish(text).catch(() => text)
}

/** Kalite kapısı: bozuk, çok küçük ya da tek renk görsel kabul edilmez. */
export async function checkedImage(bytes: Buffer): Promise<Buffer | null> {
  const sharp = (await import('sharp')).default
  try {
    const m = await sharp(bytes).metadata()
    if (!m.width || !m.height || Math.min(m.width, m.height) < 256) return null
    const s = await sharp(bytes).stats()
    if (Math.max(...s.channels.slice(0, 3).map((c) => c.stdev)) < 3) return null
    return await sharp(bytes).rotate().jpeg({ quality: 92, mozjpeg: true }).toBuffer()
  } catch {
    return null
  }
}
export const isPlayableMp4 = (b: Buffer) => b.length > 20_000 && b.subarray(4, 8).toString('latin1') === 'ftyp'

export async function startFrame(path: string, [width, height]: readonly [number, number]): Promise<MediaRequest['image']> {
  const sharp = (await import('sharp')).default
  const [raw] = await bucket().file(path).download()
  const jpeg = await sharp(raw).rotate().resize(width, height, { fit: 'cover' }).jpeg({ quality: 90 }).toBuffer()
  return { dataUri: `data:image/jpeg;base64,${jpeg.toString('base64')}`, url: await readUrl(path, 6 * 60) }
}

/** İşi kilitler; başka bir süreç aynı işi ele alamaz. */
async function claim(id: string, now: number): Promise<AiJob | null> {
  const ref = jobsCol().doc(id)
  return getAdminFirestore().runTransaction(async (tx) => {
    const s = await tx.get(ref)
    const j = s.data() as AiJob | undefined
    if (!j?.api || (j.status !== 'bekliyor' && j.status !== 'uretiliyor') || j.api.nextAt > now || j.api.lockUntil > now) return null
    if (j.api.starting) {
      // İstek gönderilmişken süreç kapandı: üretilip üretilmediği bilinmiyor, kendiliğinden yinelenmez.
      tx.update(ref, { status: 'hata', error: 'Üretim yarıda kaldı; sonuç alınamadı. Yeniden deneyebilirsiniz.', message: null, finishedAt: now, 'api.starting': false })
      return null
    }
    // Parçalı işte biten adımlar kayıtlıdır; yarıda kalan adım yeniden yapılır.
    // Ücretli parça ise yinelenmez: ikinci kez ücretlenebilir.
    const starting = !j.api.task && (!isStepJob(j.type) || !!j.input.paid)
    const api = { ...j.api, lockUntil: now + LOCK, starting }
    tx.update(ref, { status: 'uretiliyor', startedAt: j.startedAt ?? now, message: j.outputs.length ? j.message : 'Üretiliyor', api })
    return { ...j, status: 'uretiliyor' as const, startedAt: j.startedAt ?? now, api }
  })
}

type Patch = Partial<Omit<AiJob, 'api'>> & { api?: Partial<AiJobApiState> }
export async function patch(j: AiJob, p: Patch): Promise<void> {
  const { api, ...rest } = p
  if (api) j.api = { ...j.api!, ...api }
  Object.assign(j, rest)
  await jobsCol().doc(j.id).update({ ...rest, ...(api ? { api: j.api } : {}) })
}
export const release = { lockUntil: 0, starting: false }
const fail = (j: AiJob, error: string) => patch(j, { status: 'hata', error: error.slice(0, 300), message: null, finishedAt: Date.now(), api: { ...release, task: null } })

/** Kesin ret (tarif, anahtar, belirsiz sonuç) hemen biter; geçici arıza en çok üç kez denenir. */
export async function failOrRetry(j: AiJob, provider: string, code: UpstreamError): Promise<void> {
  const fails = j.api!.fails + 1
  // Ücretli iş kendiliğinden yinelenmez; hazır parçalar durur, yeniden denemek yeni onay ister.
  if (j.input.paid) return fail(j, `${failMessage(provider, code)}. Ücretli iş kendiliğinden yinelenmez.`)
  // Parçalı işte tek bir belirsiz yanıt hazır parçaları çöpe atmaz; o parça yeniden istenir.
  const final: UpstreamError[] = isStepJob(j.type) ? ['INVALID_REQUEST', 'INVALID_CREDENTIAL'] : ['INVALID_REQUEST', 'TIMEOUT', 'INVALID_CREDENTIAL']
  if (final.includes(code) || fails >= MAX_FAILS) return fail(j, failMessage(provider, code))
  return patch(j, { status: 'bekliyor', message: `${provider} yanıt vermedi; yeniden denenecek`, api: { ...release, task: null, fails, nextAt: Date.now() + fails * 2 * MINUTE } })
}

export async function notDone(j: AiJob, r: Exclude<MediaOutcome, { kind: 'file' | 'task' | 'segments' }>): Promise<void> {
  if (j.input.paid && r.kind !== 'failed') return fail(j, paidProblem(r.reason))
  if (r.kind === 'none') return fail(j, j.input.provider ? 'Seçtiğiniz servis bu işi üretemiyor. Başka bir servis ya da «Otomatik»i seçip yeniden deneyin.' : NO_SERVICE)
  if (r.kind === 'failed') return failOrRetry(j, r.provider, r.code)
  if (Date.now() - j.createdAt > MAX_WAIT) return fail(j, 'Ücretsiz hak iki hafta içinde açılmadı.')
  return patch(j, { status: 'bekliyor', message: waitMessage(r.reason, r.until), api: { ...release, nextAt: r.until } })
}

export async function saveOutput(j: AiJob, o: AiJobOutput, bytes: Buffer): Promise<void> {
  await bucket().file(o.path).save(bytes, { resumable: false, metadata: { contentType: o.contentType } })
  j.outputs = [...j.outputs, o]
}
export async function finish(j: AiJob): Promise<void> {
  await patch(j, { status: 'hazir', progress: 1, message: null, error: null, outputs: j.outputs, finishedAt: Date.now(), api: { ...release, task: null } })
  await attachBroll(j, j.outputs)
  if (isStepJob(j.type)) await clearWork(j)
}

/** Seçilen servis yalnız seçildiği adımda geçerlidir (ör. filmde video); öbür adımlar kendi servisinde üretilir. */
export const pickedProvider = (j: Pick<AiJob, 'type' | 'input'>, kind: MediaRequest['kind']): { provider?: string } =>
  j.input.provider && serviceKind(j.type, { sourceIsVideo: isVideoPath(j.input.sourcePath ?? ''), sfx: j.input.musicKind === 'efekt' }) === kind ? { provider: j.input.provider } : {}

type Request = Omit<MediaRequest, 'requestId' | 'attempt' | 'taskId'>
/** Görsel işleri saniyeler sürer: yanıt aynı turda beklenir. Öbürleri bir sonraki yoklamaya kalır. */
const isQuick = (k: MediaRequest['kind']) => k === 'image' || k === 'upscaleImage'
const POLL = 20 * SECOND

/**
 * Servisten bir dosya ister ya da süren işi yoklar. `null`: iş bekletildi ya da bitirildi, kayıt yazıldı; çağıran döner.
 * `making` ekranda görünür («3. sahne»).
 */
export async function produce(j: AiJob, req: Request | (() => Promise<Request>), making = ''): Promise<{ bytes: Buffer; provider: string } | null> {
  const label = (name: string) => `${name} üretiyor${making ? ` · ${making}` : ''}`
  if (!j.api!.task) {
    const q = typeof req === 'function' ? await req() : req
    const paid = j.input.paid && paidKind(j.type, j.input) === q.kind ? j.input.paid : undefined
    let maxUsd = 0
    if (paid) {
      const price = await quotePaid(q.kind, { ...q, taskId: j.id }, paid)
      const left = paid.maxUsd - (j.api!.spent ?? 0)
      if (!price.ok || price.usd > left + 1e-6) { await fail(j, price.ok ? `Onayladığınız ${usdText(paid.maxUsd)} doldu; kalan bölüm üretilmedi.` : paidProblem(price.reason)); return null }
      maxUsd = price.usd
    }
    await patch(j, { api: { tries: j.api!.tries + 1, lockUntil: Date.now() + LOCK, ...(paid ? { spent: (j.api!.spent ?? 0) + maxUsd } : {}) } })
    const r = await startMedia({ ...q, requestId: j.id, attempt: j.api!.tries, taskId: randomUUID(), ...(paid ? { paid: { ...paid, maxUsd } } : pickedProvider(j, q.kind)) })
    if (r.kind === 'file') { await patch(j, { api: { made: { provider: r.provider, model: r.model, license: r.license } } }); return { bytes: r.bytes, provider: r.provider } }
    if (r.kind === 'segments') { await failOrRetry(j, r.provider, 'PROVIDER_ERROR'); return null }
    if (r.kind !== 'task') { await notDone(j, r); return null }
    await patch(j, { message: label(r.task.providerName), api: { starting: false, task: r.task } })
    if (!isQuick(q.kind)) { await patch(j, { api: { ...release, nextAt: Date.now() + POLL } }); return null }
  }
  const task = j.api!.task!
  for (let turn = 0; ; turn++) {
    const r = await pollMedia(task)
    if (r.state === 'failed') { await failOrRetry(j, r.provider, r.code); return null }
    if (r.state === 'done') {
      await patch(j, { api: { task: null, lockUntil: Date.now() + LOCK, made: { provider: r.provider, model: r.model, license: r.license } } })
      return { bytes: r.bytes, provider: r.provider }
    }
    if (!isQuick(task.kind ?? 'video') || turn >= 12) {
      // Servis yüzde bildirmez; tek dosyalık işlerde çubuk geçen süreye göre ilerler ve %90'da durur.
      const progress = isStepJob(j.type) ? j.progress : Math.min(0.9, 0.1 + (Date.now() - task.startedAt) / (6 * MINUTE))
      await patch(j, { progress, message: label(task.providerName), api: { ...release, nextAt: Date.now() + POLL } })
      return null
    }
    await new Promise((r) => setTimeout(r, 4 * SECOND))
  }
}
/** Üretilen görsel kalite kapısından geçer; geçmezse yeniden denenir. */
export async function produceImage(j: AiJob, prompt: string, [width, height]: readonly [number, number], making = ''): Promise<{ bytes: Buffer; provider: string } | null> {
  const r = await produce(j, { kind: 'image', prompt, width, height, seconds: 0, image: null }, making)
  if (!r) return null
  const jpeg = await checkedImage(r.bytes)
  if (jpeg) return { bytes: jpeg, provider: r.provider }
  await failOrRetry(j, r.provider, 'PROVIDER_ERROR')
  return null
}

async function runImage(j: AiJob, prompt: string): Promise<void> {
  const plan = outputPlan(j)
  const { width, height } = IMAGE_SIZES[j.input.size ?? 'dikey']
  while (j.outputs.length < plan.length) {
    const r = await produceImage(j, prompt, [width, height])
    if (!r) return
    await saveOutput(j, plan[j.outputs.length]!, r.bytes)
    if (j.outputs.length === plan.length) break
    await patch(j, { outputs: j.outputs, progress: j.outputs.length / plan.length, message: `${j.outputs.length} / ${plan.length} görsel hazır · ${r.provider}`, api: { lockUntil: Date.now() + LOCK } })
  }
  return finish(j)
}

async function runVideo(j: AiJob, prompt: string): Promise<void> {
  const frame = FRAME[j.input.videoSize ?? 'dikey']
  const r = await produce(j, async () => ({
    kind: 'video', prompt, width: frame[0], height: frame[1], seconds: CLIP_SECONDS, image: j.input.imagePath ? await startFrame(j.input.imagePath, frame) : null,
  }))
  if (!r) return
  if (!isPlayableMp4(r.bytes)) return failOrRetry(j, r.provider, 'PROVIDER_ERROR')
  await saveOutput(j, outputPlan(j)[0]!, r.bytes)
  return finish(j)
}

/** Ses, sahne sahne video, avatar, sunum, skeç, uzun video ve çeviri: yarıda kalırsa kaldığı parçadan sürer. */
const STEP_JOBS: readonly AiJobType[] = ['tts', 'avatar', 'film', 'uzun', 'sunum', 'skec', 'ceviri', 'yazi']
export const isStepJob = (t: AiJobType) => STEP_JOBS.includes(t)
/** İletisi editöre olduğu gibi gösterilir; yeniden denemekle düzelmez. */
export class StudioError extends Error {}

/** Tek işi bir adım ilerletir. */
export async function advanceApiJob(id: string): Promise<void> {
  if (!mediaEngineOn() || isDraining()) return
  const j = await claim(id, Date.now())
  if (!j) return
  const done = beginWork(`ai-studio:${id}`)
  try {
    if (isStepJob(j.type)) await (await import('./partEngine')).runSteps(j)
    else if (j.type === 'kalite') await (await import('./partEngine')).runUpscale(j)
    else {
      const prompt = j.api!.prompt ?? (await englishPrompt(j.input.text))
      if (j.api!.prompt === null) await patch(j, { api: { prompt } })
      if (j.type === 'muzik') await (await import('./partEngine')).runMusic(j, prompt)
      else await (j.type === 'image' ? runImage(j, prompt) : runVideo(j, prompt))
    }
  } catch (e) {
    console.error('[ai-studio] ücretsiz motor', id, e instanceof Error ? e.message.slice(0, 200) : 'hata')
    const fails = j.api!.fails + 1
    if (e instanceof StudioError) await fail(j, e.message).catch(() => undefined)
    // Sürmekte olan sağlayıcı işi kaybolmaz; yalnız yeniden yoklanır.
    else if (j.api!.task) await patch(j, { api: { ...release, nextAt: Date.now() + MINUTE } }).catch(() => undefined)
    else if (isStepJob(j.type) && !j.input.paid && fails < MAX_FAILS) await patch(j, { status: 'bekliyor', message: 'Bir adım tamamlanamadı; yeniden denenecek', api: { ...release, fails, nextAt: Date.now() + fails * 2 * MINUTE } }).catch(() => undefined)
    else await fail(j, isStepJob(j.type) ? 'Üretim tamamlanamadı; yeniden denerseniz kaldığı yerden sürer.' : 'Üretim başlatılamadı; yeniden deneyin.').catch(() => undefined)
  } finally {
    done()
  }
}

export const isDueApiJob = (j: Pick<AiJob, 'status' | 'api'>, now = Date.now()) => (j.status === 'bekliyor' || j.status === 'uretiliyor') && !!j.api && j.api.nextAt <= now && j.api.lockUntil <= now

/** Vakti gelen işler, en eskiden başlayarak. Zamanlayıcı ve açık stüdyo ekranı çağırır. */
export async function runDueApiJobs(max = 4): Promise<string[]> {
  if (!mediaEngineOn()) return []
  const snap = await jobsCol().where('status', 'in', ['bekliyor', 'uretiliyor']).limit(60).get()
  const due = snap.docs.map((d) => d.data() as AiJob).filter((j) => isDueApiJob(j)).sort((a, b) => a.createdAt - b.createdAt).slice(0, max)
  const until = Date.now() + 8 * MINUTE
  const ran: string[] = []
  for (const j of due) {
    if (Date.now() > until) break
    await advanceApiJob(j.id)
    ran.push(j.id)
  }
  return ran
}
