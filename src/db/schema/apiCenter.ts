/**
 * API MERKEZİ — sağlayıcı kataloğu, anahtar kasası, kota, kullanım defteri.
 * Tablolar `src/db/manual-migrations/0048_api_center.manual.sql` ile elle kurulur (journal'a girmez).
 * Atomik rezervasyon / kapanış aynı dosyadaki `api_center_*` SQL fonksiyonlarındadır.
 *
 * Gizli değer kuralı: düz metin hiçbir sütuna yazılmaz. `*_sealed` sütunları yalnız
 * lib/apiCenter/vault çıktısını (zarf şifreli) taşır ve hiçbir okuma ucu bunları döndürmez.
 */
import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core'

const id = () => varchar('id', { length: 64 }).primaryKey()
const ts = (name: string) => timestamp(name, { withTimezone: true })
const createdAt = () => ts('created_at').defaultNow().notNull()
const updatedAt = () => ts('updated_at').defaultNow().notNull()
const amount = (name: string) => numeric(name, { precision: 24, scale: 8, mode: 'number' })
const list = (name: string) => jsonb(name).$type<string[]>().default([]).notNull()
const env = () => varchar('environment', { length: 16 }).notNull()

export const apiCategories = pgTable('api_categories', {
  slug: varchar('slug', { length: 48 }).primaryKey(),
  name: varchar('name', { length: 120 }).notNull(),
  units: list('units'),
  /** Altyapı, kimlik, ödeme: AI API'leriyle aynı erişim kapsamına girmez, gateway'den çalışmaz. */
  sensitive: boolean('sensitive').default(false).notNull(),
  builtin: boolean('builtin').default(false).notNull(),
  createdAt: createdAt(),
})

