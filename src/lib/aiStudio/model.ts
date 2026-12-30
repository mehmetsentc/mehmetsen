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
 *   ceviri — kütüphanedeki ya da yüklenen video → yazıya dökme (Whisper) → çeviri → hedef dilde seslendirme
 *            (klon ses ya da videodaki konuşmacının sesi — izin beyanıyla) → yeni ses + altyazı
 *   v2v    — videodan video: yüklenen videonun hareketi korunur, görünümü tarife göre yeniden çizilir (Wan2.2)
 *   kalite — kalite artırma: görsel/video çözünürlüğü 2×/4× (Real-ESRGAN), isteğe bağlı akıcılık (2× kare)
 *   muzik  — şarkı / müzik: tarz + sözler → şarkı (ACE-Step 1.5)
 *   uzun   — uzun konulu video (YouTube, 3–30 dk): AI bölüm bölüm metin yazar → seslendirme + bölüm görselleri
 *            (yavaş yakınlaşma) + altyazı + açıklama (bölüm zamanlarıyla) + kapak görseli
 *   sunum  — spikerli haber sunumu (dikey): AI spiker + haber fotoğrafları / AI görseller, bölünmüş ekran,
 *            manşet bandı, altyazı, logo, kapanış kartı (bkz. presentation.ts)
 *   yazi   — kayıttaki konuşmayı yazıya dökme: metin + altyazı dosyası (yalnız API motoru)
 *   skec   — çizgi skeç: kütüphaneden özgün karakterler, karakter başına ses, yüz ifadeleri, altyazı
 */

import { parseApiVoice } from '@/lib/reels/apiVoiceRules'
import { tidyScriptPunctuation } from '@/lib/reels/spokenScriptRules'
import {
  PRESENTATION_LIMITS,
  parseCast,
  parseSkecPlan,
  parseSunumPlan,
  skecChars,
  skecSpriteCount,
  sunumChars,
  sunumPresenterChars,
  type SkecCast,
  type SkecPlan,
  type SunumPlan,
} from './presentation'

export const AI_JOB_TYPES = ['tts', 'image', 'avatar', 'video', 'film', 'ceviri', 'v2v', 'kalite', 'muzik', 'uzun', 'sunum', 'skec', 'yazi'] as const
export type AiJobType = (typeof AI_JOB_TYPES)[number]

/**
 * `sirada` / `calisiyor`: kendi GPU sunucumuzun işleri (worker yalnız `sirada` olanı alır).
 * `bekliyor` / `uretiliyor`: ücretsiz API motorunun işleri; ayrı durum oldukları için GPU bunları hiç görmez.
 */
export const AI_JOB_STATUSES = ['sirada', 'calisiyor', 'bekliyor', 'uretiliyor', 'hazir', 'hata', 'iptal'] as const
export type AiJobStatus = (typeof AI_JOB_STATUSES)[number]

export const isQueuedJob = (s: AiJobStatus) => s === 'sirada' || s === 'bekliyor'
export const isRunningJob = (s: AiJobStatus) => s === 'calisiyor' || s === 'uretiliyor'
export const isLiveJob = (s: AiJobStatus) => isQueuedJob(s) || isRunningJob(s)
/** Ücretsiz API motorunun üretebildiği türler; yalnız `v2v` için ücretsiz servis yok. */
export const API_JOB_TYPES = ['tts', 'image', 'avatar', 'video', 'film', 'ceviri', 'kalite', 'muzik', 'uzun', 'sunum', 'skec', 'yazi'] as const
export const isApiJobType = (t: AiJobType): t is (typeof API_JOB_TYPES)[number] => (API_JOB_TYPES as readonly string[]).includes(t)

export const AI_JOB_LABEL: Record<AiJobType, string> = {
  tts: 'Seslendirme',
  image: 'Görsel',
  avatar: 'Konuşan avatar',
  video: 'AI video',
  film: 'Film (sahne sahne)',
  ceviri: 'Video çevirisi',
  v2v: 'Videodan video',
  kalite: 'Kalite artırma',
  muzik: 'Şarkı / müzik',
  uzun: 'Uzun video (YouTube)',
  sunum: 'Spikerli haber',
  skec: 'Çizgi skeç',
  yazi: 'Yazıya dökme',
}

