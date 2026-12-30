import 'server-only'
/**
 * AI STÜDYO — Firestore `aiStudioJobs` (işler) + `aiStudio/gpu` (GPU durumu), Storage `ai-studio/…`.
 * Koleksiyonlar yalnız sunucudan erişilir (firestore.rules'ta eşleşme yok → istemciye kapalı).
 */
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { writeSocialAudit } from '@/lib/social/accounts/audit'
import { getAdminFirestore, getAdminStorage } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import {
  addBroll,
  avatarPreset,
  EMPTY_GPU,
  GPU_TIMING,
  shouldShutdown,
  MODEL_LOADING_RE,
  isLiveJob,
  isQueuedJob,
  isRunningJob,
  isVideoPath,
  PROTECTED_OUTPUT_PATHS,
  type AiJob,
  type AiJobInput,
  type AiJobOutput,
  type AiJobType,
  type GpuState,
} from './model'
import { PRESENTATION_LIMITS, parseCastMember, type SkecCast } from './presentation'
import { createPod, getPod, runpodConfigured, terminatePod } from './runpod'
import { workerVoiceId, type AiVoice, type AiVoiceGender, type AiVoiceStatus } from './voices'
import type { VoiceQualitySummary } from './voiceQuality'

const JOBS = 'aiStudioJobs'
const VOICES = 'aiVoices'
const GPU_DOC = 'aiStudio/gpu'
const LAST_POD_DOC = 'aiStudio/lastPod'
const OUT_DIR = 'ai-studio/out'
/** Varsayılan sunucu portresi: sitenin sabit dosyası (AI ile üretilmiş, gerçek kişi değil). Worker site adresine ekler. */
export const DEFAULT_PRESENTER_URL = '/ai-studio/sunucu-1.jpg'

const db = () => getAdminFirestore()
export const jobsCol = () => db().collection(JOBS)
const gpuRef = () => db().doc(GPU_DOC)
const voicesCol = () => db().collection(VOICES)
export const bucket = () => getAdminStorage().bucket()

/** Worker'ın siteye döneceği adres. */
export function siteBase(request: Request): string {
  const env = process.env.AI_STUDIO_SITE_BASE?.trim()
  if (env) return env.replace(/\/$/, '')
  if (process.env.VERCEL_ENV === 'production') return 'https://www.nahaber.com'
  return new URL(request.url).origin
}

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')

// ───────── GPU durumu ─────────

export async function getGpu(): Promise<GpuState> {
  const s = await gpuRef().get()
  return s.exists ? { ...EMPTY_GPU, ...(s.data() as Partial<GpuState>) } : { ...EMPTY_GPU }
}

async function patchGpu(p: Partial<GpuState>): Promise<void> {
  await gpuRef().set(p, { merge: true })
}

export async function hasPendingJobs(): Promise<boolean> {
  const [q, r] = await Promise.all([
    jobsCol().where('status', '==', 'sirada').limit(1).get(),
    jobsCol().where('status', '==', 'calisiyor').limit(1).get(),
  ])
  return !q.empty || !r.empty
}

/** Çalışan bir iş model yüklüyorsa başlama zamanı (bekçi bu sırada sinyal kesintisine daha uzun dayanır). */
async function modelLoadingSince(): Promise<number | null> {
  const r = await jobsCol().where('status', '==', 'calisiyor').limit(5).get()
  for (const d of r.docs) {
    const j = d.data() as AiJob
    if (j.startedAt && j.message && MODEL_LOADING_RE.test(j.message)) return j.startedAt
  }
  return null
}

/** Pod yoksa açar. Aynı anda iki istek iki pod açmasın diye durum işlem (transaction) içinde kilitlenir. */
export async function ensureGpu(siteBase: string): Promise<GpuState> {
  if (!runpodConfigured()) throw new Error('GPU hesabı bağlı değil (RUNPOD_API_KEY)')
  const token = randomBytes(32).toString('hex')
  const now = Date.now()
  const claimed = await db().runTransaction(async (tx) => {
    const s = await tx.get(gpuRef())
    const g = { ...EMPTY_GPU, ...(s.exists ? (s.data() as Partial<GpuState>) : {}) }
    if (g.podId || g.status === 'aciliyor') return false
    tx.set(gpuRef(), { ...EMPTY_GPU, status: 'aciliyor', startedAt: now, tokenHash: sha256(token), lastActivityAt: now }, { merge: false })
    return true
  })
  if (!claimed) return getGpu()
  try {
    const { pod, gpuType } = await createPod({
      AI_SITE_BASE: siteBase,
      AI_WORKER_TOKEN: token,
      AI_IDLE_SECONDS: String(Math.round(GPU_TIMING.idleMs / 1000)),
      AI_MAX_LIFETIME_SECONDS: String(Math.round(GPU_TIMING.maxBusyLifetimeMs / 1000)),
      AI_CLAIM_LIFETIME_SECONDS: String(Math.round(GPU_TIMING.maxLifetimeMs / 1000)),
    })
    await patchGpu({ podId: pod.id, gpuType, costPerHr: typeof pod.cost === 'number' ? pod.cost : null, lastError: null })
  } catch (e) {
    await gpuRef().set({ ...EMPTY_GPU, lastError: (e as Error).message.slice(0, 300) }, { merge: false })
    throw e
  }
  return getGpu()
}

