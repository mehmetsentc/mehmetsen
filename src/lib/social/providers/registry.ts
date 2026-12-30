/**
 * Faz 03 — Provider Registry (tek kaynak, tarayıcıda da güvenli: sır, token, env adı yok).
 *
 * Yedi platform aynı sözleşmeyle tanımlanır. Bir yetenek ancak bugün çalışan bir
 * servise bağlıysa `available` olur; planlanan ya da platformun vermediği özellik
 * `planned` / `unsupported` olarak söylenir — arayüz bunu varmış gibi göstermez.
 * İş yapan kod burada değil, mevcut servislerdedir (adapters.ts bunlara bağlar).
 */
import type { SocialAccountPlatform, SocialConnectionMethod } from '../accounts/types'

export const PROVIDER_IDS = ['facebook', 'instagram', 'threads', 'whatsapp', 'tiktok', 'x', 'youtube'] as const
export type ProviderId = (typeof PROVIDER_IDS)[number]

export const PROVIDER_CAPABILITIES = [
  'oauth_start',
  'oauth_callback',
  'account_discovery',
  'account_selection',
  'token_exchange',
  'token_refresh',
  'token_health',
  'granted_permissions',
  'capabilities',
  'disconnect',
  'publish',
  'analytics',
  'inbox',
  'engagement',
  'reconciliation',
] as const
export type ProviderCapability = (typeof PROVIDER_CAPABILITIES)[number]
export type ProviderCapabilityState = 'available' | 'limited' | 'planned' | 'unsupported'

export const PROVIDER_CAPABILITY_LABEL: Record<ProviderCapability, string> = {
  oauth_start: 'Resmî giriş başlatma',
  oauth_callback: 'Giriş dönüşü',
  account_discovery: 'Hesapları bulma',
  account_selection: 'Hesap seçimi',
  token_exchange: 'Erişim anahtarı alma',
  token_refresh: 'Anahtar yenileme',
  token_health: 'Anahtar sağlığı',
  granted_permissions: 'Verilen izinler',
  capabilities: 'Hesap yetenekleri',
  disconnect: 'Bağlantı kaldırma',
  publish: 'Yayın',
  analytics: 'Analiz',
  inbox: 'Gelen kutusu',
  engagement: 'Etkileşim',
  reconciliation: 'Yayın doğrulama',
}

export interface ProviderCapabilityInfo {
  state: ProviderCapabilityState
  note?: string
}

export interface ProviderConnectionMethod {
  id: SocialConnectionMethod | 'instagram_unified' | 'whatsapp_embedded_signup' | 'x_oauth2'
  label: string
  state: 'active' | 'existing_only' | 'planned'
  /** Planlanan yöntemin geleceği faz. */
  phase?: string
  note?: string
}

/**
 * Müşteri panelinden gönderilebilen türler (Faz 03.1). Kurum yayınlarının desteklediği
 * ama müşteri akışında doğrulanmamış türler burada yer ALMAZ.
 */
export type CustomerPostKind = 'text' | 'link' | 'image' | 'video'
export interface CustomerPublishSpec {
  kinds: readonly CustomerPostKind[]
  imageTypes: readonly string[]
  imageMaxBytes: number
  textMax: number
  /** En / boy sınırı (platform belgesi). Yoksa belgelenmiş sınır yok. */
  imageRatio?: { min: number; max: number; label: string }
  /** Yayınlanmış gönderide yapılabilenler. Neden, desteklenmiyorsa kullanıcıya gösterilir. */
  manage: { edit: PostActionSpec; remove: PostActionSpec }
}
/** `kinds`: işlemin desteklendiği türler; boşsa platform ya da alınan izin bunu vermiyor. */
export interface PostActionSpec {
  kinds: readonly CustomerPostKind[]
  note?: string
}
export type PostAction = 'edit' | 'remove'

/** null = yapılabilir; metin = neden yapılamadığı. Arayüz ve sunucu aynı kaynağı kullanır. */
export function postActionProblem(id: ProviderId, action: PostAction, kind: CustomerPostKind): string | null {
  const s = (PROVIDERS[id].customerPublish ?? PROVIDERS[id].customerPublishGated)?.manage[action]
  return s?.kinds.includes(kind) ? null : (s?.note ?? `${PROVIDERS[id].name} bu işlemi desteklemiyor`)
}

export interface ProviderDefinition {
  id: ProviderId
  name: string
  /** null: bugün bağlanabilen bir hesap modeli yok (WhatsApp, X). */
  accountPlatform: SocialAccountPlatform | null
  accountNoun: string
  methods: readonly ProviderConnectionMethod[]
  capabilities: Record<ProviderCapability, ProviderCapabilityInfo>
  /** null: müşteri yayını yok; `customerPublishNote` nedenini söyler. */
  customerPublish: CustomerPublishSpec | null
  customerPublishNote?: string
  /** Kendi bayrağı açılana kadar kapalı müşteri yayını. Yalnız `customerPublishSpec` ile okunur. */
  customerPublishGated?: CustomerPublishSpec
}

