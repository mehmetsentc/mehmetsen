/**
 * API MERKEZİ SESLERİ (20 Ara 2026) — kategoriye atanabilen, Google dışı sağlayıcı sesleri.
 *
 * Ses adı: `api:<sağlayıcı>|<model>|<ses>`. Google adlarıyla (tr-TR-…) karışmaz; Google'a hiç gönderilmez.
 * Saf modül (tarayıcı + sunucu): anahtar, adres ya da sağlayıcı çağrısı içermez.
 */
const API_VOICE_RE = /^api:([a-z0-9][a-z0-9-]{1,62})\|([\p{L}\p{N}@._:/ -]{1,160})\|([\p{L}\p{N}@._:/ -]{1,200})$/u

export type ApiVoiceRef = { provider: string; model: string; voice: string }
export const apiVoiceName = (r: ApiVoiceRef) => `api:${r.provider}|${r.model}|${r.voice}`

export function parseApiVoice(v: unknown): ApiVoiceRef | null {
  const m = typeof v === 'string' ? API_VOICE_RE.exec(v) : null
  return m ? { provider: m[1]!, model: m[2]!, voice: m[3]! } : null
}

export type VoiceLicence = 'ALLOWED' | 'NOT_ALLOWED' | 'UNKNOWN'
export type ApiVoiceInfo = {
  name: string
  label: string
  provider: string
  providerName: string
  modelName: string
  gender: 'FEMALE' | 'MALE' | 'UNKNOWN'
  licence: VoiceLicence
  /** Konuşma hızı ayarını destekliyor mu */
  speed: boolean
  /** Haber videosunda okuyamıyorsa gerekçe kodu; null = hazır */
  blocked: string | null
}
export type ApiQuotaInfo = {
  name: string
  metric: string
  period: string
  limit: number
  /** null = ölçülemedi; ekranda «Bilinmiyor» yazılır, 0 yazılmaz */
  remaining: number | null
  resetsAt: string | null
  verified: boolean
}
export type ApiProviderInfo = { id: string; name: string; licence: VoiceLicence; blocked: string | null; voices: number; quotas: ApiQuotaInfo[] }
export type ApiVoicesResponse = { providers: ApiProviderInfo[]; voices: ApiVoiceInfo[] }

const REASON: Record<string, string> = {
  GATEWAY_DISABLED: 'Haber videolarında kullanım henüz açılmadı',
  METERING_DISABLED: 'Kullanım ölçümü kapalı',
  NOT_CONNECTED: 'Video sunucusu API Merkezi\'ne bağlı değil',
  ACCOUNT_DISABLED: 'Hesap kapalı',
  SERVICE_SCOPE: 'Bu sese haber videoları için izin verilmemiş',
  LICENSE_UNKNOWN: 'Kullanım izni belirsiz',
  LICENSE_RESTRICTED: 'Plan ticari kullanıma izin vermiyor',
  QUOTA_EXHAUSTED: 'Kota bitti',
  QUOTA_EXPIRED: 'Kotanın süresi doldu',
  RATE_LIMITED: 'Sağlayıcı şu an yoğun',
  FREE_QUOTA_UNVERIFIED: 'Kota doğrulanmadı',
  FREE_QUOTA_UNDEFINED: 'Kota tanımlı değil',
  OVERAGE_UNKNOWN: 'Kota bitince ücret alınıp alınmadığı bilinmiyor',
  PAID_FORBIDDEN: 'Ücretli kullanım kapalı',
  CIRCUIT_OPEN: 'Sağlayıcı geçici olarak durduruldu',
  INVALID_CREDENTIAL: 'Anahtar geçersiz',
  TIMEOUT: 'Sağlayıcı zamanında yanıt vermedi',
}
export const voiceReason = (code: string): string => REASON[code] ?? 'Şu an kullanılamıyor'
export const LICENCE_TEXT: Record<VoiceLicence, string> = { ALLOWED: 'Ticari kullanım açık', UNKNOWN: 'İzin belirsiz', NOT_ALLOWED: 'Ticari kullanım yok' }

const UNIT: Record<string, string> = { CHARACTER: 'karakter', REQUEST: 'istek', CREDIT: 'kredi', NEURON: 'neuron', AUDIO_SECOND: 'saniye ses', AUDIO_MINUTE: 'dakika ses', BYTE: 'bayt', USD: 'dolar', EUR: 'euro', TRY: 'lira' }
const PERIOD: Record<string, string> = { HOUR: 'saatlik', DAY: 'günlük', WEEK: 'haftalık', MONTH: 'aylık', SUBSCRIPTION: 'aylık', YEAR: 'yıllık', ONE_TIME: 'tek seferlik', ROLLING: 'dönemlik', CUSTOM: 'dönemlik' }
export const quotaUnit = (m: string) => UNIT[m] ?? 'birim'
export const quotaPeriod = (p: string) => PERIOD[p] ?? 'dönemlik'

/** Sonuç ekranları için kısa ad; ses listesi elde yokken sağlayıcı adıyla yetinir. */
export function apiVoiceFallbackLabel(v: string): string | null {
  const r = parseApiVoice(v)
  return r ? `${r.provider.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} sesi` : null
}
