/**
 * AI STÜDYO — kendi GPU sunucumuzda (RunPod) çalışan üretim işleri.
 * Saf tipler + doğrulama (sunucu ve tarayıcı ortak kullanır).
 *
 * İş türleri:
 *   tts    — metin → Türkçe seslendirme (Trendyol-TTS / VoxCPM2)
 *   image  — metin → görsel (Z-Image Turbo)
 *   avatar — metin (ya da ses) + portre → konuşan sunucu videosu (InfiniteTalk)
 */

export const AI_JOB_TYPES = ['tts', 'image', 'avatar'] as const
export type AiJobType = (typeof AI_JOB_TYPES)[number]

export const AI_JOB_STATUSES = ['sirada', 'calisiyor', 'hazir', 'hata', 'iptal'] as const
export type AiJobStatus = (typeof AI_JOB_STATUSES)[number]

export const AI_JOB_LABEL: Record<AiJobType, string> = {
  tts: 'Seslendirme',
  image: 'Görsel',
  avatar: 'Konuşan avatar',
}

export const AI_STATUS_LABEL: Record<AiJobStatus, string> = {
  sirada: 'Sırada',
  calisiyor: 'Üretiliyor',
  hazir: 'Hazır',
  hata: 'Hata',
  iptal: 'İptal',
}

export const IMAGE_SIZES = {
  dikey: { width: 720, height: 1280, label: 'Dikey 9:16' },
  yatay: { width: 1280, height: 720, label: 'Yatay 16:9' },
  kare: { width: 1024, height: 1024, label: 'Kare 1:1' },
} as const
export type ImageSize = keyof typeof IMAGE_SIZES

export const AI_LIMITS = {
  ttsText: 1500,
  avatarText: 700,
  imagePrompt: 1200,
  avatarPrompt: 400,
  imageCount: 4,
}

/** Varsayılan avatar sahne tarifi (InfiniteTalk prompt). */
export const DEFAULT_AVATAR_PROMPT =
  'A professional TV news presenter speaking to the camera in a modern news studio, natural head movement, calm hand gestures, soft studio lighting'

export interface AiJobInput {
  /** tts / avatar: okunacak metin. image: görsel tarifi. */
  text: string
  /** image: boyut */
  size?: ImageSize
  /** image: kaç görsel (1–4) */
  count?: number
  /** avatar: portre kaynağı — Storage yolu (ai-studio/… ya da characters/…) veya null → varsayılan sunucu */
  imagePath?: string | null
  /** avatar: sahne tarifi (İngilizce daha iyi) */
  prompt?: string
  /** avatar: hızlı (480p) */
  quality?: 'hizli'
  /** tts / avatar: klon ses (aiVoices); yoksa sunucunun hazır sesi */
  voiceId?: string | null
}

export interface AiJobOutput {
  /** Storage yolu */
  path: string
  kind: 'audio' | 'image' | 'video'
  contentType: string
}

export interface AiJob {
  id: string
  type: AiJobType
  status: AiJobStatus
  input: AiJobInput
  outputs: AiJobOutput[]
  progress: number
  message: string | null
  error: string | null
  createdBy: string
  createdAt: number
  startedAt: number | null
  finishedAt: number | null
  /** GPU'da geçen süre (sn) */
  gpuSeconds: number | null
  podId: string | null
}

export const isAiJobId = (v: unknown): v is string => typeof v === 'string' && /^aj[a-f0-9]{16}$/.test(v)

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/** Portre olarak kabul edilen Storage yolları (yalnız kendi kovamız, yalnız bu klasörler). */
export function isAllowedImagePath(v: unknown): v is string {
  return (
    typeof v === 'string' &&
    v.length <= 200 &&
    /^(ai-studio|characters)\/[A-Za-z0-9._\-/]+\.(png|jpe?g|webp)$/.test(v) &&
    !v.includes('..')
  )
}

/** null → hazır ses; false → geçersiz */
function parseVoiceId(v: unknown): string | null | false {
  if (v == null || v === '') return null
  return typeof v === 'string' && /^vc[a-f0-9]{16}$/.test(v) ? v : false
}

export type ParsedJob = { ok: true; type: AiJobType; input: AiJobInput } | { ok: false; error: string }