/** Bugün geçerli müşteri yayını tanımı. `tiktokOpen` sunucudaki bayraktan gelir. */
export const customerPublishSpec = (id: ProviderId, tiktokOpen: boolean): CustomerPublishSpec | null =>
  PROVIDERS[id].customerPublish ?? (id === 'tiktok' && tiktokOpen ? (PROVIDERS[id].customerPublishGated ?? null) : null)

const MB = 1024 * 1024
const ok: ProviderCapabilityInfo = { state: 'available' }
const limited = (note: string): ProviderCapabilityInfo => ({ state: 'limited', note })
const planned = (phase: string, note?: string): ProviderCapabilityInfo => ({ state: 'planned', note: note ? `${phase}: ${note}` : phase })
const no = (note: string): ProviderCapabilityInfo => ({ state: 'unsupported', note })
const allPlanned = (phase: string): Record<ProviderCapability, ProviderCapabilityInfo> =>
  Object.fromEntries(PROVIDER_CAPABILITIES.map((c) => [c, planned(phase)])) as Record<ProviderCapability, ProviderCapabilityInfo>

const connected = {
  oauth_start: ok,
  oauth_callback: ok,
  token_exchange: ok,
  token_health: ok,
  granted_permissions: ok,
  capabilities: ok,
  disconnect: ok,
} as const

