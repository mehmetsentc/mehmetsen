/**
 * SES KLONLAMA — kendi GPU sunucumuzda (Trendyol-TTS / VoxCPM2) örnek kayıttan ses.
 * Saf tipler + doğrulama (sunucu ve tarayıcı ortak kullanır).
 *
 * Akış: örnek kayıt yüklenir (izin beyanı zorunlu) → «taslak» → Seslendirme Stüdyosu'nda test edilir
 * → editör dinleyip «onaylı» ya da «reddedildi» yapar. Yalnız onaylı sesler üretimde (AI Stüdyo) seçilebilir.
 */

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
  | { ok: true; name: string; gender: AiVoiceGender; samplePath: string; sampleText: string | null; owner: string }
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
  return { ok: true, name, gender, samplePath: body.samplePath, sampleText, owner }
}

export function testText(raw: unknown): string {
  return clean(raw, VOICE_LIMITS.testText) || DEFAULT_VOICE_TEST_TEXT
}