export const AI_STATUS_LABEL: Record<AiJobStatus, string> = {
  sirada: 'Sırada',
  calisiyor: 'Üretiliyor',
  bekliyor: 'Hak bekliyor',
  uretiliyor: 'Üretiliyor',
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
  musicStyle: 400,
  lyrics: 3000,
  /** şarkı süresi (sn) */
  musicMinSec: 10,
  musicMaxSec: 240,
  longTopic: 2000,
  longMinMinutes: 3,
  longMaxMinutes: 30,
  /** uzun videoda en çok bölüm parçası (her parça ~8–12 sn konuşma + bir görsel) */
  longSegments: 260,
  /** videodan video: kaynak videonun en çok işlenecek kısmı (sn) */
  v2vMaxSec: 10,
  /** kalite artırma: videoda en çok (sn) */
  upscaleMaxSec: 120,
}

/** Yükleme sınırı (parça parça yükleme; tek istek Vercel sınırı ~4,5 MB) */
export const UPLOAD_LIMITS = {
  maxBytes: 50 * 1024 * 1024,
  partBytes: 3 * 1024 * 1024,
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

/** Şarkı sözü dili (ACE-Step vocal_language) */
export const MUSIC_LANGS = { tr: 'Türkçe', en: 'İngilizce', de: 'Almanca', ar: 'Arapça', ru: 'Rusça', fr: 'Fransızca', es: 'İspanyolca' } as const
export type MusicLang = keyof typeof MUSIC_LANGS

/** Videodan video: değişim gücü (düşük = özgün videoya yakın) */
export const V2V_STRENGTH = { hafif: 0.45, orta: 0.65, guclu: 0.85 } as const
export type V2vStrength = keyof typeof V2V_STRENGTH

/** Uzun video planı: bölümler ve parçalar (seslendirme Türkçe, görsel tarifi İngilizce) */
export type LongSegment = { narration: string; prompt: string; /** stok arşivinde aranacak İngilizce sözcükler */ search?: string; /** sentez için okunuş (sitede üretilir, kaydedilmez) */ spoken?: string }
export type LongChapter = { title: string; segments: LongSegment[] }
export type LongPlan = { title: string; description: string; thumbnail: string; chapters: LongChapter[] }

/** Film sahnesi: görüntü tarifi (İngilizce, model için) + seslendirme (hedef dilde). */
export type FilmScene = { prompt: string; narration: string; /** sentez için okunuş (sitede üretilir, kaydedilmez) */ spoken?: string }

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

export const MUSIC_KINDS = { muzik: { label: 'Müzik' }, jingle: { label: 'Jingle' }, efekt: { label: 'Ses efekti' } } as const
export type MusicKind = keyof typeof MUSIC_KINDS
/** Jingle ve efekt kısadır; süre türe göre sınırlanır. */
export const MUSIC_SPAN: Record<MusicKind, [min: number, max: number, first: number]> = { muzik: [10, 240, 60], jingle: [10, 30, 10], efekt: [1, 22, 4] }

export interface AiJobInput {
  /** Kullanıcının açtığı kiralık ekran kartında üretilir; başka yere geçilmez. */
  place?: 'kart'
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
  /** ceviri / v2v / kalite: yüklenen dosya (ai-studio/uploads/… ya da önceki bir iş çıktısı ai-studio/out/…) */
  sourcePath?: string | null
  /** v2v: değişim gücü */
  strength?: V2vStrength
  /** kalite: büyütme (video yalnız 2×) */
  scale?: 2 | 4
  /** kalite: video karelerini 2× (daha akıcı) */
  smooth?: boolean
  /** muzik: şarkı sözü ([verse] / [chorus] etiketli); boşsa enstrümantal */
  lyrics?: string
  /** muzik: süre (sn) */
  duration?: number
  /** muzik: söz dili */
  musicLang?: MusicLang
  /** muzik: şarkı / fon müziği, kısa jingle ya da ses efekti */
  musicKind?: MusicKind
  /** uzun: görsel önce ücretsiz stok arşivinde aranır, bulunamazsa üretilir */
  archive?: boolean
  /** Kullanıcının bu iş için onayladığı ücretli servis, model ve azami toplam tutar. Yoksa iş yalnız ücretsiz servisle üretilir. */
  paid?: { provider: string; model: string; maxUsd: number }
  /** Kullanıcının bu iş için seçtiği ücretsiz servis. Boşsa sistem seçer; seçiliyse başka servise geçilmez. */
  provider?: string
  /** Kullanıcının bu iş için seçtiği okuma sesi (Google adı ya da API Merkezi sesi). Boşsa Seslendirme ayarlarındaki genel ses okur. */
  speechVoice?: string
  /** uzun: hedef süre (dk) */
  minutes?: number
  /** uzun: AI bölüm planı */
  longPlan?: LongPlan
  /** uzun: görsel tarzı */
  look?: 'gercekci' | 'illustrasyon'
  /** sunum: cümle cümle plan (düzen + görsel); newsId varsa haberin fotoğrafları kullanılır */
  sunumPlan?: SunumPlan
  /** skec: karakterler (2–3) */
  cast?: SkecCast[]
  /** skec: replikler */
  skecPlan?: SkecPlan
  /** skec: üstte başlık kutusu */
  showTitle?: boolean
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
  /** Editörün verdiği ad (listede iş türünün yanında görünür) */
  title?: string | null
  /** 'api': ücretsiz API motoru, 'card': kiralık ekran kartı; yoksa GPU sunucusu. */
  engine?: 'api' | 'card'
  /** engine 'card': işi üretecek kiralık kart */
  card?: import('./cardRules').CardKind
  /** Kiralık kartta üretilen işin kaynağı (API işlerinde `api.made`) */
  made?: { provider: string; model: string; license: string }
  /** Motorun iç durumu; istemciye gönderilmez. */
  api?: AiJobApiState | null
}

export interface AiJobApiState {
  /** Bu andan önce ele alınmaz. */
  nextAt: number
  lockUntil: number
  /** Kaç kez üretim istendi (defterde çift kayıt olmasın). */
  tries: number
  fails: number
  /** İstek gönderildi, sonucu henüz yazılmadı. */
  starting: boolean
  /** Ücretli işte bugüne kadar ayrılan tutar (USD) */
  spent?: number
  /** Çıktıyı üreten servis; müzik deposuna ve kayda geçer. */
  made?: { provider: string; model: string; license: string }
  /** Kullanılan stok fotoğrafların atıfları; açıklama dosyasına yazılır. */
  credits?: string[]
  /** Sağlayıcıda süren video işi */
  task: import('@/lib/apiCenter/media').MediaTask | null
  /** İngilizceye çevrilmiş tarif */
  prompt: string | null
  /** Çok parçalı işlerde parça başına ilerleme (parts.ts) */
  parts?: import('./parts').PartState[]
  /** Ara dosyaların klasörü; yeniden denemede önceki işinki devralınır. */
  work?: string
  /** İşin sesi: hak bitince geçilen yedek, videonun sonuna kadar aynı kalır. */
  voice?: string | null
  voiceTurns?: number
  /** Hazır görsellerin anahtarları */
  images?: string[]
  /** Çeviride okunan cümle sayısı; yazıya dökülmeden önce boş */
  lines?: number
}

/** İş adı: tek satır, en çok 80 karakter; boşsa null. */
export function cleanJobTitle(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const t = v.replace(/\s+/g, ' ').trim().slice(0, 80)
  return t || null
}

/** Silinince dosyası korunacak çıktı yolları: hazır avatar portreleri. */
export const PROTECTED_OUTPUT_PATHS: ReadonlySet<string> = new Set<string>(
  AVATAR_PRESETS.flatMap((p): string[] => (typeof p.path === 'string' ? [p.path] : [])),
)

/** Kütüphane kategorileri (soldaki liste): iş türlerini kullanıcının aradığı biçimde gruplar. */
export const AI_LIBRARY_CATS = [
  { id: 'video', label: 'Videolar', types: ['video', 'v2v', 'film', 'uzun', 'ceviri'] },
  { id: 'sunum', label: 'Spikerli haber ve skeç', types: ['sunum', 'skec'] },
  { id: 'avatar', label: 'Konuşan avatar', types: ['avatar'] },
  { id: 'gorsel', label: 'Görseller', types: ['image'] },
  { id: 'ses', label: 'Seslendirme', types: ['tts', 'yazi'] },
  { id: 'muzik', label: 'Şarkı / müzik', types: ['muzik'] },
  { id: 'kalite', label: 'Kalite artırma', types: ['kalite'] },
] as const satisfies ReadonlyArray<{ id: string; label: string; types: readonly AiJobType[] }>
export type AiLibraryCat = (typeof AI_LIBRARY_CATS)[number]['id']
export function libraryCatOf(type: AiJobType): AiLibraryCat {
  return (AI_LIBRARY_CATS.find((c) => (c.types as readonly AiJobType[]).includes(type))?.id ?? 'video') as AiLibraryCat
}

export type AiJobSort = 'yeni' | 'eski' | 'tur' | 'durum' | 'gpu'
export const AI_JOB_SORTS: Array<{ id: AiJobSort; label: string }> = [
  { id: 'yeni', label: 'En yeni' },
  { id: 'eski', label: 'En eski' },
  { id: 'tur', label: 'Türe göre' },
  { id: 'durum', label: 'Duruma göre' },
  { id: 'gpu', label: 'GPU süresi' },
]
const STATUS_RANK: Record<AiJobStatus, number> = { calisiyor: 0, uretiliyor: 0, sirada: 1, bekliyor: 1, hata: 2, hazir: 3, iptal: 4 }

/** Liste: filtre (durum / tür / arama) + sıralama. Saf fonksiyon (test edilebilir). */
export function sortFilterJobs<T extends Pick<AiJob, 'type' | 'status' | 'createdAt' | 'gpuSeconds' | 'input'> & { title?: string | null }>(
  jobs: T[],
  o: { sort: AiJobSort; status?: AiJobStatus | 'tum'; type?: AiJobType | 'tum'; cat?: AiLibraryCat | 'tum'; q?: string },
): T[] {
  const q = (o.q ?? '').trim().toLocaleLowerCase('tr-TR')
  const out = jobs.filter(
    (j) =>
      (!o.status || o.status === 'tum' || (o.status === 'calisiyor' ? isRunningJob(j.status) : o.status === 'sirada' ? isQueuedJob(j.status) : j.status === o.status)) &&
      (!o.type || o.type === 'tum' || j.type === o.type) &&
      (!o.cat || o.cat === 'tum' || libraryCatOf(j.type) === o.cat) &&
      (!q || `${j.title ?? ''} ${j.input.text}`.toLocaleLowerCase('tr-TR').includes(q)),
  )
  const byNew = (a: T, b: T) => b.createdAt - a.createdAt
  const cmp: Record<AiJobSort, (a: T, b: T) => number> = {
    yeni: byNew,
    eski: (a, b) => a.createdAt - b.createdAt,
    tur: (a, b) => AI_JOB_LABEL[a.type].localeCompare(AI_JOB_LABEL[b.type], 'tr') || byNew(a, b),
    durum: (a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || byNew(a, b),
    gpu: (a, b) => (b.gpuSeconds ?? -1) - (a.gpuSeconds ?? -1) || byNew(a, b),
  }
  return [...out].sort(cmp[o.sort])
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

/** Yüklenen ya da üretilmiş medya yolu (yalnız kendi klasörlerimiz). */
export function isAllowedMediaPath(v: unknown): v is string {
  return (
    typeof v === 'string' &&
    v.length <= 200 &&
    /^ai-studio\/(uploads|out)\/[A-Za-z0-9._\-/]+\.(mp4|mov|webm|png|jpe?g|webp)$/.test(v) &&
    !v.includes('..')
  )
}
/** Yazıya dökülecek kayıt: video ya da ses. */
export function isAllowedRecordPath(v: unknown): v is string {
  return typeof v === 'string' && v.length <= 200 && /^ai-studio\/(uploads|out)\/[A-Za-z0-9._\-/]+\.(mp4|mov|webm|mp3|wav|m4a|ogg)$/.test(v) && !v.includes('..')
}
/** Bu türlerde konuşma Türkçedir; okuma sesi iş başına seçilebilir. */
export const SPEECH_VOICE_TYPES: readonly AiJobType[] = ['tts', 'avatar', 'film', 'uzun', 'sunum']
export const isSpeechVoice = (v: unknown): v is string => typeof v === 'string' && (/^tr-TR-[A-Za-z0-9-]{2,60}$/.test(v) || parseApiVoice(v) !== null)
export const isVideoPath = (p: string) => /\.(mp4|mov|webm)$/i.test(p)

/** Uzun video planını doğrular (AI çıktısı ya da editörün düzelttiği). */
export function parseLongPlan(v: unknown): LongPlan | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const chapters: LongChapter[] = []
  let total = 0
  for (const c of Array.isArray(o.chapters) ? o.chapters : []) {
    if (!c || typeof c !== 'object') continue
    const segs: LongSegment[] = []
    for (const x of Array.isArray((c as Record<string, unknown>).segments) ? ((c as Record<string, unknown>).segments as unknown[]) : []) {
      if (!x || typeof x !== 'object' || total >= AI_LIMITS.longSegments) continue
      const narration = tidyScriptPunctuation(clean((x as Record<string, unknown>).narration, 500))
      const prompt = clean((x as Record<string, unknown>).prompt, 500)
      if (narration.length >= 2 && prompt.length >= 3) {
        const search = clean((x as Record<string, unknown>).search, 60)
        segs.push({ narration, prompt, ...(search.length >= 3 ? { search } : {}) })
        total++
      }
    }
    if (segs.length) chapters.push({ title: clean((c as Record<string, unknown>).title, 120) || `Bölüm ${chapters.length + 1}`, segments: segs })
  }
  if (!chapters.length) return null
  return {
    title: clean(o.title, 120) || chapters[0].title,
    description: typeof o.description === 'string' ? o.description.trim().slice(0, 3000) : '',
    thumbnail: clean(o.thumbnail, 500),
    chapters,
  }
}

export const longPlanSegments = (p: LongPlan | undefined) => (p ? p.chapters.reduce((n, c) => n + c.segments.length, 0) : 0)
export const longPlanChars = (p: LongPlan | undefined) =>
  p ? p.chapters.reduce((n, c) => n + c.segments.reduce((m, s) => m + s.narration.length, 0), 0) : 0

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
    const narration = tidyScriptPunctuation(clean((x as Record<string, unknown>).narration, 400))
    if (prompt.length >= 3) out.push({ prompt, narration })
    if (out.length >= AI_LIMITS.filmScenes) break
  }
  return out.length ? out : null
}