export const PROVIDERS: Record<ProviderId, ProviderDefinition> = {
  facebook: {
    id: 'facebook',
    customerPublish: { kinds: ['text', 'link', 'image'], imageTypes: ['image/jpeg', 'image/png'], imageMaxBytes: 8 * MB, textMax: 63_206, manage: {
      edit: { kinds: ['text', 'link'], note: 'Facebook, fotoğraflı gönderinin metnini API ile düzenlemeyi belgelemiyor; gönderiyi Facebook’ta düzenleyin' },
      remove: { kinds: ['text', 'link', 'image'] },
    } },
    name: 'Facebook',
    accountPlatform: 'facebook',
    accountNoun: 'Sayfa',
    methods: [{ id: 'facebook_login', label: 'Facebook ile giriş', state: 'active', note: 'Sayfa seçimi girişten sonra yapılır.' }],
    capabilities: {
      ...connected,
      account_discovery: ok,
      account_selection: ok,
      token_refresh: no('Sayfa anahtarı yenilenmez; geçersiz olursa yeniden bağlanır.'),
      publish: ok,
      analytics: limited('İzin verilen hesaplarda gönderi sayaçları.'),
      inbox: limited('İzin verilen hesaplarda.'),
      engagement: limited('İzin verilen hesaplarda.'),
      reconciliation: ok,
    },
  },
  instagram: {
    id: 'instagram',
    customerPublish: { kinds: ['image', 'video'], imageTypes: ['image/jpeg'], imageMaxBytes: 8 * MB, textMax: 2200, imageRatio: { min: 0.8, max: 1.91, label: '4:5 ile 1,91:1 arası' }, manage: {
      edit: { kinds: [], note: 'Instagram, yayınlanmış gönderinin metnini API ile değiştirmeye izin vermiyor; Instagram’da düzenleyin' },
      remove: { kinds: [], note: 'Instagram ile girişte API’den silme belgelenmemiş; gönderiyi Instagram’da silin' },
    } },
    name: 'Instagram',
    accountPlatform: 'instagram',
    accountNoun: 'Profesyonel hesap',
    methods: [
      { id: 'instagram_login', label: 'Instagram ile giriş', state: 'active', note: 'İşletme ya da içerik üretici hesabı gerekir.' },
      { id: 'instagram_unified', label: 'Facebook üzerinden birleşik giriş', state: 'planned', phase: 'Faz 06', note: 'Mevcut hesaplar dönüştürülmez.' },
    ],
    capabilities: {
      ...connected,
      account_discovery: ok,
      account_selection: limited('Instagram her girişte tek hesap döndürür.'),
      token_refresh: ok,
      publish: ok,
      analytics: limited('İzin verilen hesaplarda.'),
      inbox: limited('İzin verilen hesaplarda.'),
      engagement: limited('İzin verilen hesaplarda.'),
      reconciliation: ok,
    },
  },
  threads: {
    id: 'threads',
    customerPublish: { kinds: ['text', 'link', 'image'], imageTypes: ['image/jpeg', 'image/png'], imageMaxBytes: 8 * MB, textMax: 500, imageRatio: { min: 0.1, max: 10, label: 'en çok 10:1' }, manage: {
      edit: { kinds: [], note: 'Threads API’sinde düzenleme yok; Threads’te düzenleyin' },
      remove: { kinds: [], note: 'Silme için ayrı bir Threads izni gerekir ve bu izin istenmiyor; Threads’te silin' },
    } },
    name: 'Threads',
    accountPlatform: 'threads',
    accountNoun: 'Profil',
    methods: [{ id: 'threads_oauth', label: 'Threads ile giriş', state: 'active' }],
    capabilities: {
      ...connected,
      account_discovery: ok,
      account_selection: limited('Threads her girişte tek profil döndürür.'),
      token_refresh: ok,
      publish: ok,
      analytics: limited('İzin verilen hesaplarda.'),
      inbox: limited('Yalnız yanıtlar; Threads özel mesaj API’si sunmuyor.'),
      engagement: limited('İzin verilen hesaplarda.'),
      reconciliation: ok,
    },
  },
  whatsapp: {
    id: 'whatsapp',
    customerPublish: null,
    customerPublishNote: 'WhatsApp’ta gönderi yayını yok',
    name: 'WhatsApp Business',
    accountPlatform: null,
    accountNoun: 'İşletme numarası',
    methods: [{ id: 'whatsapp_embedded_signup', label: 'WhatsApp Business kaydı', state: 'planned', phase: 'Faz 08' }],
    capabilities: { ...allPlanned('Faz 08'), publish: no('WhatsApp’ta gönderi yayını yok; yalnız mesajlaşma.') },
  },
  tiktok: {
    id: 'tiktok',
    customerPublish: null,
    customerPublishNote: 'TikTok uygulaması sandbox aşamasında; müşteri yayını kapalı',
    customerPublishGated: { kinds: ['video'], imageTypes: [], imageMaxBytes: 0, textMax: 2200, manage: {
      edit: { kinds: [], note: 'TikTok, yayınlanmış videonun açıklamasını API ile değiştirmeye izin vermiyor; TikTok’ta düzenleyin' },
      remove: { kinds: [], note: 'TikTok API’sinde silme yok; videoyu TikTok’ta silin' },
    } },
    name: 'TikTok',
    accountPlatform: 'tiktok',
    accountNoun: 'Hesap',
    methods: [{ id: 'tiktok_oauth', label: 'TikTok ile giriş', state: 'active' }],
    capabilities: {
      ...connected,
      account_discovery: ok,
      account_selection: limited('TikTok her girişte tek hesap döndürür.'),
      token_refresh: ok,
      publish: limited('Yalnız video; gizlilik her gönderide elle seçilir.'),
      analytics: planned('Faz 09'),
      inbox: no('TikTok bu izinlerle mesaj ya da yorum erişimi vermiyor.'),
      engagement: no('TikTok bu izinlerle yorum erişimi vermiyor.'),
      reconciliation: ok,
    },
  },
  x: {
    id: 'x',
    customerPublish: null,
    customerPublishNote: 'X bağlantısı henüz yok',
    name: 'X',
    accountPlatform: null,
    accountNoun: 'Hesap',
    methods: [{ id: 'x_oauth2', label: 'X ile giriş', state: 'planned', phase: 'Faz 10' }],
    capabilities: allPlanned('Faz 10'),
  },
  youtube: {
    id: 'youtube',
    customerPublish: null,
    customerPublishNote: 'YouTube müşteri yayını henüz yok',
    name: 'YouTube',
    accountPlatform: 'youtube',
    accountNoun: 'Kanal',
    methods: [{ id: 'google_oauth', label: 'Google ile giriş', state: 'active', note: 'Kanal Google hesap seçicisinde seçilir.' }],
    capabilities: {
      ...connected,
      account_discovery: ok,
      account_selection: limited('Kanal seçimi Google hesap seçicisinde yapılır.'),
      token_refresh: ok,
      publish: limited('Yalnız video.'),
      analytics: limited('Video sayaçları.'),
      inbox: limited('Yalnız yorumlar; YouTube özel mesaj API’si sunmuyor.'),
      engagement: limited('İzin verilen kanallarda.'),
      reconciliation: ok,
    },
  },
}

export function isProviderId(v: unknown): v is ProviderId {
  return typeof v === 'string' && (PROVIDER_IDS as readonly string[]).includes(v)
}

/** Bugün resmî girişi çalışan sağlayıcı (WhatsApp ve X değil). */
export function connectablePlatform(id: ProviderId): SocialAccountPlatform | null {
  const p = PROVIDERS[id]
  return p.accountPlatform && p.methods.some((m) => m.state === 'active') ? p.accountPlatform : null
}
