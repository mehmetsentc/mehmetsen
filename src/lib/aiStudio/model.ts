/**
 * AI STÜDYO — kendi GPU sunucumuzda (RunPod) çalışan üretim işleri.
 * Saf tipler + doğrulama (sunucu ve tarayıcı ortak kullanır).
 *
 * İş türleri:
 *   tts    — metin → Türkçe seslendirme (Trendyol-TTS / VoxCPM2)
 *   image  — metin → görsel (Z-Image Turbo)
 *   avatar — metin (ya da ses) + portre → konuşan sunucu videosu (InfiniteTalk)
 *   video  — metin (+ isteğe bağlı başlangıç resmi) → 5 sn klip (Wan2.2 TI2V-5B)
 *   film   — hikâye → AI sahne planı → sahne sahne klipler (karakter devamlılığı: her sahne bir öncekinin
 *            son karesinden ya da karakter resminden başlar) + seslendirme, süre sınırı yok (sahne sayısıyla)
 *   ceviri — kütüphanedeki video → yazıya dökme (Whisper) → çeviri → hedef dilde seslendirme (klon ses
 *            ya da videodaki konuşmacının sesi — izin beyanıyla) → yeni ses + altyazı
 */

export const AI_JOB_TYPES = ['tts', 'image', 'avatar', 'video', 'film', 'ceviri'] as const
export type AiJobType = (typeof AI_JOB_TYPES)[number]

export const AI_JOB_STATUSES = ['sirada', 'calisiyor', 'hazir', 'hata', 'iptal'] as const
export type AiJobStatus = (typeof AI_JOB_STATUSES)[number]

export const AI_JOB_LABEL: Record<AiJobType, string> = {
  tts: 'Seslendirme',
  image: 'Görsel',
  avatar: 'Konuşan avatar',
  video: 'AI video',
  film: 'Film (sahne sahne)',
  ceviri: 'Video çevirisi',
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
  videoPrompt: 800,
  filmStory: 6000,
  /** bir film işinde en çok sahne (A100'de sahne başı ~5 dk → ~4 saatlik pod ömrü içinde) */
  filmScenes: 40,
}

export const VIDEO_SIZES = {
  dikey: { width: 704, height: 1280, label: 'Dikey 9:16' },
  yatay: { width: 1280, height: 704, label: 'Yatay 16:9' },
} as const
export type VideoSize = keyof typeof VIDEO_SIZES

/** Çeviri hedef dilleri */
export const TRANSLATE_LANGS = {
  en: 'İngilizce',
  de: 'Almanca',
  ar: 'Arapça',
  ru: 'Rusça',
  fr: 'Fransızca',
  es: 'İspanyolca',
  tr: 'Türkçe',
} as const
export type TranslateLang = keyof typeof TRANSLATE_LANGS

/** Film sahnesi: görüntü tarifi (İngilizce, model için) + seslendirme (hedef dilde). */
export type FilmScene = { prompt: string; narration: string }

/** Varsayılan avatar sahne tarifi (InfiniteTalk prompt). */
export const DEFAULT_AVATAR_PROMPT =
  'A professional TV news presenter speaking to the camera in a modern news studio, natural head movement, calm hand gestures, soft studio lighting'

/**
 * AVATAR GALERİSİ (HeyGen benzeri): hazır, tamamen AI ile üretilmiş özgün sunucular.
 * Gerçek kişi değildir. Görseller kendi GPU'muzda (Z-Image) üretildi: depolamada `path` (imzalı adresle sunulur)
 * ya da sitede `url` (720×1280, dikey).
 * Her avatarın kendi sahnesi vardır (stüdyo, saha, ofis…); editör sahne tarifini değiştirebilir.
 */
