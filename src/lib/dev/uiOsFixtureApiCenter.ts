/**
 * UI-OS fikstür: API Merkezi (`/api/admin/api-center/*`) — YALNIZ `next dev` + fikstür bayrağı.
 * Sağlayıcı, hesap ve sayılar uydurmadır; gerçek anahtar, maliyet ya da kota taşımaz. Yazma kapalıdır.
 * «Anahtarsız» ve «Sorunlu» sayıları gerçek ortak tanımla (providerState) hesaplanır: sayı ile liste tutmalıdır.
 */
import type { FixtureRoute } from './uiOsFixtureApiTypes'
import type { Account, Alert, AuditEvent, Balance, Credential, Model, ProviderDetail, ProviderListItem, Quota, Service, UsageEvent, Version, Voice } from '@/components/admin/apiMerkezi/types'
import { isBroken, isKeyless } from '@/components/admin/apiMerkezi/providerState'

const NOW = Date.now()
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString()
const BY = 'ui-os-fixture-uid'
const stamp = { createdBy: BY, createdAt: at(-90_000), updatedAt: at(-600) }

type Row = { id: string; name: string; enabled: boolean; adapter: string; key: 'ACTIVE' | 'INVALID' | null; health: string | null; plan: string; commercial: string; free: string; used: number | null; limit: number }
const ROWS: Row[] = [
  { id: 'fx-ses-a', name: 'Örnek Ses A', enabled: true, adapter: 'VERIFIED', key: 'ACTIVE', health: 'OK', plan: 'FREEMIUM', commercial: 'ALLOWED', free: 'FREE_QUOTA', used: 41_200, limit: 100_000 },
  { id: 'fx-ses-b', name: 'Örnek Ses B', enabled: true, adapter: 'VERIFIED', key: 'ACTIVE', health: 'RATE_LIMITED', plan: 'FREEMIUM', commercial: 'ALLOWED', free: 'FREE_QUOTA', used: 9_300, limit: 10_000 },
  { id: 'fx-ses-c', name: 'Örnek Ses C', enabled: false, adapter: 'READY', key: 'INVALID', health: 'INVALID_CREDENTIAL', plan: 'FREE_TRIAL', commercial: 'NOT_ALLOWED', free: 'CREDIT', used: null, limit: 5_000 },
  { id: 'fx-ses-d', name: 'Örnek Ses D', enabled: false, adapter: 'ADAPTER_REQUIRED', key: null, health: null, plan: 'UNKNOWN', commercial: 'UNKNOWN', free: 'PAID', used: null, limit: 0 },
]

const account = (r: Row): Account => ({
  id: `${r.id}-hesap`, providerId: r.id, environment: 'test', label: 'Örnek hesap', ownerLabel: null, config: {}, timeoutMs: 30_000, maxRetries: 0, planType: r.plan, commercialUse: r.commercial, commercialSource: null,
  overage: 'HARD_STOP', freeOnly: true, automaticUse: false, fallbackAllowed: false, priority: 100, enabled: r.enabled, healthIntervalMinutes: 0, lastHealthStatus: r.health, lastHealthAt: r.health ? at(-45) : null,
  circuitFailures: 0, circuitOpenUntil: null, avgLatencyMs: r.health === 'OK' ? 820 : null, lastUsedAt: r.used ? at(-30) : null, lastSuccessAt: r.used ? at(-30) : null, ...stamp,
})
const credential = (r: Row): Credential & { versions: Version[] } => ({
  id: `${r.id}-anahtar`, accountId: `${r.id}-hesap`, environment: 'test', label: 'Örnek anahtar', purpose: 'Görsel test', scopes: ['tts'], status: r.key ?? 'PENDING', expiresAt: r.key === 'ACTIVE' ? at(60 * 24 * 9) : null, lastUsedAt: r.used ? at(-30) : null, ...stamp,
  versions: [{ id: `${r.id}-v1`, credentialId: `${r.id}-anahtar`, version: 1, state: 'ACTIVE', kekId: 'fikstur', fingerprint: 'fikstur', maskedHint: '••••', verifyStatus: r.key === 'ACTIVE' ? 'OK' : 'INVALID_CREDENTIAL', verifiedAt: at(-600), activatedAt: at(-600), retiredAt: null, createdBy: BY, createdAt: at(-900) }],
})
const quota = (r: Row): Quota => ({
  id: `${r.id}-kota`, name: 'Aylık karakter', scope: 'PROVIDER', providerId: r.id, accountIds: [], credentialIds: [], modelIds: [], serviceId: null, metric: 'CHARACTER', period: 'MONTH', timezone: 'UTC', anchorAt: null, windowSeconds: null,
  limitAmount: r.limit, hard: true, validUntil: null, source: 'MANUAL', sourceUrl: null, verifiedAt: r.used === null ? null : at(-600), manualOverride: false, enabled: true, ...stamp,
  state: r.used === null ? null : { used: r.used, reserved: 0, effectiveUsed: r.used, externalUsed: null, externalAt: null, periodEnd: at(60 * 24 * 8) },
})
const model = (r: Row): Model => ({
  id: `${r.id}-model`, providerId: r.id, modelId: 'ornek-model-1', name: 'Örnek model', version: null, category: 'tts', operation: 'tts.synthesize', languages: ['tr'], features: [], inputLimit: 5_000, outputLimit: null, billingUnit: 'CHARACTER', unitsPerChar: 1,
  freeStatus: r.free, commercialUse: 'INHERIT', qualityScore: null, status: 'ACTIVE', source: 'MANUAL', verifiedAt: null, createdAt: stamp.createdAt, updatedAt: stamp.updatedAt,
})
const voice = (r: Row): Voice => ({ id: `${r.id}-ses`, providerId: r.id, modelId: null, voiceId: 'ornek-ses', name: `${r.name} · Deniz`, languages: ['tr'], accent: null, gender: 'UNKNOWN', styles: [], newsSuitable: null, features: {}, enabled: true, source: 'MANUAL', updatedAt: stamp.updatedAt })
const balance = (r: Row): Balance & { stale: boolean } => ({ id: `${r.id}-bakiye`, accountId: `${r.id}-hesap`, kind: 'TRIAL', unit: 'CREDIT', granted: 100, remaining: null, recurring: null, renewsAt: null, expiresAt: null, subscriptionFee: null, feeCurrency: null, autoReload: 'UNKNOWN', billingStatus: 'UNKNOWN', source: 'MANUAL', observedAt: at(-600), createdBy: BY, stale: false })