export async function shutdownGpu(reason: string): Promise<void> {
  const g = await getGpu()
  if (g.podId) {
    await patchGpu({ status: 'kapaniyor' })
    try {
      await terminatePod(g.podId)
    } catch (e) {
      await patchGpu({ lastError: (e as Error).message.slice(0, 300) })
      throw e
    }
  }
  // kapanan pod günlüğünü yine gönderebilsin (bekçi kimliği sıfırlar): son pod kimliği 30 dk saklanır
  if (g.podId && g.tokenHash) await db().doc(LAST_POD_DOC).set({ podId: g.podId, tokenHash: g.tokenHash, at: Date.now() }).catch(() => undefined)
  await gpuRef().set({ ...EMPTY_GPU, lastError: reason === 'elle' ? null : `Kapatıldı: ${reason}` }, { merge: false })
  // GPU'da yarım kalan işler kuyruğa geri döner (yeniden açılınca tekrar denenir)
  const running = await jobsCol().where('status', '==', 'calisiyor').limit(20).get()
  await Promise.all(
    running.docs.map((d) =>
      d.ref.update({ status: 'sirada', progress: 0, message: 'GPU kapandı — yeniden sıraya alındı', podId: null, startedAt: null }),
    ),
  )
}

/**
 * Bekçi: panel her açıldığında ve worker her sinyal verdiğinde çağrılır.
 * Boşta / çökmüş / süresi dolmuş pod'u kapatır; RunPod'da artık olmayan pod'u temizler.
 */
export async function gpuWatchdog(): Promise<{ gpu: GpuState; stopped: string | null }> {
  const g = await getGpu()
  if (!g.podId) {
    // açılış yarıda kaldıysa (pod kimliği hiç yazılmadı) kilidi aç
    if (g.status === 'aciliyor' && g.startedAt && Date.now() - g.startedAt > 3 * 60_000) {
      await gpuRef().set({ ...EMPTY_GPU, lastError: 'Açılış yarıda kaldı' }, { merge: false })
      return { gpu: await getGpu(), stopped: 'Açılış yarıda kaldı' }
    }
    return { gpu: g, stopped: null }
  }
  const busy = await hasPendingJobs()
  const reason = shouldShutdown(g, Date.now(), busy, busy ? await modelLoadingSince() : null)
  if (reason) {
    await shutdownGpu(reason)
    return { gpu: await getGpu(), stopped: reason }
  }
  // RunPod tarafında pod gitmiş mi? (yalnız seyrek: son sinyal 2 dk'dan eskiyse)
  if (!g.lastSeenAt || Date.now() - g.lastSeenAt > 2 * 60_000) {
    const pod = await getPod(g.podId).catch(() => undefined)
    if (pod === null || pod?.status === 'TERMINATED' || pod?.status === 'EXITED' || pod?.status === 'ERROR') {
      await shutdownGpu(pod ? `Pod durumu ${pod.status}` : 'Pod RunPod’da yok')
      return { gpu: await getGpu(), stopped: 'Pod kapanmış' }
    }
  }
  return { gpu: g, stopped: null }
}

export async function keepWarm(): Promise<void> {
  await patchGpu({ keepWarmUntil: Date.now() + GPU_TIMING.keepWarmMs })
}

// ───────── İşler ─────────

export async function createJob(uid: string, type: AiJobType, input: AiJobInput, extra: Partial<AiJob> = {}): Promise<AiJob> {
  const id = `aj${randomBytes(8).toString('hex')}`
  const job: AiJob = {
    id,
    type,
    status: 'sirada',
    input,
    outputs: [],
    progress: 0,
    message: null,
    error: null,
    createdBy: uid,
    createdAt: Date.now(),
    startedAt: null,
    finishedAt: null,
    gpuSeconds: null,
    podId: null,
    ...extra,
  }
  await jobsCol().doc(id).set(job)
  return job
}

