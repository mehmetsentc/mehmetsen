'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { getClientAuthToken } from '@/lib/firebase/auth'

export class ApiError extends Error {
  constructor(message: string, readonly code: string, readonly status: number, readonly details?: Record<string, unknown>) {
    super(message)
  }
}

/** Yeniden giriş penceresi (ReauthDialog) buraya bağlanır. */
let reauthHandler: (() => Promise<boolean>) | null = null
export const setReauthHandler = (h: typeof reauthHandler) => { reauthHandler = h }

async function once<T>(base: string, method: string, path: string, body: unknown): Promise<T> {
  const token = await getClientAuthToken()
  const res = await fetch(`${base}/${path}`, {
    method, cache: 'no-store', headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (res.ok) return data as T
  const details = data.details as Record<string, unknown> | undefined
  const fields = (details?.fields as Array<{ field: string; message: string }> | undefined)?.map((f) => `${f.field}: ${f.message}`).join(' · ')
  throw new ApiError([(data.error as string) || 'İşlem yapılamadı', fields].filter(Boolean).join(' — '), (data.code as string) || 'UNKNOWN', res.status, details)
}

export const makeApi = (base: string) => async function api<T = Record<string, unknown>>(method: 'GET' | 'POST' | 'PATCH' | 'PUT', path: string, body?: unknown): Promise<T> {
  try {
    return await once<T>(base, method, path, body)
  } catch (e) {
    // Sunucu yeniden giriş istedi: kullanıcı girişini yeniler, aynı istek bir kez daha gider.
    if (e instanceof ApiError && e.code === 'REAUTH_REQUIRED' && reauthHandler && (await reauthHandler())) return once<T>(base, method, path, body)
    throw e
  }
}
export const api = makeApi('/api/admin/api-center')
export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'İşlem yapılamadı')

/** Adresten gelen değer yalnız izinli listedeyse kabul edilir; değilse boş sayılır. */
export const oneOf = <T extends string>(list: readonly T[], raw: string | null | undefined): T | '' => (raw && (list as readonly string[]).includes(raw) ? (raw as T) : '')

/**
 * Bölümün adres çubuğundaki durumu (filtre, sekme, açık kayıt). `get` açılıştaki değeri okur;
 * `write` değişeni router.replace ile yazar (sayfa kaymaz, boş değer adresten silinir).
 * Bölüm başına bir kez çağrılır: yazmalar tek kopyadan geçer, birbirini ezmez.
 */
export function useUrlParams() {
  const router = useRouter()
  const pathname = usePathname()
  const search = useSearchParams()
  const ref = useRef<URLSearchParams | null>(null)
  if (ref.current === null) ref.current = new URLSearchParams(search.toString())
  const get = useCallback((key: string) => ref.current!.get(key), [])
  const write = useCallback((patch: Record<string, string | null | undefined>) => {
    const params = ref.current!
    let changed = false
    for (const [key, value] of Object.entries(patch)) {
      const next = value || null
      if ((params.get(key) ?? null) === next) continue
      changed = true
      if (next) params.set(key, next)
      else params.delete(key)
    }
    if (!changed) return
    const qs = params.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }, [router, pathname])
  return { get, write }
}

type Call = <T>(method: 'GET', path: string) => Promise<T>
export const useApi = <T,>(path: string | null) => useApiWith<T>(api, path)
export function useApiWith<T>(call: Call, path: string | null) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const seq = useRef(0)
  const reload = useCallback(async () => {
    if (!path) return
    const n = ++seq.current
    setLoading(true)
    try {
      const d = await call<T>('GET', path)
      if (n === seq.current) { setData(d); setError(null) }
    } catch (e) {
      if (n === seq.current) setError(errorText(e))
    } finally {
      if (n === seq.current) setLoading(false)
    }
  }, [call, path])
  useEffect(() => { void reload() }, [reload])
  return { data, error, loading, reload }
}