const provider = (r: Row): ProviderDetail['provider'] => ({
  id: r.id, name: r.name, category: 'tts', description: 'Görsel test için uydurma sağlayıcı.', logoUrl: null, links: {}, authType: 'API_KEY', authHeader: null, baseUrl: 'https://ornek.invalid', allowedHosts: ['ornek.invalid'], adapterId: null,
  adapterVerifiedAt: r.adapter === 'VERIFIED' ? at(-3_000) : null, turkishSupport: 'YES', docsStatus: 'NOT_VERIFIED', docsCheckedAt: null, notes: null, enabled: r.enabled, adapterState: r.adapter, ...stamp,
})
const listItem = (r: Row): ProviderListItem => ({ ...provider(r), modelCount: 1, voiceCount: 1, freeStatuses: [r.free], accounts: [{ ...account(r), credentials: r.key ? [credential(r)] : [], balance: null }], quotas: r.limit ? [quota(r)] : [] })
const PROVIDERS = ROWS.map(listItem)
const NAMES = ROWS.map((r) => ({ id: r.id, name: r.name }))
const WITH_KEY = ROWS.filter((r) => r.key)
const WITH_QUOTA = ROWS.filter((r) => r.limit)
const FLAGS = { API_CENTER_ADMIN_ENABLED: true, API_GATEWAY_ENABLED: false, API_GATEWAY_TTS_ENABLED: false, API_USAGE_METERING_ENABLED: true, API_AUTO_ROUTING_ENABLED: false, API_PAID_ROUTING_ENABLED: false }