export function parseJobRequest(body: Record<string, unknown>): ParsedJob {
  const r = parseJob(body)
  if (!r.ok) return r
  if (body.speechVoice != null && body.speechVoice !== '' && SPEECH_VOICE_TYPES.includes(r.type)) {
    if (!isSpeechVoice(body.speechVoice)) return { ok: false, error: 'Geçersiz okuma sesi' }
    r.input.speechVoice = body.speechVoice
  }
  if (body.place === 'kart') {
    if (body.paid) return { ok: false, error: 'Ekran kartı ile ücretli servis birlikte seçilemez' }
    return { ...r, input: { ...r.input, place: 'kart' } }
  }
  if (body.paid === undefined || body.paid === null) {
    if (body.provider == null || body.provider === '') return r
    if (typeof body.provider !== 'string' || !/^[a-z0-9-]{2,64}$/.test(body.provider)) return { ok: false, error: 'Geçersiz servis seçimi' }
    return { ...r, input: { ...r.input, provider: body.provider } }
  }
  const p = body.paid as Record<string, unknown>
  const maxUsd = Number(p.maxUsd)
  const valid = typeof p.provider === 'string' && /^[a-z0-9-]{2,64}$/.test(p.provider) && typeof p.model === 'string' && /^[\w.:/@-]{1,160}$/.test(p.model) && Number.isFinite(maxUsd) && maxUsd >= 0 && maxUsd <= 1000
  if (!valid) return { ok: false, error: 'Ücretli servis seçimi geçersiz' }
  return { ...r, input: { ...r.input, paid: { provider: p.provider as string, model: p.model as string, maxUsd } } }
}

