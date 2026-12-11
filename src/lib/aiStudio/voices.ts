/**
 * SES KLONLAMA — kendi GPU sunucumuzda (Trendyol-TTS / VoxCPM2) örnek kayıttan ses.
 * Saf tipler + doğrulama (sunucu ve tarayıcı ortak kullanır).
 *
 * Akış: örnek kayıt yüklenir (izin beyanı zorunlu) → «taslak» → Seslendirme Stüdyosu'nda test edilir
 * → editör dinleyip «onaylı» ya da «reddedildi» yapar. Yalnız onaylı sesler üretimde (AI Stüdyo) seçilebilir.
 */

import { parseQualitySummary, type VoiceQualitySummary } from './voiceQuality'

export const AI_VOICE_STATUSES = ['taslak', 'onayli', 'reddedildi'] as const
export type AiVoiceStatus = (typeof AI_VOICE_STATUSES)[number]

export const AI_VOICE_STATUS_LABEL: Record<AiVoiceStatus, string> = {
  taslak: 'Test bekliyor',
  onayli: 'Onaylı',
  reddedildi: 'Reddedildi',
}

export type AiVoiceGender = 'kadin' | 'erkek'

export interface AiVoice {
  id: string
  name: string
  gender: AiVoiceGender
  status: AiVoiceStatus
  /** Storage yolu (ai-studio/voices/…) */
  samplePath: string
  /** Örnek kayıtta okunan metin (isteğe bağlı; verilirse benzerlik artar) */
  sampleText: string | null
  /** İzin beyanı: kim, ne zaman, kimin sesi */
  consent: { by: string; at: number; owner: string }
  createdBy: string
  createdAt: number
  updatedAt: number
  reviewedBy: string | null
  reviewedAt: number | null
  /** Son test işi (aiStudioJobs) */
  testJobId: string | null
  testText: string | null
  /** Tarayıcıda ölçülen kayıt kalitesi (eski kayıtlarda yok) */
  quality?: VoiceQualitySummary | null
  /** «Örneği değiştir» öncesi kayıt — «Önceki kayda dön» ile geri alınır */
  prev?: { samplePath: string; sampleText: string | null; quality: VoiceQualitySummary | null; status: AiVoiceStatus; testJobId: string | null; testText: string | null; at: number } | null
}

export const VOICE_LIMITS = {
  name: 40,
  owner: 80,
  sampleText: 600,
  testText: 300,
  /** parça parça yükleme (upload-part) — tek istek sınırı ~4,5 MB olduğundan dosya 3 MB'lık parçalarla gelir */
  sampleBytes: 50 * 1024 * 1024,
}

export const DEFAULT_VOICE_TEST_TEXT =
  "İyi akşamlar, NaHaber'e hoş geldiniz. Bugün gündemde öne çıkan gelişmeleri sizin için derledik."

export const isAiVoiceId = (v: unknown): v is string => typeof v === 'string' && /^vc[a-f0-9]{16}$/.test(v)

/** Örnek kayıt yolu: yalnız kendi yükleme klasörümüz. */
export function isAllowedSamplePath(v: unknown): v is string {
  return typeof v === 'string' && /^ai-studio\/voices\/[0-9]{10,14}-[a-f0-9]{8}\.(wav|mp3|ogg|webm|m4a)$/.test(v)
}