const event = (i: number, status: string, r: Row): UsageEvent => ({
  id: `fx-olay-${i}`, requestId: `fx-istek-${i}`, attempt: 1, environment: 'test', serviceId: 'fx-servis', purpose: 'fikstür', isTest: true, category: 'tts', operation: 'tts.synthesize', providerId: r.id, accountId: `${r.id}-hesap`, credentialId: null, modelId: 'ornek-model-1', voiceId: 'ornek-ses',
  inputSize: 640, outputSize: null, unit: 'CHARACTER', unitsEstimated: 640, unitsActual: status === 'SUCCEEDED' ? 640 : null, costEstimated: null, costActual: null, currency: null, pricingVersionId: null, isFree: true, status, httpStatus: status === 'SUCCEEDED' ? 200 : null,
  errorCategory: status === 'SUCCEEDED' ? null : 'TEMPORARILY_UNAVAILABLE', latencyMs: status === 'SUCCEEDED' ? 820 : null, upstreamRequestId: null, cacheHit: false, fallbackFrom: null, leaseUntil: null, createdAt: at(-30 * i), finishedAt: at(-30 * i),
})
const EVENTS = [event(1, 'SUCCEEDED', ROWS[0]!), event(2, 'SUCCEEDED', ROWS[1]!), event(3, 'UNCERTAIN', ROWS[1]!), event(4, 'FAILED', ROWS[2]!)]
const SERVICE: Service = {
  id: 'fx-servis', name: 'Örnek seslendirme servisi', type: 'RAILWAY_TTS', environment: 'test', status: 'ACTIVE', secretHint: '••••', secretVersion: 1, previousValidUntil: null, allowedCategories: ['tts'], allowedProviders: [], allowedModels: [], allowedOperations: ['tts.synthesize'],
  lastSeenAt: at(-30), lastSuccessAt: at(-30), ...stamp, totalRequests: EVENTS.length, quotas: [],
}
const measured = (value: number) => ({ value, state: 'MEASURED' })
const unmeasured = { value: null, state: 'NOT_MEASURED' }
const count = (s: string) => EVENTS.filter((e) => e.status === s).length

const overview = () => ({
  generatedAt: new Date().toISOString(), flags: FLAGS, vault: { state: 'READY' },
  providers: {
    total: PROVIDERS.length, active: PROVIDERS.filter((p) => p.enabled).length, passive: PROVIDERS.filter((p) => !p.enabled).length, broken: PROVIDERS.filter((p) => isBroken(p, Date.now())).length, notConfigured: PROVIDERS.filter(isKeyless).length,
    free: PROVIDERS.filter((p) => !p.freeStatuses.includes('PAID')).length, paid: PROVIDERS.filter((p) => p.freeStatuses.includes('PAID')).length, pendingVerification: PROVIDERS.filter((p) => p.adapterState === 'READY').length,
  },
  calls: { today: measured(EVENTS.length), month: measured(EVENTS.length), succeededMonth: measured(count('SUCCEEDED')), failedMonth: measured(count('FAILED')), deniedMonth: measured(0), rateLimitedMonth: measured(0), authErrorsMonth: measured(0), cacheHitsMonth: measured(0), successRateMonth: measured(count('SUCCEEDED') / EVENTS.length), avgLatencyMonth: measured(820) },
  open: { reserved: 0, uncertain: count('UNCERTAIN') }, paidCallsMonth: measured(0), units: [{ unit: 'CHARACTER', today: 1_280, month: 50_500, total: 50_500, saved: 0 }],
  costs: { month: 'fikstür', rows: [{ currency: 'USD', actual: unmeasured, estimated: unmeasured }] }, credits: [],
  nearlyExhausted: [{ id: 'fx-ses-d-kota', provider: 'Örnek Ses D', name: 'Aylık karakter', metric: 'CHARACTER', limit: 5_000, verified: true, used: 5_000, reserved: 0, resetsAt: at(60 * 24 * 8), ratio: 1 }, { id: 'fx-ses-b-kota', provider: 'Örnek Ses B', name: 'Aylık karakter', metric: 'CHARACTER', limit: 10_000, verified: true, used: 9_300, reserved: 0, resetsAt: at(60 * 24 * 8), ratio: 0.93 }],
  upcomingResets: WITH_QUOTA.filter((r) => r.used !== null).map((r) => ({ id: `${r.id}-kota`, provider: r.name, name: 'Aylık karakter', metric: 'CHARACTER', limit: r.limit, verified: true, used: r.used ?? 0, reserved: 0, resetsAt: at(60 * 24 * 8), ratio: (r.used ?? 0) / r.limit })),
  byProvider: ROWS.slice(0, 3).map((r) => ({ id: r.id, name: r.name, calls: EVENTS.filter((e) => e.providerId === r.id).length, successRate: unmeasured, avgLatency: null })), byService: [{ id: SERVICE.id, name: SERVICE.name, calls: EVENTS.length, denied: 0, cacheHits: 0 }],
  lastUsed: { provider: 'Örnek Ses A', at: at(-30) }, lastSuccess: { provider: 'Örnek Ses A', at: at(-30) }, openAlerts: 1,
})
const accounts = ROWS.map((r) => ({ id: `${r.id}-hesap`, label: 'Örnek hesap', providerId: r.id, environment: 'test' }))
const alerts: Alert[] = [{ id: 'fx-uyari-1', dedupeKey: 'fx-uyari-1', type: 'QUOTA_LOW', severity: 'WARNING', message: 'Örnek Ses B: aylık karakter kotasının %93’ü kullanıldı.', providerId: 'fx-ses-b', resourceId: 'fx-ses-b-kota', status: 'OPEN', count: 1, acknowledgedBy: null, createdAt: at(-120), updatedAt: at(-120) }]
const audit: AuditEvent[] = [{ id: 'fx-islem-1', actor: BY, actorType: 'USER', action: 'provider.update', resourceType: 'provider', resourceId: 'fx-ses-a', environment: 'test', before: null, after: null, outcome: 'SUCCESS', createdAt: at(-240) }]