export async function listJobs(limit = 40): Promise<AiJob[]> {
  limit = Math.max(1, Math.min(300, Math.round(limit)))
  const snap = await jobsCol().orderBy('createdAt', 'desc').limit(limit).get()
  return snap.docs.map((d) => d.data() as AiJob)
}

export async function getJob(id: string): Promise<AiJob | null> {
  const s = await jobsCol().doc(id).get()
  return s.exists ? (s.data() as AiJob) : null
}

export async function cancelJob(id: string): Promise<boolean> {
  return db().runTransaction(async (tx) => {
    const ref = jobsCol().doc(id)
    const s = await tx.get(ref)
    if (!s.exists) return false
    const j = s.data() as AiJob
    if (!isQueuedJob(j.status)) return false
    tx.update(ref, { status: 'iptal', finishedAt: Date.now() })
    return true
  })
}

// ───────── KÜTÜPHANE: ad, silme, tekrar deneme, paylaşım ─────────

export async function renameJob(uid: string, id: string, title: string | null): Promise<boolean> {
  const ref = jobsCol().doc(id)
  const s = await ref.get()
  if (!s.exists) return false
  await ref.update({ title })
  await writeSocialAudit({ actorId: uid, action: 'ai_studio.job.rename', entityType: 'aiStudioJob', entityId: id, meta: { hasTitle: !!title } })
  return true
}

/**
 * İşleri siler (kayıt + depodaki çıktı dosyaları). Üretilmekte olan iş silinmez.
 * Başka yerde kullanılan çıktının DOSYASI korunur (kayıt yine silinir):
 * hazır avatar portresi, habere bağlanmış AI görüntüsü (b-roll), ses klonu deneme işi.
 */
export async function deleteJobs(uid: string, ids: string[]): Promise<{ deleted: string[]; skipped: Array<{ id: string; reason: string }>; keptFiles: number }> {
  const deleted: string[] = []
  const skipped: Array<{ id: string; reason: string }> = []
  let keptFiles = 0
  const voiceTests = new Set<string>()
  for (let i = 0; i < ids.length; i += 30) {
    const snap = await voicesCol().where('testJobId', 'in', ids.slice(i, i + 30)).get().catch(() => null)
    snap?.docs.forEach((d) => voiceTests.add(String(d.get('testJobId'))))
  }
  for (const id of ids) {
    const ref = jobsCol().doc(id)
    const s = await ref.get()
    if (!s.exists) {
      deleted.push(id)
      continue
    }
    const j = s.data() as AiJob
    if (isRunningJob(j.status)) {
      skipped.push({ id, reason: 'Üretiliyor — bitince silinebilir' })
      continue
    }
    const keepAll = !!j.input.newsId || voiceTests.has(id)
    for (const o of j.outputs ?? []) {
      if (keepAll || PROTECTED_OUTPUT_PATHS.has(o.path) || !o.path.startsWith(`${OUT_DIR}/${id}/`)) {
        keptFiles++
        continue
      }
      await bucket().file(o.path).delete({ ignoreNotFound: true }).catch(() => undefined)
    }
    if (j.api?.parts || j.api?.lines !== undefined) await clearWork(j)
    await ref.delete()
    deleted.push(id)
  }
  if (deleted.length) {
    await writeSocialAudit({ actorId: uid, action: 'ai_studio.job.delete', entityType: 'aiStudioJob', entityId: deleted[0], meta: { count: deleted.length, keptFiles } })
    // klasör eşlemesinden de çıkar (klasörler Medya Merkezi'nde ortak)
    const { applyFolderChange } = await import('@/lib/media/projectFolderStore')
    for (let i = 0; i < deleted.length; i += 200) {
      await applyFolderChange(uid, { op: 'move', keys: deleted.slice(i, i + 200).map((d) => `ai:${d}`), folderId: null }, Date.now()).catch(() => undefined)
    }
  }
  return { deleted, skipped, keptFiles }
}

/** Ücretsiz motorun ara dosyaları (parça sesleri, klipler). İş bitince ya da silinince temizlenir. */
export const workDir = (j: Pick<AiJob, 'id' | 'api'>) => `ai-studio/work/${j.api?.work ?? j.id}`
export const clearWork = (j: Pick<AiJob, 'id' | 'api'>) => bucket().deleteFiles({ prefix: `${workDir(j)}/` }).catch(() => undefined)

