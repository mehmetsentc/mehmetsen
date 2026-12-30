/** API Merkezi ortak sabitleri. Saf modül: istemci ve sunucu birlikte kullanır. */

export const ENVIRONMENTS = ['production', 'preview', 'development', 'test'] as const
export type ApiEnvironment = (typeof ENVIRONMENTS)[number]

export const AUTH_TYPES = [
  'API_KEY', 'BEARER', 'BASIC', 'CUSTOM_HEADER', 'OAUTH2', 'SERVICE_ACCOUNT', 'HMAC', 'ACCESS_KEY_SECRET', 'ADAPTER',
] as const
export const PLAN_TYPES = [
  'FREE', 'FREE_TRIAL', 'FREEMIUM', 'PROMOTIONAL_CREDIT', 'PAY_AS_YOU_GO', 'MONTHLY', 'ANNUAL', 'ENTERPRISE', 'UNKNOWN',
] as const
export const COMMERCIAL = ['ALLOWED', 'NOT_ALLOWED', 'UNKNOWN'] as const
export const MODEL_COMMERCIAL = ['INHERIT', ...COMMERCIAL] as const
export const OVERAGE = ['HARD_STOP', 'BILLED', 'UNKNOWN'] as const
export const FREE_STATUS = ['FREE', 'FREE_QUOTA', 'CREDIT', 'PAID', 'UNKNOWN'] as const
export const SOURCES = ['PROVIDER_CONFIRMED', 'LOCAL_MEASURED', 'ESTIMATED', 'MANUAL', 'UNKNOWN', 'STALE'] as const

export const METRICS = [
  'REQUEST', 'CHARACTER', 'BYTE', 'INPUT_TOKEN', 'OUTPUT_TOKEN', 'CREDIT', 'NEURON', 'AUDIO_SECOND', 'AUDIO_MINUTE',
  'AUDIO_HOUR', 'IMAGE', 'VIDEO_SECOND', 'GPU_SECOND', 'GPU_HOUR', 'STORAGE_BYTE', 'TRANSFER_BYTE', 'USD', 'EUR', 'TRY',
  'PROVIDER_UNIT',
] as const
export type Metric = (typeof METRICS)[number]
export const MONEY_METRICS: readonly string[] = ['USD', 'EUR', 'TRY']

export const PERIODS = [
  'SECOND', 'MINUTE', 'HOUR', 'DAY', 'WEEK', 'MONTH', 'YEAR', 'ONE_TIME', 'ROLLING', 'SUBSCRIPTION', 'CUSTOM', 'CONCURRENT',
] as const
export type Period = (typeof PERIODS)[number]
/** Hız sınırları: ücretsiz hakkı kanıtlamaz, yalnız temposunu sınırlar. */
export const RATE_PERIODS: readonly string[] = ['SECOND', 'MINUTE', 'CONCURRENT']

export const QUOTA_SCOPES = ['PROVIDER', 'ACCOUNT', 'WORKSPACE', 'PROJECT', 'API_KEY', 'MODEL', 'POOL', 'SERVICE'] as const

export const ROUTING_MODES = [
  'FREE_ONLY', 'FREE_FIRST_WITHIN_FREE_POOL', 'MANUAL_PROVIDER', 'PRIORITY_ORDER', 'QUALITY_OPTIMIZED_WITHIN_POLICY',
  'LATENCY_OPTIMIZED_WITHIN_POLICY', 'COST_OPTIMIZED_WITHIN_APPROVED_BUDGET',
] as const
export type RoutingMode = (typeof ROUTING_MODES)[number]

export const SERVICE_TYPES = [
  'VERCEL_WEB', 'VERCEL_API', 'RAILWAY_MEDIA', 'RAILWAY_TTS', 'CRAWLER', 'AI_WORKER', 'CLOUDFLARE_WORKER', 'GPU_WORKER',
  'RUNPOD', 'GPU_OTHER', 'LOCAL_DEV', 'DESKTOP', 'CUSTOM',
] as const

/** Gateway'in bildiği işlemler. Yeni işlem = yeni adaptör sözleşmesi; serbest URL yoktur. */
export const OPERATIONS = [
  'tts.synthesize', 'image-gen.generate', 'video-gen.generate', 'video-gen.avatar', 'music-gen.generate',
  'image-gen.upscale', 'video-processing.upscale', 'stt.transcribe', 'search.stock',
  'music-gen.sfx', 'llm.generate', 'ocr.document', 'search.web', 'search.extract', 'search.factcheck',
] as const
export type Operation = (typeof OPERATIONS)[number]
/** Görsel, video, müzik, stok, metin ve araştırma: yalnız NaHaber'in kendi stüdyosu kullanır, dışarıdan gateway çağrısı yoktur. */
export type MediaOperation = Exclude<Operation, 'tts.synthesize'>
export const isMediaOperation = (op: string): op is MediaOperation => op !== 'tts.synthesize' && (OPERATIONS as readonly string[]).includes(op)

/** Sağlayıcıdan dönen hataların güvenli karşılıkları (ham hata metni dışarı verilmez). */
export const UPSTREAM_ERRORS = [
  'INVALID_CREDENTIAL', 'UNAUTHORIZED', 'FORBIDDEN', 'QUOTA_EXHAUSTED', 'RATE_LIMITED', 'MODEL_UNAVAILABLE',
  'TEMPORARILY_UNAVAILABLE', 'PROVIDER_ERROR', 'LICENSE_RESTRICTED', 'INVALID_REQUEST', 'TIMEOUT', 'BLOCKED_HOST',
] as const
export type UpstreamError = (typeof UPSTREAM_ERRORS)[number]

export type AdapterState = 'ADAPTER_REQUIRED' | 'READY' | 'VERIFIED'

/** Ekrandaki her ölçüm bu zarfla döner; bilinmeyen değer asla 0 veya %100 gibi gösterilmez. */
export type MetricState = 'MEASURED' | 'PROVIDER_CONFIRMED' | 'ESTIMATED' | 'MANUAL' | 'STALE' | 'NOT_MEASURED' | 'UNKNOWN'
export type Measured<T = number> = { value: T | null; state: MetricState; at?: string | null }

export class ApiCenterError extends Error {
  constructor(
    public readonly code: string,
    public readonly httpStatus: number,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message)
    this.name = 'ApiCenterError'
  }
}