// ── Biçimleme ─────────────────────────────────────────────────────────────
export type Measured = { value: number | null; state: string; at?: string | null }
export const num = (n: number, max = 2) => n.toLocaleString('tr-TR', { maximumFractionDigits: max })
export const date = (s: string | null | undefined) => (s ? new Date(s).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—')

const LABELS: Record<string, string> = {
  PRICE_CHANGED: 'Fiyat değişti', PRIVACY_RESTRICTED: 'Veri gizliliği izin vermiyor', NO_FREE_SERVICE: 'Ücretsiz servis yok', CATALOG: 'Bağlı değil', PAGE: 'sayfa',
  FREE_OFFER_CHANGED: 'Ücretsiz teklif değişti',
  PROVIDER_DISABLED: 'Sağlayıcı kapalı', ACCOUNT_DISABLED: 'Hesap kapalı', MODEL_INACTIVE: 'Model kapalı', MODEL_NOT_SUPPORTED_BY_ADAPTER: 'Model bu adaptörle çalışmıyor', LANGUAGE_UNSUPPORTED: 'Dil desteklenmiyor', INPUT_TOO_LONG: 'Metin çok uzun', INVALID_REQUEST: 'Geçersiz istek', BLOCKED_HOST: 'Adres engellendi',
  VOICE_UNAVAILABLE: 'İstenen ses yok', VOICE_UNKNOWN: 'Ses tanımlı değil', FALLBACK_OFF: 'Yedek kullanım kapalı', CONCURRENCY_LIMIT: 'Eşzamanlı istek sınırı dolu', QUOTA_EXPIRED: 'Kota süresi geçti', QUOTA_UNMEASURABLE: 'Tüketim önceden hesaplanamıyor', SPENDING_CAP_REQUIRED: 'Harcama sınırı tanımlı değil', SERVICE_SCOPE: 'Servisin yetkisi yok', PROVIDER_REQUIRED: 'Sağlayıcı belirtilmeli', PAY_AS_YOU_GO: 'Kullandıkça öde',
  GATEWAY_DISABLED: 'Gateway kapalı', METERING_DISABLED: 'Ölçüm kapalı', IDEMPOTENCY_CONFLICT: 'Aynı anahtarla farklı istek', NOT_FOUND: 'Bulunamadı', PAYLOAD_TOO_LARGE: 'İstek çok büyük', VAULT_NOT_CONFIGURED: 'Kasa kapalı', VAULT_MISCONFIGURED: 'Kasa ayarı hatalı', VAULT_UNREADABLE: 'Kasa kaydı açılamadı',
  UNKNOWN: 'Bilinmiyor', NOT_MEASURED: 'Ölçülmedi', MEASURED: 'Ölçüldü', MANUAL: 'Elle girildi', STALE: 'Eski veri', ESTIMATED: 'Tahmini', PROVIDER_CONFIRMED: 'Sağlayıcı doğruladı', LOCAL_MEASURED: 'Yerel sayaç',
  ADAPTER_REQUIRED: 'Adaptör gerekli', READY: 'Adaptör hazır', VERIFIED: 'Doğrulandı', FREE: 'Ücretsiz', FREE_QUOTA: 'Ücretsiz kota', CREDIT: 'Hediye kredi', PAID: 'Ücretli',
  FREE_TRIAL: 'Deneme', FREEMIUM: 'Freemium', PROMOTIONAL_CREDIT: 'Promosyon kredisi', PAYG: 'Kullandıkça öde', MONTHLY: 'Aylık', ANNUAL: 'Yıllık', ENTERPRISE: 'Kurumsal',
  ALLOWED: 'Ticari kullanım var', NOT_ALLOWED: 'Ticari kullanım yok', INHERIT: 'Hesaptan', HARD_STOP: 'Kota bitince durur', BILLED: 'Aşım ücretli', production: 'Üretim', preview: 'Önizleme', development: 'Geliştirme', test: 'Test',
  PENDING: 'Bekliyor', ACTIVE: 'Etkin', INACTIVE: 'Pasif', INVALID: 'Geçersiz', REVOKED: 'İptal', STAGED: 'Hazırlanan', RETIRED: 'Emekli', SUSPENDED: 'Durduruldu', DEPRECATED: 'Kaldırılıyor',
  OK: 'Çalışıyor', NOT_CONFIGURED: 'Anahtar yok', NOT_SUITABLE: 'Bu iş türünü desteklemiyor', INVALID_CREDENTIAL: 'Anahtar geçersiz', UNAUTHORIZED: 'Yetkisiz', FORBIDDEN: 'Erişim reddedildi', QUOTA_EXHAUSTED: 'Kota bitti', RATE_LIMITED: 'Hız sınırı', TEMPORARILY_UNAVAILABLE: 'Geçici kesinti', TIMEOUT: 'Zaman aşımı',
  PROVIDER_ERROR: 'Sağlayıcı hatası', MODEL_UNAVAILABLE: 'Model yok', LICENSE_RESTRICTED: 'Lisans izin vermiyor', LICENSE_UNKNOWN: 'Lisans bilinmiyor', FREE_QUOTA_UNVERIFIED: 'Kota doğrulanmadı', FREE_QUOTA_UNDEFINED: 'Kota tanımsız', OVERAGE_UNKNOWN: 'Aşım davranışı bilinmiyor',
  PAID_FORBIDDEN: 'Ücretli kullanım kapalı', AUTOMATIC_USE_OFF: 'Otomatik kullanım kapalı', CIRCUIT_OPEN: 'Devre kesici açık', NO_ELIGIBLE_PROVIDER: 'Uygun sağlayıcı yok', PRICE_UNKNOWN: 'Fiyat bilinmiyor', HARD_CAP_REQUIRED: 'Sert sınır gerekli', VOICE_REQUIRED: 'Ses seçilmemiş', UNIT_UNKNOWN: 'Birim bilinmiyor',
  SUCCEEDED: 'Başarılı', FAILED: 'Hatalı', DENIED: 'Reddedildi', UNCERTAIN: 'Belirsiz', RESERVED: 'Sürüyor', CACHE_HIT: 'Önbellek', SUCCESS: 'Başarılı', OPEN: 'Açık', ACKNOWLEDGED: 'Görüldü', RESOLVED: 'Çözüldü',
  REQUEST: 'istek', CHARACTER: 'karakter', BYTE: 'bayt', USD: 'USD', EUR: 'EUR', TRY: 'TL', SECOND: 'Saniye', MINUTE: 'Dakika', HOUR: 'Saat', DAY: 'Gün', WEEK: 'Hafta', MONTH: 'Ay', YEAR: 'Yıl', ONE_TIME: 'Tek seferlik', ROLLING: 'Kayan pencere', SUBSCRIPTION: 'Abonelik dönemi', CUSTOM: 'Özel', CONCURRENT: 'Eşzamanlı',
  FREE_ONLY: 'Yalnız ücretsiz', FREE_FIRST_WITHIN_FREE_POOL: 'Ücretsiz havuzda en çok kalan', MANUAL_PROVIDER: 'Elle seçilen sağlayıcı', PRIORITY_ORDER: 'Öncelik sırası', QUALITY_OPTIMIZED_WITHIN_POLICY: 'Önce kalite', LATENCY_OPTIMIZED_WITHIN_POLICY: 'Önce hız', COST_OPTIMIZED_WITHIN_APPROVED_BUDGET: 'Onaylı bütçede en ucuz (ücretli)',
  VERCEL_WEB: 'Web', VERCEL_API: 'API', RAILWAY_MEDIA: 'Railway Medya', RAILWAY_TTS: 'Railway Ses', CRAWLER: 'Haber toplayıcı', AI_WORKER: 'AI işçisi', CLOUDFLARE_WORKER: 'Cloudflare Worker', GPU_WORKER: 'GPU işçisi', RUNPOD: 'RunPod', GPU_OTHER: 'Diğer GPU', LOCAL_DEV: 'Yerel geliştirme', DESKTOP: 'Masaüstü',
  NEURON: 'neuron', AUDIO_SECOND: 'ses saniyesi', AUDIO_MINUTE: 'ses dakikası', AUDIO_HOUR: 'ses saati', IMAGE: 'görsel', VIDEO_SECOND: 'video saniyesi', GPU_SECOND: 'GPU saniyesi', GPU_HOUR: 'GPU saati', STORAGE_BYTE: 'depolama baytı', TRANSFER_BYTE: 'aktarım baytı', PROVIDER_UNIT: 'sağlayıcı birimi', API_KEY: 'API anahtarı', NOT_SUPPORTED: 'Sağlayıcı sunmuyor', YES: 'Var', NO: 'Yok', LIMITED: 'Sınırlı',
  TRIAL: 'Deneme kredisi', PROMOTIONAL: 'Promosyon', PURCHASED: 'Satın alınan', ON: 'Açık', OFF: 'Kapalı', NONE: 'Yok', CARD_ON_FILE: 'Kart kayıtlı', MALE: 'Erkek', FEMALE: 'Kadın', INPUT_TOKEN: 'girdi token', OUTPUT_TOKEN: 'çıktı token',
  ACCOUNT: 'Hesap', PROVIDER: 'Sağlayıcı', MODEL: 'Model', POOL: 'Ortak havuz', SERVICE: 'Servis', PROJECT: 'Proje', WORKSPACE: 'Çalışma alanı',
}
export const L = (s: string | null | undefined) => (s ? (LABELS[s] ?? s) : '—')
export const unitLabel = (u: string) => (u === 'CREDIT' ? 'kredi' : L(u))
/** Ölçülmemiş değer asla 0 gibi yazılmaz. */
export const measured = (m: Measured | null | undefined, f: (n: number) => string = (n) => num(n)) => (!m || m.value === null ? L(m?.state ?? 'NOT_MEASURED') : f(m.value))
export const GOOD = new Set(['OK', 'VERIFIED', 'ACTIVE', 'SUCCEEDED', 'SUCCESS', 'ALLOWED', 'RESOLVED', 'PROVIDER_CONFIRMED', 'FREE', 'CACHE_HIT'])
export const BAD = new Set(['INVALID', 'INVALID_CREDENTIAL', 'REVOKED', 'FAILED', 'UNAUTHORIZED', 'FORBIDDEN', 'NOT_ALLOWED', 'QUOTA_EXHAUSTED', 'CRITICAL', 'PROVIDER_ERROR', 'DENIED'])