/** Aynı ayarlarla yeni iş (önceki iş olduğu gibi kalır). */
export async function retryJob(uid: string, id: string, create: (uid: string, type: AiJobType, input: AiJobInput, from: AiJob) => Promise<AiJob> = (u, t, i) => createJob(u, t, i)): Promise<AiJob | { error: string }> {
  const j = await getJob(id)
  if (!j) return { error: 'İş bulunamadı' }
  if (isLiveJob(j.status)) return { error: 'İş zaten sırada ya da üretiliyor' }
  const job = await create(uid, j.type, j.input, j)
  if (j.title) await jobsCol().doc(job.id).update({ title: j.title })
  await writeSocialAudit({ actorId: uid, action: 'ai_studio.job.retry', entityType: 'aiStudioJob', entityId: job.id, meta: { from: id, type: j.type } })
  return { ...job, title: j.title ?? null }
}

/** Hazır işin bir çıktısı (paylaşım için). */
export async function jobOutput(id: string, index: number): Promise<{ job: AiJob; path: string; kind: AiJobOutput['kind'] } | { error: string }> {
  const j = await getJob(id)
  if (!j) return { error: 'İş bulunamadı' }
  if (j.status !== 'hazir') return { error: 'İş hazır değil' }
  const o = j.outputs[index]
  if (!o) return { error: 'Çıktı bulunamadı' }
  return { job: j, path: o.path, kind: o.kind }
}

/**
 * Çıktıyı Medya Merkezi projesinin kendi klasörüne kopyalar (news-videos|news-images/{uid}/edit/{projeId}/…)
 * ve kalıcı indirme bağlantısını döndürür — editör ve çizici bu adresi kullanır (imzalı bağlantı gibi süresi dolmaz).
 */
export async function copyOutputToProject(uid: string, projectId: string, path: string | { bytes: Buffer; contentType: string }, kind: 'video' | 'image'): Promise<string> {
  const ext = ((typeof path === 'string' ? path : '').match(/\.([a-z0-9]{2,4})$/i)?.[1] ?? (kind === 'video' ? 'mp4' : 'jpg')).toLowerCase()
  const dest = `${kind === 'video' ? 'news-videos' : 'news-images'}/${uid}/edit/${projectId}/ai-${randomBytes(6).toString('hex')}.${ext}`
  const token = randomUUID()
  const b = bucket()
  if (typeof path === 'string') {
    await b.file(path).copy(b.file(dest))
    await b.file(dest).setMetadata({ metadata: { firebaseStorageDownloadTokens: token } })
  } else await b.file(dest).save(path.bytes, { resumable: false, metadata: { contentType: path.contentType, metadata: { firebaseStorageDownloadTokens: token } } })
  return `https://firebasestorage.googleapis.com/v0/b/${b.name}/o/${encodeURIComponent(dest)}?alt=media&token=${token}`
}

export async function auditShare(uid: string, id: string, target: 'project' | 'music'): Promise<void> {
  await writeSocialAudit({ actorId: uid, action: 'ai_studio.job.share', entityType: 'aiStudioJob', entityId: id, meta: { target } })
}

/** Tarayıcıda oynatmak için kısa ömürlü okuma bağlantısı. */
/** Hazır avatarın görsel adresi (depolamadaysa imzalı). */
export async function presetImageUrl(id: unknown, minutes: number): Promise<string> {
  const p = avatarPreset(id)
  if (p?.path) return readUrl(p.path, minutes)
  return p?.url ?? DEFAULT_PRESENTER_URL
}

export async function readUrl(path: string, minutes = 120): Promise<string> {
  const [url] = await bucket().file(path).getSignedUrl({ action: 'read', expires: Date.now() + minutes * 60_000 })
  return url
}

export async function writeUrl(path: string, contentType: string): Promise<string> {
  const [url] = await bucket().file(path).getSignedUrl({ version: 'v4', action: 'write', contentType, expires: Date.now() + 6 * 60 * 60_000 })
  return url
}

/** İşlerin çıktılarına okuma bağlantısı ekler (panel listesi için). */
export async function withUrls(jobs: AiJob[]): Promise<Array<AiJob & { urls: string[]; madeBy: string | null }>> {
  return Promise.all(
    jobs.map(async (j) => ({
      ...j,
      api: undefined,
      madeBy: j.made?.provider ?? j.api?.made?.provider ?? null,
      urls: j.status === 'hazir' ? await Promise.all(j.outputs.map((o) => readUrl(o.path).catch(() => ''))) : [],
    })),
  )
}

// ───────── Worker (GPU sunucusu) ─────────

/** Worker kimliği: pod'a açılışta verilen tek kullanımlık anahtar + pod kimliği. */
export async function verifyWorker(token: string | null, podId: string | null): Promise<GpuState | null> {
  if (!token || !podId) return null
  const g = await getGpu()
  if (!g.tokenHash || g.podId !== podId) return null
  const a = Buffer.from(sha256(token), 'hex')
  const b = Buffer.from(g.tokenHash, 'hex')
  return a.length === b.length && timingSafeEqual(a, b) ? g : null
}