export const apiProviders = pgTable(
  'api_providers',
  {
    id: id(),
    name: varchar('name', { length: 160 }).notNull(),
    category: varchar('category', { length: 48 }).notNull().references(() => apiCategories.slug),
    description: text('description'),
    logoUrl: text('logo_url'),
    links: jsonb('links').$type<Record<string, string>>().default({}).notNull(),
    authType: varchar('auth_type', { length: 24 }).notNull(),
    /** Yalnız özel başlıkla kimlik doğrulayan sağlayıcılar için başlık adı. */
    authHeader: varchar('auth_header', { length: 64 }),
    baseUrl: text('base_url'),
    /** Upstream'e çıkışta izin verilen tam alan adları. */
    allowedHosts: list('allowed_hosts'),
    adapterId: varchar('adapter_id', { length: 64 }),
    /** Yalnız gerçek, başarılı bir üretim testinden sonra sistem yazar. */
    adapterVerifiedAt: ts('adapter_verified_at'),
    turkishSupport: varchar('turkish_support', { length: 16 }).default('UNKNOWN').notNull(),
    docsStatus: varchar('docs_status', { length: 24 }).default('NOT_VERIFIED').notNull(),
    docsCheckedAt: date('docs_checked_at'),
    notes: text('notes'),
    enabled: boolean('enabled').default(false).notNull(),
    createdBy: varchar('created_by', { length: 128 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('api_providers_category_idx').on(t.category)],
)

export const apiProviderAccounts = pgTable(
  'api_provider_accounts',
  {
    id: id(),
    providerId: varchar('provider_id', { length: 64 }).notNull().references(() => apiProviders.id),
    environment: env(),
    label: varchar('label', { length: 120 }).notNull(),
    ownerLabel: varchar('owner_label', { length: 160 }),
    /** region, projectId, accountId, workspaceId, organizationId, deploymentId, apiVersion (gizli olmayan ayarlar) */
    config: jsonb('config').$type<Record<string, string>>().default({}).notNull(),
    timeoutMs: integer('timeout_ms').default(30000).notNull(),
    maxRetries: integer('max_retries').default(0).notNull(),
    planType: varchar('plan_type', { length: 24 }).default('UNKNOWN').notNull(),
    commercialUse: varchar('commercial_use', { length: 16 }).default('UNKNOWN').notNull(),
    commercialSource: text('commercial_source'),
    /** Kota bitince sağlayıcı ne yapar: HARD_STOP | BILLED | UNKNOWN */
    overage: varchar('overage', { length: 16 }).default('UNKNOWN').notNull(),
    freeOnly: boolean('free_only').default(true).notNull(),
    automaticUse: boolean('automatic_use').default(false).notNull(),
    fallbackAllowed: boolean('fallback_allowed').default(false).notNull(),
    priority: integer('priority').default(100).notNull(),
    enabled: boolean('enabled').default(false).notNull(),
    healthIntervalMinutes: integer('health_interval_minutes').default(0).notNull(),
    lastHealthStatus: varchar('last_health_status', { length: 32 }),
    lastHealthAt: ts('last_health_at'),
    circuitFailures: integer('circuit_failures').default(0).notNull(),
    circuitOpenUntil: ts('circuit_open_until'),
    avgLatencyMs: integer('avg_latency_ms'),
    lastUsedAt: ts('last_used_at'),
    lastSuccessAt: ts('last_success_at'),
    createdBy: varchar('created_by', { length: 128 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('api_provider_accounts_label_uidx').on(t.providerId, t.environment, t.label),
    index('api_provider_accounts_env_idx').on(t.environment, t.enabled),
    check('api_provider_accounts_env_ck', sql`${t.environment} IN ('production','preview','development','test')`),
  ],
)

export const apiCredentials = pgTable(
  'api_credentials',
  {
    id: id(),
    accountId: varchar('account_id', { length: 64 }).notNull().references(() => apiProviderAccounts.id),
    environment: env(),
    label: varchar('label', { length: 120 }).notNull(),
    purpose: varchar('purpose', { length: 240 }),
    scopes: list('scopes'),
    status: varchar('status', { length: 24 }).default('PENDING').notNull(),
    expiresAt: ts('expires_at'),
    lastUsedAt: ts('last_used_at'),
    createdBy: varchar('created_by', { length: 128 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('api_credentials_label_uidx').on(t.accountId, t.label)],
)

export const apiCredentialVersions = pgTable(
  'api_credential_versions',
  {
    id: id(),
    credentialId: varchar('credential_id', { length: 64 }).notNull().references(() => apiCredentials.id),
    version: integer('version').notNull(),
    /** STAGED → ACTIVE → RETIRED; REVOKED'da şifreli değer silinir. */
    state: varchar('state', { length: 16 }).default('STAGED').notNull(),
    secretSealed: text('secret_sealed'),
    kekId: varchar('kek_id', { length: 32 }).notNull(),
    fingerprint: varchar('fingerprint', { length: 32 }).notNull(),
    maskedHint: varchar('masked_hint', { length: 24 }).notNull(),
    verifyStatus: varchar('verify_status', { length: 32 }).default('NOT_TESTED').notNull(),
    verifiedAt: ts('verified_at'),
    activatedAt: ts('activated_at'),
    retiredAt: ts('retired_at'),
    createdBy: varchar('created_by', { length: 128 }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('api_credential_versions_no_uidx').on(t.credentialId, t.version),
    uniqueIndex('api_credential_versions_active_uidx').on(t.credentialId).where(sql`state = 'ACTIVE'`),
    check('api_credential_versions_sealed_ck', sql`${t.secretSealed} IS NULL OR ${t.secretSealed} LIKE 'nhv1.%'`),
  ],
)

export const apiModels = pgTable(
  'api_models',
  {
    id: id(),
    providerId: varchar('provider_id', { length: 64 }).notNull().references(() => apiProviders.id),
    modelId: varchar('model_id', { length: 160 }).notNull(),
    name: varchar('name', { length: 160 }).notNull(),
    version: varchar('version', { length: 64 }),
    category: varchar('category', { length: 48 }).notNull(),
    operation: varchar('operation', { length: 48 }).default('tts.synthesize').notNull(),
    languages: list('languages'),
    features: list('features'),
    inputLimit: integer('input_limit'),
    outputLimit: integer('output_limit'),
    billingUnit: varchar('billing_unit', { length: 24 }).notNull(),
    /** 1 karakterin kaç faturalama birimi ettiği; bilinmiyorsa null (üretim kapalı kalır). */
    unitsPerChar: amount('units_per_char'),
    /** FREE (sınırsız) | FREE_QUOTA | CREDIT | PAID | UNKNOWN */
    freeStatus: varchar('free_status', { length: 16 }).default('UNKNOWN').notNull(),
    commercialUse: varchar('commercial_use', { length: 16 }).default('INHERIT').notNull(),
    qualityScore: integer('quality_score'),
    status: varchar('status', { length: 16 }).default('ACTIVE').notNull(),
    source: varchar('source', { length: 24 }).default('MANUAL').notNull(),
    verifiedAt: ts('verified_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('api_models_provider_model_uidx').on(t.providerId, t.modelId)],
)

export const apiVoices = pgTable(
  'api_voices',
  {
    id: id(),
    providerId: varchar('provider_id', { length: 64 }).notNull().references(() => apiProviders.id),
    /** Boş: sağlayıcının bütün modellerinde geçerli. */
    modelId: varchar('model_id', { length: 160 }),
    voiceId: varchar('voice_id', { length: 200 }).notNull(),
    name: varchar('name', { length: 160 }).notNull(),
    languages: list('languages'),
    accent: varchar('accent', { length: 80 }),
    gender: varchar('gender', { length: 12 }).default('UNKNOWN').notNull(),
    styles: list('styles'),
    newsSuitable: boolean('news_suitable'),
    features: jsonb('features').$type<Record<string, unknown>>().default({}).notNull(),
    enabled: boolean('enabled').default(true).notNull(),
    source: varchar('source', { length: 24 }).default('MANUAL').notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('api_voices_provider_voice_uidx').on(t.providerId, t.voiceId)],
)

export const apiPricingVersions = pgTable(
  'api_pricing_versions',
  {
    id: id(),
    providerId: varchar('provider_id', { length: 64 }).notNull().references(() => apiProviders.id),
    modelId: varchar('model_id', { length: 160 }),
    unit: varchar('unit', { length: 24 }).notNull(),
    /** 1 birimin fiyatı. Eski sürümler değişmez; olaylar kullandığı sürümün kimliğini taşır. */
    unitPrice: amount('unit_price').notNull(),
    currency: varchar('currency', { length: 3 }).notNull(),
    effectiveFrom: ts('effective_from').defaultNow().notNull(),
    source: varchar('source', { length: 24 }).notNull(),
    sourceUrl: text('source_url'),
    createdBy: varchar('created_by', { length: 128 }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('api_pricing_versions_lookup_idx').on(t.providerId, t.modelId, t.effectiveFrom)],
)

export const apiConnectedServices = pgTable(
  'api_connected_services',
  {
    id: id(),
    name: varchar('name', { length: 120 }).notNull(),
    type: varchar('type', { length: 32 }).notNull(),
    environment: env(),
    status: varchar('status', { length: 16 }).default('ACTIVE').notNull(),
    /** İmza anahtarı zarf şifreli; düz değer yalnız oluşturulunca bir kez gösterilir. */
    secretSealed: text('secret_sealed'),
    secretHint: varchar('secret_hint', { length: 24 }),
    secretVersion: integer('secret_version').default(1).notNull(),
    previousSecretSealed: text('previous_secret_sealed'),
    previousValidUntil: ts('previous_valid_until'),
    allowedCategories: list('allowed_categories'),
    allowedProviders: list('allowed_providers'),
    allowedModels: list('allowed_models'),
    allowedOperations: list('allowed_operations'),
    lastSeenAt: ts('last_seen_at'),
    lastSuccessAt: ts('last_success_at'),
    createdBy: varchar('created_by', { length: 128 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('api_connected_services_name_uidx').on(t.environment, t.name),
    check('api_connected_services_env_ck', sql`${t.environment} IN ('production','preview','development','test')`),
    check(
      'api_connected_services_sealed_ck',
      sql`(${t.secretSealed} IS NULL OR ${t.secretSealed} LIKE 'nhv1.%') AND (${t.previousSecretSealed} IS NULL OR ${t.previousSecretSealed} LIKE 'nhv1.%')`,
    ),
  ],
)

export const apiQuotaPolicies = pgTable(
  'api_quota_policies',
  {
    id: id(),
    name: varchar('name', { length: 160 }).notNull(),
    /** PROVIDER | ACCOUNT | WORKSPACE | PROJECT | API_KEY | MODEL | POOL | SERVICE — sayaç politikaya aittir, anahtara değil. */
    scope: varchar('scope', { length: 16 }).notNull(),
    providerId: varchar('provider_id', { length: 64 }).references(() => apiProviders.id),
    /** Kapsamdaki hesaplar / anahtarlar / modeller; boş liste = hepsi. Ortak havuz = birden çok üye, tek sayaç. */
    accountIds: list('account_ids'),
    credentialIds: list('credential_ids'),
    modelIds: list('model_ids'),
    serviceId: varchar('service_id', { length: 64 }).references(() => apiConnectedServices.id),
    metric: varchar('metric', { length: 24 }).notNull(),
    period: varchar('period', { length: 16 }).notNull(),
    timezone: varchar('timezone', { length: 64 }).default('UTC').notNull(),
    anchorAt: ts('anchor_at'),
    windowSeconds: integer('window_seconds'),
    limitAmount: amount('limit_amount').notNull(),
    hard: boolean('hard').default(true).notNull(),
    validUntil: ts('valid_until'),
    source: varchar('source', { length: 24 }).default('MANUAL').notNull(),
    sourceUrl: text('source_url'),
    verifiedAt: ts('verified_at'),
    manualOverride: boolean('manual_override').default(false).notNull(),
    enabled: boolean('enabled').default(true).notNull(),
    createdBy: varchar('created_by', { length: 128 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('api_quota_policies_provider_idx').on(t.providerId),
    index('api_quota_policies_service_idx').on(t.serviceId),
    check('api_quota_policies_limit_ck', sql`${t.limitAmount} >= 0`),
    check('api_quota_policies_target_ck', sql`(${t.providerId} IS NULL) <> (${t.serviceId} IS NULL)`),
    check('api_quota_policies_window_ck', sql`${t.period} NOT IN ('ROLLING','CUSTOM') OR ${t.windowSeconds} > 0`),
  ],
)

export const apiQuotaCounters = pgTable(
  'api_quota_counters',
  {
    policyId: varchar('policy_id', { length: 64 }).notNull().references(() => apiQuotaPolicies.id),
    periodKey: varchar('period_key', { length: 40 }).notNull(),
    periodStart: ts('period_start'),
    periodEnd: ts('period_end'),
    used: amount('used').default(0).notNull(),
    reserved: amount('reserved').default(0).notNull(),
    /** Sağlayıcı panelindeki / API'sindeki değer ve o anda yerel sayaç. Yerel sayaçla karıştırılmaz. */
    externalUsed: amount('external_used'),
    externalLocalUsed: amount('external_local_used'),
    externalSource: varchar('external_source', { length: 24 }),
    externalAt: ts('external_at'),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.policyId, t.periodKey] }),
    check('api_quota_counters_nonneg_ck', sql`${t.used} >= 0 AND ${t.reserved} >= 0`),
  ],
)

export const apiGatewayRequests = pgTable(
  'api_gateway_requests',
  {
    id: id(),
    serviceId: varchar('service_id', { length: 64 }).notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 128 }).notNull(),
    requestHash: varchar('request_hash', { length: 64 }).notNull(),
    operation: varchar('operation', { length: 48 }).notNull(),
    status: varchar('status', { length: 16 }).default('RUNNING').notNull(),
    /** Yalnız üst veri: sağlayıcı, model, ses, depolama anahtarı. İçerik / metin yazılmaz. */
    result: jsonb('result').$type<Record<string, unknown>>(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('api_gateway_requests_idem_uidx').on(t.serviceId, t.idempotencyKey),
    index('api_gateway_requests_created_idx').on(t.createdAt),
  ],
)

/** Kullanım defteri: her upstream denemesi ayrı satır. Metin, kişisel veri, sır yazılmaz. */
export const apiUsageEvents = pgTable(
  'api_usage_events',
  {
    id: id(),
    requestId: varchar('request_id', { length: 64 }).notNull(),
    attempt: integer('attempt').notNull(),
    environment: env(),
    serviceId: varchar('service_id', { length: 64 }).notNull(),
    purpose: varchar('purpose', { length: 48 }),
    isTest: boolean('is_test').default(false).notNull(),
    category: varchar('category', { length: 48 }).notNull(),
    operation: varchar('operation', { length: 48 }).notNull(),
    providerId: varchar('provider_id', { length: 64 }),
    accountId: varchar('account_id', { length: 64 }),
    credentialId: varchar('credential_id', { length: 64 }),
    modelId: varchar('model_id', { length: 160 }),
    voiceId: varchar('voice_id', { length: 200 }),
    inputSize: integer('input_size'),
    outputSize: integer('output_size'),
    unit: varchar('unit', { length: 24 }),
    unitsEstimated: amount('units_estimated'),
    unitsActual: amount('units_actual'),
    costEstimated: amount('cost_estimated'),
    costActual: amount('cost_actual'),
    currency: varchar('currency', { length: 3 }),
    pricingVersionId: varchar('pricing_version_id', { length: 64 }),
    isFree: boolean('is_free'),
    /** RESERVED | SUCCEEDED | FAILED | UNCERTAIN | DENIED | CACHE_HIT */
    status: varchar('status', { length: 16 }).notNull(),
    httpStatus: integer('http_status'),
    errorCategory: varchar('error_category', { length: 32 }),
    latencyMs: integer('latency_ms'),
    upstreamRequestId: varchar('upstream_request_id', { length: 128 }),
    cacheHit: boolean('cache_hit').default(false).notNull(),
    fallbackFrom: varchar('fallback_from', { length: 64 }),
    leaseUntil: ts('lease_until'),
    createdAt: createdAt(),
    finishedAt: ts('finished_at'),
  },
  (t) => [
    uniqueIndex('api_usage_events_attempt_uidx').on(t.requestId, t.attempt),
    index('api_usage_events_created_idx').on(t.createdAt),
    index('api_usage_events_provider_idx').on(t.providerId, t.createdAt),
    index('api_usage_events_service_idx').on(t.serviceId, t.createdAt),
    index('api_usage_events_open_idx').on(t.status, t.leaseUntil).where(sql`status IN ('RESERVED','UNCERTAIN')`),
  ],
)

export const apiQuotaReservations = pgTable(
  'api_quota_reservations',
  {
    eventId: varchar('event_id', { length: 64 }).notNull().references(() => apiUsageEvents.id, { onDelete: 'cascade' }),
    policyId: varchar('policy_id', { length: 64 }).notNull().references(() => apiQuotaPolicies.id),
    periodKey: varchar('period_key', { length: 40 }).notNull(),
    metric: varchar('metric', { length: 24 }).notNull(),
    amount: amount('amount').notNull(),
    actual: amount('actual'),
    /** HELD | SETTLED | RELEASED */
    state: varchar('state', { length: 12 }).default('HELD').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.eventId, t.policyId] }),
    index('api_quota_reservations_window_idx').on(t.policyId, t.createdAt),
  ],
)

export const apiUsageDaily = pgTable(
  'api_usage_daily',
  {
    /** Türkiye saatine göre gün. */
    day: date('day').notNull(),
    environment: env(),
    providerId: varchar('provider_id', { length: 64 }).notNull(),
    accountId: varchar('account_id', { length: 64 }).notNull(),
    modelId: varchar('model_id', { length: 160 }).notNull(),
    serviceId: varchar('service_id', { length: 64 }).notNull(),
    category: varchar('category', { length: 48 }).notNull(),
    unit: varchar('unit', { length: 24 }).notNull(),
    currency: varchar('currency', { length: 3 }).notNull(),
    isFree: boolean('is_free').notNull(),
    isTest: boolean('is_test').notNull(),
    requests: integer('requests').default(0).notNull(),
    succeeded: integer('succeeded').default(0).notNull(),
    failed: integer('failed').default(0).notNull(),
    denied: integer('denied').default(0).notNull(),
    rateLimited: integer('rate_limited').default(0).notNull(),
    authErrors: integer('auth_errors').default(0).notNull(),
    cacheHits: integer('cache_hits').default(0).notNull(),
    unitsActual: amount('units_actual').default(0).notNull(),
    unitsEstimated: amount('units_estimated').default(0).notNull(),
    unitsSaved: amount('units_saved').default(0).notNull(),
    costActual: amount('cost_actual').default(0).notNull(),
    costEstimated: amount('cost_estimated').default(0).notNull(),
    latencyMsSum: numeric('latency_ms_sum', { precision: 20, scale: 0, mode: 'number' }).default(0).notNull(),
    latencyCount: integer('latency_count').default(0).notNull(),
  },
  (t) => [
    primaryKey({
      name: 'api_usage_daily_pk',
      columns: [t.day, t.environment, t.providerId, t.accountId, t.modelId, t.serviceId, t.category, t.unit, t.currency, t.isFree, t.isTest],
    }),
  ],
)

export const apiCreditBalances = pgTable(
  'api_credit_balances',
  {
    id: id(),
    accountId: varchar('account_id', { length: 64 }).notNull().references(() => apiProviderAccounts.id),
    /** FREE | TRIAL | PROMOTIONAL | PURCHASED */
    kind: varchar('kind', { length: 16 }).notNull(),
    unit: varchar('unit', { length: 24 }).notNull(),
    granted: amount('granted'),
    remaining: amount('remaining'),
    /** Tek seferlik kredi ile her dönem yenilenen hak ayrı tutulur; bilinmiyorsa null. */
    recurring: boolean('recurring'),
    renewsAt: ts('renews_at'),
    expiresAt: ts('expires_at'),
    subscriptionFee: amount('subscription_fee'),
    feeCurrency: varchar('fee_currency', { length: 3 }),
    autoReload: varchar('auto_reload', { length: 8 }).default('UNKNOWN').notNull(),
    billingStatus: varchar('billing_status', { length: 24 }).default('UNKNOWN').notNull(),
    source: varchar('source', { length: 24 }).notNull(),
    observedAt: ts('observed_at').defaultNow().notNull(),
    createdBy: varchar('created_by', { length: 128 }).notNull(),
  },
  (t) => [index('api_credit_balances_account_idx').on(t.accountId, t.observedAt)],
)

export const apiRoutingPolicies = pgTable(
  'api_routing_policies',
  {
    id: id(),
    environment: env(),
    operation: varchar('operation', { length: 48 }).notNull(),
    mode: varchar('mode', { length: 48 }).default('FREE_ONLY').notNull(),
    providerOrder: list('provider_order'),
    allowVoiceChange: boolean('allow_voice_change').default(false).notNull(),
    maxAttempts: integer('max_attempts').default(2).notNull(),
    enabled: boolean('enabled').default(false).notNull(),
    updatedBy: varchar('updated_by', { length: 128 }).notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('api_routing_policies_op_uidx').on(t.environment, t.operation)],
)

/** Tekrar saldırısı koruması: (servis, nonce) bir kez kabul edilir. */
export const apiServiceNonces = pgTable(
  'api_service_nonces',
  {
    serviceId: varchar('service_id', { length: 64 }).notNull(),
    nonce: varchar('nonce', { length: 64 }).notNull(),
    expiresAt: ts('expires_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.serviceId, t.nonce] }), index('api_service_nonces_exp_idx').on(t.expiresAt)],
)

export const apiHealthChecks = pgTable(
  'api_health_checks',
  {
    id: id(),
    accountId: varchar('account_id', { length: 64 }).notNull().references(() => apiProviderAccounts.id),
    kind: varchar('kind', { length: 24 }).notNull(),
    status: varchar('status', { length: 32 }).notNull(),
    httpStatus: integer('http_status'),
    latencyMs: integer('latency_ms'),
    detail: varchar('detail', { length: 240 }),
    createdAt: createdAt(),
  },
  (t) => [index('api_health_checks_account_idx').on(t.accountId, t.createdAt)],
)

export const apiAlerts = pgTable(
  'api_alerts',
  {
    id: id(),
    dedupeKey: varchar('dedupe_key', { length: 200 }).notNull(),
    type: varchar('type', { length: 40 }).notNull(),
    severity: varchar('severity', { length: 12 }).notNull(),
    message: varchar('message', { length: 400 }).notNull(),
    providerId: varchar('provider_id', { length: 64 }),
    resourceId: varchar('resource_id', { length: 64 }),
    status: varchar('status', { length: 12 }).default('OPEN').notNull(),
    count: integer('count').default(1).notNull(),
    acknowledgedBy: varchar('acknowledged_by', { length: 128 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('api_alerts_dedupe_uidx').on(t.dedupeKey), index('api_alerts_status_idx').on(t.status, t.updatedAt)],
)

export const apiAuditEvents = pgTable(
  'api_audit_events',
  {
    id: id(),
    actor: varchar('actor', { length: 128 }).notNull(),
    actorType: varchar('actor_type', { length: 12 }).notNull(),
    action: varchar('action', { length: 64 }).notNull(),
    resourceType: varchar('resource_type', { length: 32 }).notNull(),
    resourceId: varchar('resource_id', { length: 128 }).notNull(),
    environment: varchar('environment', { length: 16 }),
    before: jsonb('before').$type<Record<string, unknown>>(),
    after: jsonb('after').$type<Record<string, unknown>>(),
    outcome: varchar('outcome', { length: 16 }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('api_audit_events_created_idx').on(t.createdAt), index('api_audit_events_resource_idx').on(t.resourceType, t.resourceId)],
)

/** Üretilmiş sesin önbellek kaydı; dosya nahaber-media (R2) içindedir. */
export const apiMediaCache = pgTable(
  'api_media_cache',
  {
    cacheKey: varchar('cache_key', { length: 64 }).primaryKey(),
    tenant: varchar('tenant', { length: 64 }).notNull(),
    environment: env(),
    providerId: varchar('provider_id', { length: 64 }).notNull(),
    modelId: varchar('model_id', { length: 160 }).notNull(),
    voiceId: varchar('voice_id', { length: 200 }).notNull(),
    storageKey: text('storage_key').notNull(),
    contentType: varchar('content_type', { length: 64 }).notNull(),
    bytes: integer('bytes').notNull(),
    unit: varchar('unit', { length: 24 }).notNull(),
    units: amount('units').notNull(),
    hits: integer('hits').default(0).notNull(),
    createdAt: createdAt(),
    lastHitAt: ts('last_hit_at'),
  },
  (t) => [index('api_media_cache_created_idx').on(t.createdAt)],
)

export const apiCenterSettings = pgTable('api_center_settings', {
  key: varchar('key', { length: 64 }).primaryKey(),
  value: jsonb('value').$type<unknown>().notNull(),
  updatedBy: varchar('updated_by', { length: 128 }).notNull(),
  updatedAt: updatedAt(),
})