function parseJob(body: Record<string, unknown>): ParsedJob {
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
  if (type === 'v2v') {
    const text = clean(body.text, AI_LIMITS.videoPrompt)
    if (text.length < 3) return { ok: false, error: 'Yeni görünümün tarifini yazın' }
    if (!isAllowedMediaPath(body.sourcePath) || !isVideoPath(body.sourcePath)) return { ok: false, error: 'Kaynak videoyu yükleyin' }
    const strength: V2vStrength = typeof body.strength === 'string' && body.strength in V2V_STRENGTH ? (body.strength as V2vStrength) : 'orta'
    return { ok: true, type, input: { text, sourcePath: body.sourcePath, strength, videoSize: videoSize(body.videoSize) } }
  }
  if (type === 'kalite') {
    if (!isAllowedMediaPath(body.sourcePath)) return { ok: false, error: 'Kalitesi artırılacak görseli ya da videoyu yükleyin' }
    const video = isVideoPath(body.sourcePath)
    const scale = !video && Number(body.scale) === 4 ? 4 : 2
    return {
      ok: true,
      type,
      input: { text: `${video ? 'Video' : 'Görsel'} kalite artırma ${scale}×${video && body.smooth === true ? ' + akıcılık' : ''}`, sourcePath: body.sourcePath, scale, smooth: video && body.smooth === true },
    }
  }
  if (type === 'muzik') {
    const text = clean(body.text, AI_LIMITS.musicStyle)
    if (text.length < 3) return { ok: false, error: 'Müziğin tarzını yazın (ör: duygusal Türkçe pop, piyano, kadın vokal)' }
    const lyrics = typeof body.lyrics === 'string' ? body.lyrics.replace(/\r/g, '').trim().slice(0, AI_LIMITS.lyrics) : ''
    const d = Number(body.duration)
    const musicKind: MusicKind = typeof body.musicKind === 'string' && body.musicKind in MUSIC_KINDS ? (body.musicKind as MusicKind) : 'muzik'
    const [min, max, first] = MUSIC_SPAN[musicKind]
    const duration = Number.isFinite(d) && body.duration !== undefined ? Math.min(max, Math.max(min, Math.round(d))) : first
    const musicLang: MusicLang = typeof body.musicLang === 'string' && body.musicLang in MUSIC_LANGS ? (body.musicLang as MusicLang) : 'tr'
    return { ok: true, type, input: { text, lyrics: musicKind === 'muzik' ? lyrics : '', duration, musicLang, ...(musicKind === 'muzik' ? {} : { musicKind }) } }
  }
  if (type === 'uzun') {
    const text = clean(body.text, AI_LIMITS.longTopic)
    if (text.length < 10) return { ok: false, error: 'Videonun konusunu yazın' }
    const m = Number(body.minutes)
    const minutes = Number.isFinite(m) ? Math.min(AI_LIMITS.longMaxMinutes, Math.max(AI_LIMITS.longMinMinutes, Math.round(m))) : 8
    const v = parseVoiceId(body.voiceId)
    if (v === false) return { ok: false, error: 'Geçersiz ses' }
    const longPlan = parseLongPlan(body.longPlan)
    return { ok: true, type, input: { text, minutes, voiceId: v, look: body.look === 'illustrasyon' ? 'illustrasyon' : 'gercekci', videoSize: 'yatay', ...(body.archive === true ? { archive: true } : {}), ...(longPlan ? { longPlan } : {}) } }
  }
  if (type === 'sunum') {
    const text = clean(body.text, PRESENTATION_LIMITS.sunumTopic)
    const newsId = typeof body.newsId === 'string' && isNewsId(body.newsId) ? body.newsId : null
    if (!newsId && text.length < 10) return { ok: false, error: 'Bir haber seçin ya da sunulacak haberi yazın' }
    const pr = parsePresenter(body)
    if (!pr.ok) return pr
    const n = Number(body.photoCount)
    const sunumPlan = parseSunumPlan(body.sunumPlan, Number.isFinite(n) ? n : PRESENTATION_LIMITS.sunumPhotos)
    return { ok: true, type, input: { text: text || 'Haber', ...pr.input, videoSize: 'dikey', ...(newsId ? { newsId } : {}), ...(sunumPlan ? { sunumPlan } : {}) } }
  }
  if (type === 'skec') {
    const text = clean(body.text, PRESENTATION_LIMITS.skecIdea)
    if (text.length < 10) return { ok: false, error: 'Skeçin fikrini yazın' }
    const cast = parseCast(body.cast)
    if (!cast) return { ok: false, error: 'En az 2 karakter seçin' }
    const skecPlan = parseSkecPlan(body.skecPlan, cast.length)
    return { ok: true, type, input: { text, cast, showTitle: body.showTitle !== false, videoSize: 'dikey', ...(skecPlan ? { skecPlan } : {}) } }
  }
  if (type === 'yazi') {
    if (!isAllowedRecordPath(body.sourcePath)) return { ok: false, error: 'Yazıya dökülecek kaydı yükleyin' }
    return { ok: true, type, input: { text: clean(body.text, 80) || 'Yazıya dökme', sourcePath: body.sourcePath } }
  }
  if (type === 'ceviri') {
    const id = typeof body.videoItemId === 'string' && /^[A-Za-z0-9_-]{4,64}$/.test(body.videoItemId) ? body.videoItemId : null
    const up = isAllowedMediaPath(body.sourcePath) && isVideoPath(body.sourcePath) ? body.sourcePath : null
    if (!id && !up) return { ok: false, error: 'Kütüphaneden bir video seçin ya da video yükleyin' }
    const lang = typeof body.lang === 'string' && body.lang in TRANSLATE_LANGS ? (body.lang as TranslateLang) : null
    if (!lang) return { ok: false, error: 'Hedef dili seçin' }
    const v = parseVoiceId(body.voiceId)
    if (v === false) return { ok: false, error: 'Geçersiz ses' }
    const ownVoice = body.ownVoice === true
    if (ownVoice && body.consent !== true) return { ok: false, error: 'Konuşmacının sesini kullanmak için izin beyanını işaretleyin' }
    return {
      ok: true,
      type,
      input: { text: `${TRANSLATE_LANGS[lang]} çeviri`, ...(up ? { sourcePath: up } : { videoItemId: id! }), lang, voiceId: ownVoice ? null : v, ownVoice },
    }
  }
  // avatar
  const text = clean(body.text, AI_LIMITS.avatarText)
  if (text.length < 2) return { ok: false, error: 'Avatarın okuyacağı metni yazın' }
  const pr = parsePresenter(body)
  if (!pr.ok) return pr
  return { ok: true, type: 'avatar', input: { text, ...pr.input, quality: 'hizli' } }
}