export function outputPlan(job: AiJob): AiJobOutput[] {
  const base = `${OUT_DIR}/${job.id}`
  if (job.type === 'tts') return [{ path: `${base}/ses.mp3`, kind: 'audio', contentType: 'audio/mpeg' }]
  if (job.type === 'image')
    return Array.from({ length: job.input.count ?? 1 }, (_, i) => ({ path: `${base}/gorsel-${i + 1}.jpg`, kind: 'image' as const, contentType: 'image/jpeg' }))
  if (job.type === 'video' || job.type === 'v2v') return [{ path: `${base}/video.mp4`, kind: 'video', contentType: 'video/mp4' }]
  if (job.type === 'kalite')
    return job.input.sourcePath && isVideoPath(job.input.sourcePath)
      ? [{ path: `${base}/video.mp4`, kind: 'video', contentType: 'video/mp4' }]
      : [{ path: `${base}/gorsel.jpg`, kind: 'image', contentType: 'image/jpeg' }]
  if (job.type === 'muzik') return [{ path: `${base}/sarki.mp3`, kind: 'audio', contentType: 'audio/mpeg' }]
  if (job.type === 'yazi')
    return [
      { path: `${base}/metin.txt`, kind: 'text', contentType: 'text/plain; charset=utf-8' },
      { path: `${base}/altyazi.srt`, kind: 'text', contentType: 'text/plain; charset=utf-8' },
    ]
  if (job.type === 'uzun')
    return [
      { path: `${base}/video.mp4`, kind: 'video', contentType: 'video/mp4' },
      { path: `${base}/kapak.jpg`, kind: 'image', contentType: 'image/jpeg' },
      { path: `${base}/altyazi.srt`, kind: 'text', contentType: 'text/plain; charset=utf-8' },
      { path: `${base}/aciklama.txt`, kind: 'text', contentType: 'text/plain; charset=utf-8' },
    ]
  if (job.type === 'film' || job.type === 'ceviri' || job.type === 'sunum' || job.type === 'skec')
    return [
      { path: `${base}/video.mp4`, kind: 'video', contentType: 'video/mp4' },
      { path: `${base}/altyazi.srt`, kind: 'text', contentType: 'text/plain; charset=utf-8' },
    ]
  return [
    { path: `${base}/video.mp4`, kind: 'video', contentType: 'video/mp4' },
    { path: `${base}/ses.mp3`, kind: 'audio', contentType: 'audio/mpeg' },
  ]
}

export type ClaimedJob = {
  id: string
  type: AiJobType
  input: AiJobInput
  imageUrl: string | null
  /** Klon ses: örnek kaydın okuma bağlantısı (+ okunan metin) */
  voice: { id: string; url: string; text: string | null } | null
  /** ceviri / v2v / kalite: kaynak dosyanın okuma bağlantısı */
  sourceVideoUrl?: string | null
  /** sunum: haberin fotoğrafları (plandaki `image` sırasıyla) */
  mediaUrls?: string[]
  /** skec: karakter başına klon ses (yoksa null → hazır ses + ses tonu) */
  castVoices?: Array<{ id: string; url: string; text: string | null } | null>
  uploads: Array<AiJobOutput & { url: string }>
}