export function parseJobRequest(body: Record<string, unknown>): ParsedJob {
  const type = body.type
  if (typeof type !== 'string' || !(AI_JOB_TYPES as readonly string[]).includes(type)) return { ok: false, error: 'Geçersiz iş türü' }
  if (type === 'tts') {
    const text = clean(body.text, AI_LIMITS.ttsText)
    if (text.length < 2) return { ok: false, error: 'Seslendirilecek metni yazın' }
    const v = parseVoiceId(body.voiceId)
    if (v === false) return { ok: false, error: 'Geçersiz ses' }
    return { ok: true, type, input: { text, voiceId: v } }
  }
  if (type === 'image') {
    const text = clean(body.text, AI_LIMITS.imagePrompt)
    if (text.length < 3) return { ok: false, error: 'Görsel tarifini yazın' }
    const size: ImageSize = typeof body.size === 'string' && body.size in IMAGE_SIZES ? (body.size as ImageSize) : 'dikey'
    const n = Number(body.count)
    const count = Number.isFinite(n) ? Math.min(AI_LIMITS.imageCount, Math.max(1, Math.round(n))) : 1
    return { ok: true, type, input: { text, size, count } }
  }
  // avatar
  const text = clean(body.text, AI_LIMITS.avatarText)
  if (text.length < 2) return { ok: false, error: 'Avatarın okuyacağı metni yazın' }
  let imagePath: string | null = null
  if (body.imagePath != null && body.imagePath !== '') {
    if (!isAllowedImagePath(body.imagePath)) return { ok: false, error: 'Geçersiz portre' }
    imagePath = body.imagePath
  }
  const prompt = clean(body.prompt, AI_LIMITS.avatarPrompt) || DEFAULT_AVATAR_PROMPT
  const v = parseVoiceId(body.voiceId)
  if (v === false) return { ok: false, error: 'Geçersiz ses' }
  return { ok: true, type: 'avatar', input: { text, imagePath, prompt, quality: 'hizli', voiceId: v } }
}

/**
 * Kaba süre tahmini (sn), GPU açıkken. Ölçümler: L40S'ta 6,7 sn ses → 1009 sn;
 * 80 GB kartta model tamamen GPU'da (tahmin ~3× hızlı). Türkçe konuşma ≈ 14 karakter/sn.
 */
export function estimateSeconds(type: AiJobType, input: AiJobInput): number {
  if (type === 'tts') return 10 + Math.ceil(input.text.length / 14) * 1.2
  if (type === 'image') return 15 + 8 * (input.count ?? 1)
  const speechSec = Math.max(3, input.text.length / 14)
  const chunks = Math.ceil((speechSec * 25) / 72)
  return 60 + chunks * 70
}

export function formatDuration(sec: number): string {
  if (sec < 60) return `${Math.round(sec)} sn`
  const m = Math.round(sec / 60)
  return m < 60 ? `${m} dk` : `${Math.floor(m / 60)} sa ${m % 60} dk`
}

/** GPU durumu (Firestore `aiStudio/gpu`). */
export interface GpuState {
  podId: string | null
  /** worker kimliği: sha256(token) */
  tokenHash: string | null
  gpuType: string | null
  costPerHr: number | null
  status: 'kapali' | 'aciliyor' | 'hazir' | 'kapaniyor'
  startedAt: number | null
  /** worker'ın son sinyali */
  lastSeenAt: number | null
  /** son iş bitişi / iş alma anı */
  lastActivityAt: number | null
  keepWarmUntil: number | null
  lastError: string | null
}

export const EMPTY_GPU: GpuState = {
  podId: null,
  tokenHash: null,
  gpuType: null,
  costPerHr: null,
  status: 'kapali',
  startedAt: null,
  lastSeenAt: null,
  lastActivityAt: null,
  keepWarmUntil: null,
  lastError: null,
}

export const GPU_TIMING = {
  /** İş yokken bu kadar boşta kalınca kapanır */
  idleMs: 10 * 60_000,
  /** Açılış (pod + model yükleme) bu süreyi aşarsa vazgeçilir */
  bootTimeoutMs: 25 * 60_000,
  /** Worker sinyali kesilirse (çökme) bu süre sonra kapatılır */
  heartbeatTimeoutMs: 6 * 60_000,
  /** Kesin üst sınır: bir pod en fazla bu kadar açık kalır */
  maxLifetimeMs: 4 * 60 * 60_000,
  /** «Sıcak tut» düğmesi */
  keepWarmMs: 30 * 60_000,
}

/**
 * Pod kapatılmalı mı? (saf karar — testlenir)
 * busy: sırada ya da çalışan iş var mı
 */
export function shouldShutdown(g: GpuState, now: number, busy: boolean): string | null {
  if (!g.podId) return null
  if (g.startedAt && now - g.startedAt > GPU_TIMING.maxLifetimeMs) return 'Azami açık kalma süresi doldu'
  if (g.status === 'aciliyor') {
    if (g.startedAt && now - g.startedAt > GPU_TIMING.bootTimeoutMs) return 'Sunucu zamanında açılmadı'
    return null
  }
  if (g.lastSeenAt && now - g.lastSeenAt > GPU_TIMING.heartbeatTimeoutMs) return 'Sunucudan sinyal gelmiyor'
  if (busy) return null
  if (g.keepWarmUntil && g.keepWarmUntil > now) return null
  const last = Math.max(g.lastActivityAt ?? 0, g.startedAt ?? 0)
  if (now - last > GPU_TIMING.idleMs) return 'Boşta kaldı'
  return null
}
