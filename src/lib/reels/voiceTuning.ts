/**
 * KATEGORİ SES AYARLARI (18 Ara 2026) — Seslendirme Stüdyosu › Kategori sesleri.
 *
 * Her kategoriye sesin yanında: konuşma hızı, ton (perde), ses düzeyi, hoparlör profili ve tonlama.
 * Google TTS audioConfig: speakingRate, pitch (yarım ton), volumeGainDb, effectsProfileId.
 * Chirp 3 HD ve Studio sesleri perdeyi desteklemez: perde bu seslere gönderilmez.
 * Saf modül (I/O yok); hem sunucu hem tarayıcı kullanır.
 */

export type VoiceProfile = 'handset' | 'headphone' | 'small' | 'medium' | 'large'
export type VoiceMood = 'lively' | 'calm'
export type VoiceTuning = { rate?: number; pitch?: number; volume?: number; profile?: VoiceProfile; mood?: VoiceMood }

export const TUNING_LIMITS = {
  rate: { min: 0.75, max: 1.5, step: 0.05 },
  pitch: { min: -6, max: 6, step: 0.5 },
  volume: { min: -6, max: 6, step: 1 },
} as const

export const PROFILE_OPTIONS: ReadonlyArray<{ id: VoiceProfile; label: string; google: string }> = [
  { id: 'handset', label: 'Telefon hoparlörü', google: 'handset-class-device' },
  { id: 'headphone', label: 'Kulaklık', google: 'headphone-class-device' },
  { id: 'small', label: 'Küçük hoparlör', google: 'small-bluetooth-speaker-class-device' },
  { id: 'medium', label: 'Ev hoparlörü', google: 'medium-bluetooth-speaker-class-device' },
  { id: 'large', label: 'Büyük hoparlör / TV', google: 'large-home-entertainment-class-device' },
]
export const MOOD_OPTIONS: ReadonlyArray<{ id: VoiceMood; label: string }> = [
  { id: 'lively', label: 'Canlı' },
  { id: 'calm', label: 'Sakin' },
]

const num = (v: unknown, lim: { min: number; max: number; step: number }): number | undefined => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN
  if (!Number.isFinite(n)) return undefined
  const r = Math.round(Math.min(lim.max, Math.max(lim.min, n)) / lim.step) * lim.step
  return Math.round(r * 100) / 100
}

/** Geçersiz alanlar düşer; varsayılana eşit alanlar saklanmaz (hız 1, perde 0, düzey 0). Boşsa null. */
export function parseVoiceTuning(raw: unknown): VoiceTuning | null {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const out: VoiceTuning = {}
  const rate = num(r.rate, TUNING_LIMITS.rate)
  if (rate != null && rate !== 1) out.rate = rate
  const pitch = num(r.pitch, TUNING_LIMITS.pitch)
  if (pitch) out.pitch = pitch
  const volume = num(r.volume, TUNING_LIMITS.volume)
  if (volume) out.volume = volume
  if (PROFILE_OPTIONS.some((p) => p.id === r.profile)) out.profile = r.profile as VoiceProfile
  if (r.mood === 'lively' || r.mood === 'calm') out.mood = r.mood
  return Object.keys(out).length ? out : null
}

export function parseVoiceTuningMap(raw: unknown): Record<string, VoiceTuning> {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const out: Record<string, VoiceTuning> = {}
  for (const [k, v] of Object.entries(r).slice(0, 300)) {
    if (!/^[a-z0-9-]{2,40}$/.test(k)) continue
    const t = parseVoiceTuning(v)
    if (t) out[k] = t
  }
  return out
}

/** Ses perdeyi destekliyor mu (Chirp 3 HD ve Studio desteklemez). */
export const supportsPitch = (voice: string) => /^[a-z]{2}-[A-Z]{2}-(Standard|Wavenet|Neural2)-/.test(voice)

/** Google audioConfig'e eklenecek alanlar (hız ayrıca gelir). */
export function tuningAudioConfig(t: VoiceTuning | null | undefined, voice: string): { pitch?: number; volumeGainDb?: number; effectsProfileId?: string[] } {
  if (!t) return {}
  const profile = PROFILE_OPTIONS.find((p) => p.id === t.profile)?.google
  return {
    ...(t.pitch && supportsPitch(voice) ? { pitch: t.pitch } : {}),
    ...(t.volume ? { volumeGainDb: t.volume } : {}),
    ...(profile ? { effectsProfileId: [profile] } : {}),
  }
}

/** Ekranda kısa özet: «Hız 1,10 · Ton +1 · Telefon hoparlörü». */
export function tuningSummary(t: VoiceTuning | null | undefined): string {
  if (!t) return ''
  const f = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })
  const s = (n: number) => `${n > 0 ? '+' : ''}${f(n)}`
  return [
    t.rate != null ? `Hız ${f(t.rate)}` : '',
    t.pitch ? `Ton ${s(t.pitch)}` : '',
    t.volume ? `Düzey ${s(t.volume)} dB` : '',
    t.profile ? PROFILE_OPTIONS.find((p) => p.id === t.profile)?.label ?? '' : '',
    t.mood ? (t.mood === 'calm' ? 'Sakin' : 'Canlı') : '',
  ].filter(Boolean).join(' · ')
}