/** En eski sıradaki işi alır (işlem içinde → iki worker aynı işi almaz). */
export async function claimJob(podId: string): Promise<ClaimedJob | null> {
  // bileşik dizin gerektirmesin diye sıralama bellekte
  const snap = await jobsCol().where('status', '==', 'sirada').limit(30).get()
  if (snap.empty) return null
  const oldest = snap.docs.sort((a, b) => (a.data() as AiJob).createdAt - (b.data() as AiJob).createdAt)[0]
  const ref = oldest.ref
  const job = await db().runTransaction(async (tx) => {
    const s = await tx.get(ref)
    const j = s.data() as AiJob
    if (j.status !== 'sirada') return null
    tx.update(ref, { status: 'calisiyor', startedAt: Date.now(), podId, progress: 0.01, message: 'GPU’da başladı' })
    return j
  })
  if (!job) return null
  await patchGpu({ lastActivityAt: Date.now() })
  const plan = outputPlan(job)
  const uploads = await Promise.all(plan.map(async (o) => ({ ...o, url: await writeUrl(o.path, o.contentType) })))
  let imageUrl: string | null = null
  if (job.type === 'avatar' || job.type === 'sunum') imageUrl = job.input.imagePath ? await readUrl(job.input.imagePath, 60) : await presetImageUrl(job.input.presetId, 60)
  else if ((job.type === 'video' || job.type === 'film') && job.input.imagePath) imageUrl = await readUrl(job.input.imagePath, 12 * 60)
  let sourceVideoUrl: string | null = null
  if ((job.type === 'ceviri' || job.type === 'v2v' || job.type === 'kalite') && job.input.sourcePath) {
    sourceVideoUrl = await readUrl(job.input.sourcePath, 12 * 60)
  } else if (job.type === 'ceviri') {
    const { libraryVideoForReel } = await import('@/lib/reels/libraryVideo')
    const lv = job.input.videoItemId ? await libraryVideoForReel(job.input.videoItemId) : { error: 'Video seçilmedi' }
    if ('error' in lv) {
      await ref.update({ status: 'hata', error: lv.error.slice(0, 300), finishedAt: Date.now(), message: null })
      return null
    }
    sourceVideoUrl = lv.url
  }
  let voice: ClaimedJob['voice'] = null
  if (job.input.voiceId) {
    const v = await getVoice(job.input.voiceId)
    if (!v || v.status === 'reddedildi') {
      await ref.update({ status: 'hata', error: 'Seçilen ses silinmiş ya da reddedilmiş', finishedAt: Date.now(), message: null })
      return null
    }
    // kimlik örneğe bağlı: «Örneği değiştir» sonrası GPU önbelleği eski kaydı kullanmaz
    voice = { id: workerVoiceId(v.id, v.samplePath), url: await readUrl(v.samplePath, 60), text: v.sampleText }
  }
  const mediaUrls = job.type === 'sunum' && job.input.newsId ? (await newsMediaForSunum(job.input.newsId)).urls : undefined
  let castVoices: ClaimedJob['castVoices']
  if (job.type === 'skec') {
    castVoices = await Promise.all(
      (job.input.cast ?? []).map(async (c) => {
        if (!c.voiceId) return null
        const v = await getVoice(c.voiceId).catch(() => null)
        if (!v || v.status === 'reddedildi') return null
        return { id: workerVoiceId(v.id, v.samplePath), url: await readUrl(v.samplePath, 60), text: v.sampleText }
      }),
    )
  }
  // Türkçe okunuş (sayı, saat, kısaltma, ek) — yalnızca sentez için; özgün metin altyazıda kalır.
  const { withSpokenText } = await import('./spoken')
  return { id: job.id, type: job.type, input: withSpokenText(job.type, job.input), imageUrl, voice, sourceVideoUrl, mediaUrls, castVoices, uploads }
}

/**
 * SPİKERLİ SUNUM: haberin metni + kullanılabilir fotoğrafları. Fotoğraflar yalnız haberin medya hakkı
 * uygunsa (sosyal medya kuralıyla aynı) verilir; değilse sunum AI görsellerle (temsili) yapılır.
 */