const P = '/api/admin/api-center/'
const get = (path: string, json: () => unknown): FixtureRoute => ({ method: 'GET', path: P + path, note: 'API Merkezi: uydurma veri', respond: () => ({ json: json() }) })
const DETAIL = /^\/api\/admin\/api-center\/providers\/([^/]+)$/
const readOnly = { status: 403, json: { error: 'UI-OS fikstür: yazma ve sağlayıcı testi kapalı', code: 'fixture_read_only' } }

export const API_CENTER_FIXTURE_ROUTES: FixtureRoute[] = [
  get('overview', overview),
  get('providers', () => ({ providers: PROVIDERS })),
  get('categories', () => ({ categories: [{ slug: 'tts', name: 'Seslendirme', sensitive: false }] })),
  get('catalog', () => ({ checkedAt: 'fikstür', templates: [] })),
  get('credentials', () => ({ credentials: WITH_KEY.map(credential), accounts, providers: NAMES.map((n) => ({ ...n, canVerify: false })) })),
  get('models', () => ({ models: ROWS.map(model), voices: ROWS.map(voice), providers: NAMES })),
  get('quotas', () => ({ quotas: WITH_QUOTA.map(quota), providers: NAMES, services: [{ id: SERVICE.id, name: SERVICE.name }], accounts, models: ROWS.map((r) => ({ modelId: 'ornek-model-1', providerId: r.id })) })),
  get('balances', () => ({ balances: [balance(ROWS[2]!)], accounts: ROWS.map(account), providers: NAMES, prices: [], costs: [] })),
  get('routing', () => ({ policies: [], providers: NAMES.map((n) => ({ ...n, category: 'tts' })), modes: ['FREE_ONLY', 'MANUAL_PROVIDER'], environments: ['test'], autoRouting: false, paidRouting: false })),
  get('services', () => ({ services: [SERVICE], providers: NAMES })),
  get('audit', () => ({ events: audit })),
  get('alerts', () => ({ alerts })),
  get('security', () => ({ flags: FLAGS, vault: { state: 'READY', activeKekId: 'fikstur' }, environment: 'test', legacy: [], mediaStorage: false, access: { reauthMinutes: 5 } })),
  get('settings', () => ({ settings: { quotaWarnPercents: [70, 90], expiryWarnDays: 14, circuitFailureThreshold: 5, eventRetentionDays: 90, cacheEnabled: true, staleAfterHours: 24, unusualTrafficPerHour: 500 }, cache: { files: 0, bytes: 0, hits: 0 } })),
  get('usage', () => ({ report: { group: 'provider', from: at(-60 * 24 * 30), to: at(0), rows: ROWS.slice(0, 3).map((r) => ({ key: r.name, requests: 1, succeeded: 1, failed: 0, denied: 0, rate_limited: 0, cache_hits: 0, avg_latency: 820, units: [] })) } })),
  { method: 'GET', path: `${P}usage/events`, note: 'Kullanım defteri: durum süzgeci uygulanır', respond: ({ search }) => ({ json: { events: EVENTS.filter((e) => !search.get('status') || e.status === search.get('status')) } }) },
  {
    method: 'GET', path: DETAIL, note: 'Sağlayıcı ayrıntısı', respond: ({ pathname }) => {
      const r = ROWS.find((x) => x.id === decodeURIComponent(DETAIL.exec(pathname)?.[1] ?? ''))
      if (!r) return { status: 404, json: { error: 'Bulunamadı', code: 'NOT_FOUND' } }
      const detail: ProviderDetail = { provider: provider(r), accounts: [account(r)], credentials: r.key ? [credential(r)] : [], models: [model(r)], voices: [voice(r)], quotas: r.limit ? [quota(r)] : [], prices: [], balances: [], health: [], configFields: [], tests: { connection: false, voices: false, models: false, balance: false, synthesize: false } }
      return { json: detail }
    },
  },
  ...(['POST', 'PATCH', 'PUT'] as const).map((method): FixtureRoute => ({ method, path: /^\/api\/admin\/api-center\//, note: 'yazma kapalı', respond: () => readOnly })),
]