export const AVATAR_PRESETS = [
  { id: 'selin', name: 'Selin', look: 'Ana haber spikeri', gender: 'kadin', url: '/ai-studio/sunucu-1.jpg', path: null, scene: 'studio' },
  { id: 'kerem', name: 'Kerem', look: 'Akşam bülteni', gender: 'erkek', url: null, path: 'ai-studio/out/ajaba62727bd6df7b4/gorsel-2.jpg', scene: 'studio' },
  { id: 'zeynep', name: 'Zeynep', look: 'Saha muhabiri', gender: 'kadin', url: null, path: 'ai-studio/out/aj151207b862273964/gorsel-1.jpg', scene: 'street' },
  { id: 'emre', name: 'Emre', look: 'Saha muhabiri', gender: 'erkek', url: null, path: 'ai-studio/out/aj94777e3116a441b9/gorsel-2.jpg', scene: 'street' },
  { id: 'aylin', name: 'Aylin', look: 'Ekonomi yorumcusu', gender: 'kadin', url: null, path: 'ai-studio/out/aj2347f52064bd980d/gorsel-2.jpg', scene: 'office' },
  { id: 'baris', name: 'Barış', look: 'Spor sunucusu', gender: 'erkek', url: null, path: 'ai-studio/out/aj7cb03c79b7ccaf20/gorsel-2.jpg', scene: 'sport' },
  { id: 'defne', name: 'Defne', look: 'Kültür-sanat, yaşam', gender: 'kadin', url: null, path: 'ai-studio/out/aj696684aeea3fa1a7/gorsel-2.jpg', scene: 'lifestyle' },
  { id: 'hakan', name: 'Hakan', look: 'Kıdemli yorumcu', gender: 'erkek', url: null, path: 'ai-studio/out/ajdf68c1213435630e/gorsel-2.jpg', scene: 'office' },
  { id: 'ece', name: 'Ece', look: 'Teknoloji sunucusu', gender: 'kadin', url: null, path: 'ai-studio/out/aj2ed6f85bd852f28e/gorsel-2.jpg', scene: 'tech' },
] as const
export type AvatarPreset = (typeof AVATAR_PRESETS)[number]
export type AvatarPresetId = AvatarPreset['id']

/** Avatarın sahnesine göre varsayılan hareket / ortam tarifi (InfiniteTalk istemi). */
export const AVATAR_SCENE_PROMPT: Record<AvatarPreset['scene'], string> = {
  studio: 'A professional TV news presenter speaking to the camera in a modern news studio, natural head movement, calm hand gestures, soft studio lighting',
  street: 'A field reporter speaking to the camera outdoors on a city street, natural head movement, light breeze, daylight, handheld news camera feel',
  office: 'An expert commentator speaking to the camera in a calm modern office, thoughtful expression, small hand gestures, warm soft light',
  sport: 'An energetic sports presenter speaking to the camera in a sports studio, lively expression, confident hand gestures, bright lighting',
  lifestyle: 'A friendly culture and lifestyle presenter speaking to the camera in a bright cozy set, warm smile, relaxed gestures, soft daylight',
  tech: 'A tech news presenter speaking to the camera in a sleek modern studio with screens, clear articulation, subtle gestures, cool lighting',
}

export const isNewsId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{4,64}$/.test(v)

/**
 * HABERE AI GÖRÜNTÜ (b-roll): haberin konusuna göre üretilen temsili 5 sn'lik klipler.
 * Haber belgesinde `aiBroll` listesi; haber videosunda «Temsili görüntü · AI» etiketiyle kullanılır.
 */
export type NewsAiBroll = { path: string; prompt: string; jobId: string; at: number }
export const AI_BROLL_MAX = 3

/** Habere bağlı klip listesine yeni klip ekle (en yeni başta, en çok AI_BROLL_MAX). */
export function addBroll(list: unknown, clip: NewsAiBroll): NewsAiBroll[] {
  const cur = Array.isArray(list) ? (list as NewsAiBroll[]).filter((x) => x && typeof x.path === 'string' && x.path !== clip.path) : []
  return [clip, ...cur].slice(0, AI_BROLL_MAX)
}

export const avatarPreset = (id: unknown): AvatarPreset | null => AVATAR_PRESETS.find((p) => p.id === id) ?? null

export interface AiJobInput {
  /** tts / avatar: okunacak metin. image: görsel tarifi. */
  text: string
  /** image: boyut */
  size?: ImageSize
  /** image: kaç görsel (1–4) */
  count?: number
  /** avatar: portre kaynağı — Storage yolu (ai-studio/… ya da characters/…) veya null → varsayılan sunucu */
  imagePath?: string | null
  /** video: habere AI görüntü (b-roll) — bitince habere bağlanır */
  newsId?: string | null
  /** avatar: hazır galeri avatarı (imagePath yoksa) */
  presetId?: AvatarPresetId | null
  /** avatar: sahne tarifi (İngilizce daha iyi) */
  prompt?: string
  /** avatar: hızlı (480p) */
  quality?: 'hizli'
  /** tts / avatar / film / ceviri: klon ses (aiVoices); yoksa sunucunun hazır sesi */
  voiceId?: string | null
  /** video / film: görüntü oranı */
  videoSize?: VideoSize
  /** video: 'hizli' = 25 adım, 'iyi' = 40 adım */
  videoQuality?: 'hizli' | 'iyi'
  /** film: AI sahne planı (iş oluşturulurken sitede yapılır) */
  scenes?: FilmScene[]
  /** film: karakter tarifi (her sahnenin tarifine eklenir) */
  character?: string
  /** ceviri: Video Kütüphanesi kaydı */
  videoItemId?: string
  /** ceviri: hedef dil */
  lang?: TranslateLang
  /** ceviri: videodaki konuşmacının kendi sesiyle (izin beyanı zorunlu) */
  ownVoice?: boolean
}