export async function newsMediaForSunum(newsId: string): Promise<{
  urls: string[]
  news: { headline: string; summary: string; body: string; categoryId: string; category: string; place: string | null; breaking: boolean; history?: string } | null
}> {
  const snap = await db().collection(Collections.NEWS).doc(newsId).get()
  if (!snap.exists) return { urls: [], news: null }
  const { reelSourceFromDoc } = await import('@/lib/reels/reelService')
  const src = reelSourceFromDoc(snap.data() as Record<string, unknown>)
  const urls = src.mediaAllowed ? [src.imageUrl, ...(src.imageUrls ?? [])].filter((u): u is string => typeof u === 'string' && /^https?:\/\//.test(u)) : []
  return {
    urls: [...new Set(urls)].slice(0, PRESENTATION_LIMITS.sunumPhotos),
    news: { headline: src.headline, summary: src.summary, body: src.body ?? '', categoryId: src.categoryId, category: src.category, place: src.place, breaking: src.breaking, ...(src.history ? { history: src.history } : {}) },
  }
}

// ───────── Skeç karakter kütüphanesi (editörün eklediği; hazır olanlar presentation.ts'de) ─────────

const castCol = () => db().collection('aiSkecCast')

export async function listSkecCast(): Promise<SkecCast[]> {
  const snap = await castCol().orderBy('createdAt', 'desc').limit(60).get()
  return snap.docs.map((d) => parseCastMember({ ...d.data(), id: d.id })).filter((c): c is SkecCast => !!c)
}

export async function saveSkecCast(c: SkecCast, by: string): Promise<SkecCast> {
  const id = /^u[a-f0-9]{12}$/.test(c.id) ? c.id : `u${randomBytes(6).toString('hex')}`
  const doc = { name: c.name, look: c.look, seed: c.seed, voiceId: c.voiceId, tone: c.tone, by, createdAt: Date.now() }
  const ref = castCol().doc(id)
  const old = await ref.get()
  await ref.set(old.exists ? { ...doc, createdAt: (old.data() as { createdAt?: number }).createdAt ?? doc.createdAt } : doc)
  return { ...c, id }
}

export async function deleteSkecCast(id: string): Promise<boolean> {
  if (!/^u[a-f0-9]{12}$/.test(id)) return false
  await castCol().doc(id).delete()
  return true
}

/** Worker'ın çeviri isteği: iş bu pod'da çalışıyor olmalı. */
export async function jobRunningOn(id: string, podId: string): Promise<AiJob | null> {
  const s = await jobsCol().doc(id).get()
  const j = s.exists ? (s.data() as AiJob) : null
  return j && j.podId === podId && j.status === 'calisiyor' ? j : null
}

export async function reportProgress(id: string, podId: string, progress: number, message: string | null): Promise<void> {
  const ref = jobsCol().doc(id)
  const s = await ref.get()
  if (!s.exists || (s.data() as AiJob).podId !== podId) return
  await ref.update({ progress: Math.max(0, Math.min(0.99, progress)), message: message?.slice(0, 200) ?? null })
}

export async function completeJob(id: string, podId: string, gpuSeconds: number, uploaded: string[]): Promise<void> {
  const ref = jobsCol().doc(id)
  const s = await ref.get()
  if (!s.exists) return
  const j = s.data() as AiJob
  if (j.podId !== podId) return
  const outputs = outputPlan(j).filter((o) => uploaded.includes(o.path))
  await ref.update({ status: 'hazir', progress: 1, message: null, outputs, finishedAt: Date.now(), gpuSeconds: Math.round(gpuSeconds) })
  await patchGpu({ lastActivityAt: Date.now() })
  await attachBroll(j, outputs)
}

/** HABERE AI GÖRÜNTÜ: klip habere bağlanır (haber videosunda temsili görüntü olarak kullanılır). */
export async function attachBroll(j: AiJob, outputs: AiJobOutput[]): Promise<void> {
  const clip = j.type === 'video' && j.input.newsId ? outputs.find((o) => o.path.endsWith('.mp4')) : null
  if (clip && j.input.newsId) {
    const newsRef = db().collection(Collections.NEWS).doc(j.input.newsId)
    await db()
      .runTransaction(async (tx) => {
        const n = await tx.get(newsRef)
        if (!n.exists) return
        tx.update(newsRef, { aiBroll: addBroll(n.get('aiBroll'), { path: clip.path, prompt: j.input.text.slice(0, 300), jobId: j.id, at: Date.now() }) })
      })
      .catch((e) => console.warn('[ai-studio] b-roll habere bağlanamadı', j.input.newsId, e instanceof Error ? e.message : e))
  }
}

export async function failJob(id: string, podId: string, error: string): Promise<void> {
  const ref = jobsCol().doc(id)
  const s = await ref.get()
  if (!s.exists || (s.data() as AiJob).podId !== podId) return
  await ref.update({ status: 'hata', error: error.slice(0, 400), finishedAt: Date.now(), message: null })
  await patchGpu({ lastActivityAt: Date.now() })
}

export async function workerHeartbeat(fields: { ready?: boolean; gpuName?: string | null }): Promise<void> {
  await patchGpu({
    lastSeenAt: Date.now(),
    ...(fields.ready ? { status: 'hazir' as const } : {}),
    ...(fields.gpuName ? { gpuType: fields.gpuName.slice(0, 60) } : {}),
  })
}


// ───────── Klon sesler (aiVoices) ─────────

export async function listVoices(): Promise<AiVoice[]> {
  const snap = await voicesCol().orderBy('createdAt', 'desc').limit(100).get()
  return snap.docs.map((d) => d.data() as AiVoice)
}

export async function getVoice(id: string): Promise<AiVoice | null> {
  const s = await voicesCol().doc(id).get()
  return s.exists ? (s.data() as AiVoice) : null
}

export async function createVoice(
  uid: string,
  v: { name: string; gender: AiVoiceGender; samplePath: string; sampleText: string | null; owner: string; quality?: VoiceQualitySummary | null },
): Promise<AiVoice> {
  const now = Date.now()
  const voice: AiVoice = {
    id: `vc${randomBytes(8).toString('hex')}`,
    name: v.name,
    gender: v.gender,
    status: 'taslak',
    samplePath: v.samplePath,
    sampleText: v.sampleText,
    consent: { by: uid, at: now, owner: v.owner },
    createdBy: uid,
    createdAt: now,
    updatedAt: now,
    reviewedBy: null,
    reviewedAt: null,
    testJobId: null,
    testText: null,
    quality: v.quality ?? null,
    prev: null,
  }
  await voicesCol().doc(voice.id).set(voice)
  return voice
}

export async function setVoiceTest(id: string, jobId: string, text: string): Promise<void> {
  await voicesCol().doc(id).update({ testJobId: jobId, testText: text, updatedAt: Date.now() })
}

export async function reviewVoice(id: string, uid: string, status: AiVoiceStatus): Promise<void> {
  await voicesCol().doc(id).update({ status, reviewedBy: uid, reviewedAt: Date.now(), updatedAt: Date.now() })
}

/** Örnek kaydı değiştirir: eski kayıt «prev» olarak saklanır (bir adım geri alınabilir), ses yeniden test/onay bekler. */
export async function replaceVoiceSample(
  id: string,
  uid: string,
  r: { samplePath: string; sampleText: string | null; quality: VoiceQualitySummary | null },
): Promise<AiVoice | null> {
  const v = await getVoice(id)
  if (!v) return null
  if (v.prev?.samplePath && v.prev.samplePath !== v.samplePath) await bucket().file(v.prev.samplePath).delete({ ignoreNotFound: true })
  const now = Date.now()
  const next: Partial<AiVoice> = {
    samplePath: r.samplePath,
    sampleText: r.sampleText,
    quality: r.quality,
    prev: { samplePath: v.samplePath, sampleText: v.sampleText, quality: v.quality ?? null, status: v.status, testJobId: v.testJobId, testText: v.testText, at: now },
    status: 'taslak',
    testJobId: null,
    reviewedBy: null,
    reviewedAt: null,
    updatedAt: now,
  }
  await voicesCol().doc(id).update({ ...next, replacedBy: uid })
  return { ...v, ...next }
}

/** Önceki örneğe döner (durum ve son test de geri gelir); değiştirilen yeni kayıt silinir. */
export async function revertVoiceSample(id: string): Promise<AiVoice | null> {
  const v = await getVoice(id)
  if (!v?.prev) return null
  const p = v.prev
  if (v.samplePath !== p.samplePath) await bucket().file(v.samplePath).delete({ ignoreNotFound: true })
  const next: Partial<AiVoice> = {
    samplePath: p.samplePath,
    sampleText: p.sampleText,
    quality: p.quality,
    status: p.status,
    testJobId: p.testJobId,
    testText: p.testText,
    prev: null,
    updatedAt: Date.now(),
  }
  await voicesCol().doc(id).update(next)
  return { ...v, ...next }
}

export async function deleteVoice(id: string): Promise<boolean> {
  const v = await getVoice(id)
  if (!v) return false
  if (v.prev?.samplePath) await bucket().file(v.prev.samplePath).delete({ ignoreNotFound: true })
  await bucket().file(v.samplePath).delete({ ignoreNotFound: true })
  await voicesCol().doc(id).delete()
  return true
}

// ───────── GPU günlüğü (pod kapanırken gönderilen son satırlar) ─────────

const LOG_DOC = 'aiStudio/lastLog'

/** Yalnız günlük gönderimi için: az önce kapatılan pod'un kimliği de kabul edilir. */
export async function verifyWorkerForLog(token: string | null, podId: string | null): Promise<boolean> {
  if (await verifyWorker(token, podId)) return true
  if (!token || !podId) return false
  const s = await db().doc(LAST_POD_DOC).get()
  const d = s.exists ? (s.data() as { podId: string; tokenHash: string; at: number }) : null
  if (!d || d.podId !== podId || Date.now() - d.at > 30 * 60_000) return false
  const a = Buffer.from(sha256(token), 'hex')
  const b = Buffer.from(d.tokenHash, 'hex')
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function saveGpuLog(podId: string, text: string): Promise<void> {
  // anahtar/imzalı adres sızmasın: uzun onaltılık dizgiler ve sorgu parametreleri gizlenir
  const safe = text
    .replace(/[?&](X-Goog-[A-Za-z-]+|GoogleAccessId|Signature|Expires|token)=[^\s&"']+/g, '?…')
    .replace(/\b[a-f0-9]{40,}\b/gi, '…')
    .slice(-9000)
  await db().doc(LOG_DOC).set({ podId, text: safe, at: Date.now() })
}

export async function getGpuLog(): Promise<{ podId: string; text: string; at: number } | null> {
  const s = await db().doc(LOG_DOC).get()
  return s.exists ? (s.data() as { podId: string; text: string; at: number }) : null
}