/** Dosya başından ses türü (uzantıya güvenilmez). */
export function sniffAudio(b: Uint8Array): { ext: 'wav' | 'mp3' | 'ogg' | 'webm' | 'm4a'; type: string } | null {
  const s = (i: number, n: number) => String.fromCharCode(...Array.from(b.subarray(i, i + n)))
  if (b.length < 12) return null
  if (s(0, 4) === 'RIFF' && s(8, 4) === 'WAVE') return { ext: 'wav', type: 'audio/wav' }
  if (s(0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return { ext: 'mp3', type: 'audio/mpeg' }
  if (s(0, 4) === 'OggS') return { ext: 'ogg', type: 'audio/ogg' }
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { ext: 'webm', type: 'audio/webm' }
  if (s(4, 4) === 'ftyp') return { ext: 'm4a', type: 'audio/mp4' }
  return null
}

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

export type ParsedVoiceCreate =
  | { ok: true; name: string; gender: AiVoiceGender; samplePath: string; sampleText: string | null; owner: string; quality: VoiceQualitySummary | null }
  | { ok: false; error: string }

export function parseVoiceCreate(body: Record<string, unknown>): ParsedVoiceCreate {
  const name = clean(body.name, VOICE_LIMITS.name)
  if (name.length < 2) return { ok: false, error: 'Sese bir ad verin' }
  const gender = body.gender === 'erkek' ? 'erkek' : body.gender === 'kadin' ? 'kadin' : null
  if (!gender) return { ok: false, error: 'Kadın / erkek seçin' }
  if (!isAllowedSamplePath(body.samplePath)) return { ok: false, error: 'Önce örnek kaydı yükleyin' }
  const owner = clean(body.owner, VOICE_LIMITS.owner)
  if (owner.length < 2) return { ok: false, error: 'Sesin sahibini yazın' }
  if (body.consent !== true) return { ok: false, error: 'İzin beyanını onaylayın' }
  const sampleText = clean(body.sampleText, VOICE_LIMITS.sampleText) || null
  return { ok: true, name, gender, samplePath: body.samplePath, sampleText, owner, quality: parseQualitySummary(body.quality) }
}

export type ParsedVoiceReplace =
  | { ok: true; samplePath: string; sampleText: string | null; quality: VoiceQualitySummary | null }
  | { ok: false; error: string }

/** «Örneği değiştir»: yeni kayıt (izin beyanı ilk eklemede alınmıştı; aynı kişinin sesi olmalı). */
export function parseVoiceReplace(body: Record<string, unknown>): ParsedVoiceReplace {
  if (!isAllowedSamplePath(body.samplePath)) return { ok: false, error: 'Önce yeni örnek kaydı yükleyin' }
  if (body.sameOwner !== true) return { ok: false, error: 'Yeni kaydın aynı kişiye ait olduğunu onaylayın' }
  return { ok: true, samplePath: body.samplePath, sampleText: clean(body.sampleText, VOICE_LIMITS.sampleText) || null, quality: parseQualitySummary(body.quality) }
}

/** GPU önbelleği ses kimliğine bağlı: örnek değişince kimlik de değişsin (worker eski örneği kullanmasın). */
export function workerVoiceId(id: string, samplePath: string): string {
  let h = 2166136261
  for (let i = 0; i < samplePath.length; i++) h = Math.imul(h ^ samplePath.charCodeAt(i), 16777619)
  return `${id}-${(h >>> 0).toString(16).padStart(8, '0')}`
}

// ───────── Anlaşılır hata nedenleri (HeyGen'in failure_reason sınıflarına karşılık) ─────────

export type VoiceErrorCode = 'INVALID_AUDIO' | 'INSUFFICIENT_AUDIO' | 'SAMPLE_MISSING' | 'GPU_MEMORY' | 'GPU_UNAVAILABLE' | 'TIMEOUT' | 'NETWORK' | 'INTERNAL_ERROR'

export interface VoiceErrorInfo {
  code: VoiceErrorCode
  title: string
  fix: string
}

const VOICE_ERRORS: { code: VoiceErrorCode; re: RegExp; title: string; fix: string }[] = [
  {
    code: 'SAMPLE_MISSING',
    re: /bulunamad|silinmi|reddedilmi|404|403|not ?found|forbidden/i,
    title: 'Örnek kayda ulaşılamadı',
    fix: 'Ses silinmiş ya da kayıt dosyası kaybolmuş olabilir. «Örneği değiştir» ile kaydı yeniden yükleyin.',
  },
  {
    code: 'INVALID_AUDIO',
    re: /ffmpeg|ffprobe|invalid data|codec|decod|soundfile|libsndfile|format not recognised|CalledProcessError|wav/i,
    title: 'Kayıt dosyası okunamadı',
    fix: 'Dosya bozuk ya da desteklenmeyen biçimde. WAV ya da MP3 olarak yeniden kaydedip «Örneği değiştir» ile yükleyin.',
  },
  {
    code: 'INSUFFICIENT_AUDIO',
    re: /too short|çok kısa|empty|boş ses|no speech|konuşma yok/i,
    title: 'Kayıtta yeterli konuşma yok',
    fix: 'En az 10–15 sn net konuşma içeren bir kayıt yükleyin.',
  },
  {
    code: 'GPU_MEMORY',
    re: /out of memory|CUDA|OOM|cublas|cudnn/i,
    title: 'GPU belleği yetmedi',
    fix: 'Geçici bir sorun. Test metnini kısaltıp yeniden deneyin; sürerse GPU’yu yeniden başlatın.',
  },
  {
    code: 'TIMEOUT',
    re: /zaman aşım|timed? ?out|timeout|deadline/i,
    title: 'İşlem zaman aşımına uğradı',
    fix: 'GPU yoğun ya da yeni açılıyor olabilir. Birkaç dakika sonra yeniden test edin.',
  },
  {
    code: 'NETWORK',
    re: /connection|HTTPSConnection|ECONNRESET|ENOTFOUND|socket|network|ağ hatası/i,
    title: 'Bağlantı hatası',
    fix: 'GPU sunucusu kayda ya da siteye ulaşamadı. Yeniden test edin.',
  },
  {
    code: 'GPU_UNAVAILABLE',
    re: /GPU|pod|runpod|kapal|açılamad/i,
    title: 'GPU sunucusu kullanılamıyor',
    fix: 'GPU kapalı ya da açılamadı. GPU durumunu kontrol edip yeniden deneyin.',
  },
]

export function classifyVoiceError(raw: string | null | undefined): VoiceErrorInfo {
  const msg = (raw ?? '').slice(0, 500)
  const hit = VOICE_ERRORS.find((e) => e.re.test(msg))
  if (hit) return { code: hit.code, title: hit.title, fix: hit.fix }
  return { code: 'INTERNAL_ERROR', title: 'Beklenmeyen hata', fix: 'Yeniden test edin. Sürerse kaydı değiştirip deneyin.' }
}

export function testText(raw: unknown): string {
  return clean(raw, VOICE_LIMITS.testText) || DEFAULT_VOICE_TEST_TEXT
}