export interface AiJobOutput {
  /** Storage yolu */
  path: string
  kind: 'audio' | 'image' | 'video' | 'text'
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

const videoSize = (v: unknown): VideoSize => (v === 'yatay' ? 'yatay' : 'dikey')

function parseImagePath(v: unknown): string | null | false {
  if (v == null || v === '') return null
  return isAllowedImagePath(v) ? v : false
}

/** Film sahne planını doğrular (AI çıktısı ya da editörün düzelttiği liste). */
export function parseScenes(v: unknown): FilmScene[] | null {
  if (!Array.isArray(v)) return null
  const out: FilmScene[] = []
  for (const x of v) {
    if (!x || typeof x !== 'object') continue
    const prompt = clean((x as Record<string, unknown>).prompt, 600)
    const narration = clean((x as Record<string, unknown>).narration, 400)
    if (prompt.length >= 3) out.push({ prompt, narration })
    if (out.length >= AI_LIMITS.filmScenes) break
  }
  return out.length ? out : null
}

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
  if (type === 'video') {
    const text = clean(body.text, AI_LIMITS.videoPrompt)
    if (text.length < 3) return { ok: false, error: 'Video tarifini yazın' }
    const imagePath = parseImagePath(body.imagePath)
    if (imagePath === false) return { ok: false, error: 'Geçersiz başlangıç resmi' }
    const newsId = typeof body.newsId === 'string' && isNewsId(body.newsId) ? body.newsId : null
    return { ok: true, type, input: { text, imagePath, videoSize: videoSize(body.videoSize), videoQuality: body.videoQuality === 'iyi' ? 'iyi' : 'hizli', ...(newsId ? { newsId } : {}) } }
  }
  if (type === 'film') {
    const text = clean(body.text, AI_LIMITS.filmStory)
    if (text.length < 10) return { ok: false, error: 'Filmin hikâyesini yazın' }
    const imagePath = parseImagePath(body.imagePath)
    if (imagePath === false) return { ok: false, error: 'Geçersiz karakter resmi' }
    const v = parseVoiceId(body.voiceId)
    if (v === false) return { ok: false, error: 'Geçersiz ses' }
    const scenes = parseScenes(body.scenes)
    return {
      ok: true,
      type,
      input: { text, imagePath, voiceId: v, videoSize: videoSize(body.videoSize), videoQuality: 'hizli', character: clean(body.character, 300) || undefined, ...(scenes ? { scenes } : {}) },
    }
  }
  if (type === 'ceviri') {
    const id = typeof body.videoItemId === 'string' && /^[A-Za-z0-9_-]{4,64}$/.test(body.videoItemId) ? body.videoItemId : null
    if (!id) return { ok: false, error: 'Kütüphaneden bir video seçin' }
    const lang = typeof body.lang === 'string' && body.lang in TRANSLATE_LANGS ? (body.lang as TranslateLang) : null
    if (!lang) return { ok: false, error: 'Hedef dili seçin' }
    const v = parseVoiceId(body.voiceId)
    if (v === false) return { ok: false, error: 'Geçersiz ses' }
    const ownVoice = body.ownVoice === true
    if (ownVoice && body.consent !== true) return { ok: false, error: 'Konuşmacının sesini kullanmak için izin beyanını işaretleyin' }
    return { ok: true, type, input: { text: `${TRANSLATE_LANGS[lang]} çeviri`, videoItemId: id, lang, voiceId: ownVoice ? null : v, ownVoice } }
  }
  // avatar
  const text = clean(body.text, AI_LIMITS.avatarText)
  if (text.length < 2) return { ok: false, error: 'Avatarın okuyacağı metni yazın' }
  let imagePath: string | null = null
  if (body.imagePath != null && body.imagePath !== '') {
    if (!isAllowedImagePath(body.imagePath)) return { ok: false, error: 'Geçersiz portre' }
    imagePath = body.imagePath
  }
  let presetId: AvatarPresetId | null = null
  if (!imagePath && body.presetId != null && body.presetId !== '') {
    const p = avatarPreset(body.presetId)
    if (!p) return { ok: false, error: 'Geçersiz avatar' }
    presetId = p.id
  }
  const preset = avatarPreset(presetId)
  const prompt = clean(body.prompt, AI_LIMITS.avatarPrompt) || (preset ? AVATAR_SCENE_PROMPT[preset.scene] : DEFAULT_AVATAR_PROMPT)
  const v = parseVoiceId(body.voiceId)
  if (v === false) return { ok: false, error: 'Geçersiz ses' }
  return { ok: true, type: 'avatar', input: { text, imagePath, presetId, prompt, quality: 'hizli', voiceId: v } }
}