/** Avatar / spiker: portre (yüklenen ya da Karakter Stüdyosu) veya hazır galeri avatarı + sahne tarifi + ses. */
function parsePresenter(body: Record<string, unknown>): { ok: true; input: Pick<AiJobInput, 'imagePath' | 'presetId' | 'prompt' | 'voiceId'> } | { ok: false; error: string } {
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
  return { ok: true, input: { imagePath, presetId, prompt, voiceId: v } }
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
  if (type === 'yazi') return 60
  if (type === 'v2v') return 150 + 2 * 25 * 8
  if (type === 'kalite') return 90
  if (type === 'muzik') return 120 + (input.duration ?? 60) * 0.6
  if (type === 'sunum') {
    // avatar (spiker görünen konuşma, sn başı ~70 sn) + model yükleme + görseller + birleştirme
    const chars = sunumChars(input.sunumPlan) || 700
    const pres = sunumPresenterChars(input.sunumPlan) || chars * 0.55
    const speech = Math.max(3, pres / 14)
    const beats = input.sunumPlan?.beats.length ?? 7
    return 240 + Math.ceil((speech * 25) / 72) * 70 + beats * 12 + (chars / 14) * 3
  }
  if (type === 'skec') {
    const chars = skecChars(input.skecPlan) || 500
    return 90 + skecSpriteCount(input.skecPlan, input.cast?.length ?? 2) * 6 + (chars / 14) * 3.5
  }
  if (type === 'uzun') {
    const segs = longPlanSegments(input.longPlan) || Math.round(((input.minutes ?? 8) * 60) / 10)
    return 240 + segs * 14
  }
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