/**
 * Kaba süre tahmini (sn), GPU açıkken. Ölçümler: L40S'ta 6,7 sn ses → 1009 sn;
 * 80 GB kartta model tamamen GPU'da (tahmin ~3× hızlı). Türkçe konuşma ≈ 14 karakter/sn.
 */
export function estimateSeconds(type: AiJobType, input: AiJobInput): number {
  if (type === 'tts') return 10 + Math.ceil(input.text.length / 14) * 1.2
  if (type === 'image') return 15 + 8 * (input.count ?? 1)
  // Wan2.2 5B, A100: adım başı ~7 sn (tahmin; A40'ta 13,7 sn ölçüldü) + model yükleme ~2 dk
  if (type === 'video') return 120 + (input.videoQuality === 'iyi' ? 40 : 25) * 7
  if (type === 'film') return 180 + (input.scenes?.length ?? 8) * (25 * 7 + 15)
  if (type === 'ceviri') return 240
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
  /** Bir iş büyük modeli (avatar/video) ilk kez yüklerken worker sinyal gönderemez; o sırada bu kadar beklenir */
  modelLoadTimeoutMs: 35 * 60_000,
  /** Kesin üst sınır: bir pod en fazla bu kadar açık kalır */
  maxLifetimeMs: 4 * 60 * 60_000,
  /** İş sürerken (uzun film) kesin üst sınır */
  maxBusyLifetimeMs: 10 * 60 * 60_000,
  /** «Sıcak tut» düğmesi */
  keepWarmMs: 30 * 60_000,
}

/**
 * Pod kapatılmalı mı? (saf karar — testlenir)
 * busy: sırada ya da çalışan iş var mı
 */
/** İşin iletisi «model yükleniyor / hazırlanıyor» mu (worker bu sırada sinyal gönderemez) */
export const MODEL_LOADING_RE = /model\S* (yükleniyor|hazırlanıyor)/i

/**
 * @param loadingSince Bir iş model yüklüyorsa o işin başlama zamanı (yoksa null):
 *   ilk avatar/video işinde model ağ diskinden yüklenirken worker dakikalarca sinyal veremez.
 */
export function shouldShutdown(g: GpuState, now: number, busy: boolean, loadingSince: number | null = null): string | null {
  if (!g.podId) return null
  if (g.startedAt && now - g.startedAt > (busy ? GPU_TIMING.maxBusyLifetimeMs : GPU_TIMING.maxLifetimeMs)) return 'Azami açık kalma süresi doldu'
  if (g.status === 'aciliyor') {
    if (g.startedAt && now - g.startedAt > GPU_TIMING.bootTimeoutMs) return 'Sunucu zamanında açılmadı'
    return null
  }
  const loading = loadingSince != null && now - loadingSince < GPU_TIMING.modelLoadTimeoutMs
  if (g.lastSeenAt && now - g.lastSeenAt > (loading ? GPU_TIMING.modelLoadTimeoutMs : GPU_TIMING.heartbeatTimeoutMs)) return 'Sunucudan sinyal gelmiyor'
  if (busy) return null
  if (g.keepWarmUntil && g.keepWarmUntil > now) return null
  const last = Math.max(g.lastActivityAt ?? 0, g.startedAt ?? 0)
  if (now - last > GPU_TIMING.idleMs) return 'Boşta kaldı'
  return null
}
