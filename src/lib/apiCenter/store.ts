/** API Merkezi veritabanı erişimi (gateway tarafı). Şifreli değer yalnız `openCredential` içinde açılır. */
import 'server-only'
import { randomUUID } from 'node:crypto'
import { and, eq, inArray, or, sql } from 'drizzle-orm'
import { getDb } from '@/db'
import {
  apiAlerts, apiAuditEvents, apiCenterSettings, apiConnectedServices, apiCredentials, apiCredentialVersions, apiGatewayRequests, apiMediaCache,
  apiModels, apiPricingVersions, apiProviderAccounts, apiProviders, apiQuotaPolicies, apiRoutingPolicies, apiServiceNonces, apiVoices,
} from '@/db/schema/apiCenter'
import { redactSecrets } from '@/lib/social/redact'
import { getMediaAdapter, mediaAdapterIds } from './adapters/media'
import { adapterIds, getTtsAdapter } from './adapters/tts'
import { UNUSABLE_PROVIDERS, usableModel } from './providerCatalog'
import type { PolicyRow, QuotaState, Snapshot } from './router'
import { ApiCenterError, isMediaOperation, type ApiEnvironment } from './types'
import { openSecret } from './vault'

export const newId = (prefix: string) => `${prefix}_${randomUUID().replace(/-/g, '')}`

export async function rows<T = Record<string, unknown>>(query: ReturnType<typeof sql>): Promise<T[]> {
  const r = (await getDb().execute(query)) as unknown as { rows?: T[] } | T[]
  return Array.isArray(r) ? r : (r.rows ?? [])
}
async function fn<T>(query: ReturnType<typeof sql>): Promise<T> {
  return (await rows<{ r: T }>(query))[0]?.r
}

export type Settings = {
  quotaWarnPercents: number[]
  expiryWarnDays: number
  circuitFailureThreshold: number
  eventRetentionDays: number
  cacheEnabled: boolean
  staleAfterHours: number
  unusualTrafficPerHour: number
}
export const DEFAULT_SETTINGS: Settings = {
  quotaWarnPercents: [70, 90, 100], expiryWarnDays: 14, circuitFailureThreshold: 3, eventRetentionDays: 180, cacheEnabled: true, staleAfterHours: 48, unusualTrafficPerHour: 500,
}
export async function getSettings(): Promise<Settings> {
  const [row] = await getDb().select().from(apiCenterSettings).where(eq(apiCenterSettings.key, 'general')).limit(1)
  return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<Settings>) ?? {}) }
}

export async function quotaStates(policies: Pick<PolicyRow, 'id'>[]): Promise<Record<string, QuotaState & { periodStart: string | null; periodEnd: string | null; externalAt: string | null; externalSource: string | null }>> {
  if (!policies.length) return {}
  const list = await rows<Record<string, unknown>>(
    sql`SELECT p.id, s.* FROM api_quota_policies p, LATERAL api_center_quota_state(p.id) s WHERE p.id IN (${sql.join(policies.map((p) => sql`${p.id}`), sql`, `)})`,
  )
  const iso = (x: unknown) => (x ? new Date(x as string).toISOString() : null)
  return Object.fromEntries(
    list.map((r) => [
      String(r.id),
      {
        used: Number(r.used ?? 0), reserved: Number(r.reserved ?? 0), effectiveUsed: Number(r.effective_used ?? 0),
        externalUsed: r.external_used === null ? null : Number(r.external_used), externalAt: iso(r.external_at), externalSource: (r.external_source as string) ?? null,
        periodStart: iso(r.period_start), periodEnd: iso(r.period_end),
      },
    ]),
  )
}

export async function loadSnapshot(environment: ApiEnvironment, operation: string): Promise<Snapshot> {
  const db = getDb()
  const category = operation.split('.')[0]
  const media = isMediaOperation(operation)
  // Medya işi: kendi kategorisindekiler ve bu işlem için modeli olan başka kategorideki sağlayıcılar (ör. Cloudflare).
  const all = await db.select().from(apiProviders).where(media
    ? or(eq(apiProviders.category, category), inArray(apiProviders.id, db.select({ id: apiModels.providerId }).from(apiModels).where(eq(apiModels.operation, operation))))
    : eq(apiProviders.category, category))
  const providers = all.filter((p) => !UNUSABLE_PROVIDERS.has(p.id))
  const ids = providers.map((p) => p.id)
  if (!ids.length) return { providers, accounts: [], credentials: [], models: [], voices: [], policies: [], prices: [], states: {}, adapters: {} }
  const [accounts, creds, models, voices, policies, prices] = await Promise.all([
    db.select().from(apiProviderAccounts).where(and(inArray(apiProviderAccounts.providerId, ids), eq(apiProviderAccounts.environment, environment))),
    db.select({ c: apiCredentials, activeVersionId: apiCredentialVersions.id }).from(apiCredentials)
      .leftJoin(apiCredentialVersions, and(eq(apiCredentialVersions.credentialId, apiCredentials.id), eq(apiCredentialVersions.state, 'ACTIVE')))
      .where(eq(apiCredentials.environment, environment)),
    db.select().from(apiModels).where(and(inArray(apiModels.providerId, ids), eq(apiModels.operation, operation))),
    db.select().from(apiVoices).where(inArray(apiVoices.providerId, ids)),
    db.select().from(apiQuotaPolicies).where(and(inArray(apiQuotaPolicies.providerId, ids), eq(apiQuotaPolicies.enabled, true))),
    db.select().from(apiPricingVersions).where(inArray(apiPricingVersions.providerId, ids)),
  ])
  return {
    providers, accounts, models: models.filter((m) => usableModel(m.providerId, m.modelId)), voices, policies, prices,
    credentials: creds.map((r) => ({ ...r.c, activeVersionId: r.activeVersionId })),
    states: await quotaStates(policies),
    adapters: media ? Object.fromEntries(mediaAdapterIds().map((id) => [id, { onlyModels: getMediaAdapter(id)!.models, voiceRequired: false }])) : Object.fromEntries(adapterIds().map((id) => {
      const a = getTtsAdapter(id)!
      return [id, { onlyModels: a.onlyModels, voiceRequired: a.voiceRequired, maxBytes: a.maxBytes }]
    })),
  }
}

export async function loadRoutingPolicy(environment: ApiEnvironment, operation: string) {
  const [r] = await getDb().select().from(apiRoutingPolicies).where(and(eq(apiRoutingPolicies.environment, environment), eq(apiRoutingPolicies.operation, operation))).limit(1)
  return r ?? null
}

/** Tek bir sürümü açar. Ortam, hesap ve durum yeniden denetlenir; iptal edilen anahtar anında düşer. */
export async function openCredential(credentialId: string, environment: ApiEnvironment, want: 'ACTIVE' | { versionId: string }): Promise<{ secret: string; versionId: string }> {
  const [r] = await getDb().select({ v: apiCredentialVersions, c: apiCredentials }).from(apiCredentialVersions)
    .innerJoin(apiCredentials, eq(apiCredentials.id, apiCredentialVersions.credentialId))
    .where(and(
      eq(apiCredentialVersions.credentialId, credentialId), eq(apiCredentials.environment, environment),
      want === 'ACTIVE' ? and(eq(apiCredentialVersions.state, 'ACTIVE'), eq(apiCredentials.status, 'ACTIVE')) : and(eq(apiCredentialVersions.id, want.versionId), inArray(apiCredentialVersions.state, ['STAGED', 'ACTIVE'])),
    )).limit(1)
  if (!r?.v.secretSealed) throw new ApiCenterError('NOT_CONFIGURED', 409, 'Kullanılabilir anahtar yok.')
  return { versionId: r.v.id, secret: openSecret(r.v.secretSealed, { kind: 'credential', id: r.v.id, version: r.v.version, environment }) }
}

// ── Defter ────────────────────────────────────────────────────────────────
export type UsageEventInput = {
  id: string; request_id: string; attempt: number; environment: ApiEnvironment; service_id: string; purpose?: string | null; is_test: boolean
  category: string; operation: string; provider_id?: string | null; account_id?: string | null; credential_id?: string | null; model_id?: string | null
  voice_id?: string | null; input_size?: number; unit?: string | null; units_estimated?: number | null; cost_estimated?: number | null; currency?: string | null
  pricing_version_id?: string | null; is_free?: boolean | null; fallback_from?: string | null; status?: string; error_category?: string | null; http_status?: number | null
}
export type ReserveResult = { ok: true } | { ok: false; reason: string; policyId?: string; resetsAt?: string | null }

export const reserve = (e: UsageEventInput, items: Array<{ policyId: string; amount: number }>, ttlSeconds: number) =>
  fn<ReserveResult>(sql`SELECT api_center_reserve(${JSON.stringify(e)}::jsonb, ${JSON.stringify(items)}::jsonb, ${ttlSeconds}::int) AS r`)

export const finalize = (eventId: string, status: 'SUCCEEDED' | 'FAILED' | 'UNCERTAIN', actual: Record<string, number>, fields: Record<string, unknown>) =>
  fn<{ ok: boolean; applied?: boolean; status?: string }>(sql`SELECT api_center_finalize(${eventId}, ${status}, ${JSON.stringify(actual)}::jsonb, ${JSON.stringify(fields)}::jsonb) AS r`)

export const recordTerminal = (e: UsageEventInput & { status: 'CACHE_HIT' | 'DENIED' }) => fn<boolean>(sql`SELECT api_center_record(${JSON.stringify(e)}::jsonb) AS r`)
export const sweep = (retentionDays: number) => fn<Record<string, number>>(sql`SELECT api_center_sweep(${retentionDays}::int) AS r`)

// ── Servis isteği / idempotency ───────────────────────────────────────────
export async function getService(id: string) {
  const [r] = await getDb().select().from(apiConnectedServices).where(eq(apiConnectedServices.id, id)).limit(1)
  return r ?? null
}
export async function claimNonce(serviceId: string, nonce: string, expiresAt: Date): Promise<boolean> {
  const r = await getDb().insert(apiServiceNonces).values({ serviceId, nonce, expiresAt }).onConflictDoNothing().returning({ n: apiServiceNonces.nonce })
  return r.length === 1
}
export async function claimRequest(v: { id: string; serviceId: string; idempotencyKey: string; requestHash: string; operation: string }) {
  const db = getDb()
  const created = await db.insert(apiGatewayRequests).values(v).onConflictDoNothing().returning({ id: apiGatewayRequests.id })
  if (created.length) return { created: true as const }
  const [existing] = await db.select().from(apiGatewayRequests).where(and(eq(apiGatewayRequests.serviceId, v.serviceId), eq(apiGatewayRequests.idempotencyKey, v.idempotencyKey))).limit(1)
  return { created: false as const, existing }
}
/** Dış çağrı hiç yapılmadan reddedilen istek aynı anahtarla yeniden denenebilir. */
export const releaseRequest = (id: string) => getDb().delete(apiGatewayRequests).where(eq(apiGatewayRequests.id, id))
export const completeRequest = (id: string, status: 'SUCCEEDED' | 'FAILED' | 'UNCERTAIN', result: Record<string, unknown>) =>
  getDb().update(apiGatewayRequests).set({ status, result, updatedAt: new Date() }).where(eq(apiGatewayRequests.id, id))

export const touchService = (id: string, success: boolean) =>
  getDb().update(apiConnectedServices).set({ lastSeenAt: new Date(), ...(success ? { lastSuccessAt: new Date() } : {}) }).where(eq(apiConnectedServices.id, id))

// ── Hesap sağlığı: devre kesici ───────────────────────────────────────────
export async function noteAccountResult(accountId: string, credentialId: string, r: { ok: boolean; latencyMs?: number; breaker: boolean }, threshold: number): Promise<void> {
  if (r.ok) {
    const ms = Math.round(r.latencyMs ?? 0)
    await Promise.all([
      rows(sql`UPDATE api_provider_accounts SET circuit_failures = 0, circuit_open_until = NULL, last_used_at = now(), last_success_at = now(),
                 avg_latency_ms = CASE WHEN avg_latency_ms IS NULL THEN ${ms}::int ELSE round(avg_latency_ms * 0.8 + ${ms}::int * 0.2)::int END WHERE id = ${accountId}`),
      rows(sql`UPDATE api_credentials SET last_used_at = now() WHERE id = ${credentialId}`),
    ])
    return
  }
  // Üst üste N arızada devre açılır; süre her yeni arızada ikiye katlanır (30 sn → en çok 30 dk).
  await rows(sql`UPDATE api_provider_accounts SET last_used_at = now(),
      circuit_failures = circuit_failures + ${r.breaker ? 1 : 0}::int,
      circuit_open_until = CASE WHEN ${r.breaker}::boolean AND circuit_failures + 1 >= ${threshold}::int
        THEN now() + make_interval(secs => least(30 * power(2, least(circuit_failures + 1 - ${threshold}::int, 10)), 1800)) ELSE circuit_open_until END
    WHERE id = ${accountId}`)
}
export const markCredentialInvalid = (id: string) =>
  getDb().update(apiCredentials).set({ status: 'INVALID', updatedAt: new Date() }).where(and(eq(apiCredentials.id, id), eq(apiCredentials.status, 'ACTIVE')))

export const markAdapterVerified = (providerId: string) =>
  rows(sql`UPDATE api_providers SET adapter_verified_at = now() WHERE id = ${providerId} AND adapter_verified_at IS NULL`)

// ── Önbellek ──────────────────────────────────────────────────────────────
export async function findCached(cacheKey: string, tenant: string) {
  const [r] = await getDb().select().from(apiMediaCache).where(and(eq(apiMediaCache.cacheKey, cacheKey), eq(apiMediaCache.tenant, tenant))).limit(1)
  return r ?? null
}
export const noteCacheHit = (cacheKey: string) => rows(sql`UPDATE api_media_cache SET hits = hits + 1, last_hit_at = now() WHERE cache_key = ${cacheKey}`)
export const saveCached = (v: typeof apiMediaCache.$inferInsert) => getDb().insert(apiMediaCache).values(v).onConflictDoNothing()

// ── Uyarı ve denetim kaydı ────────────────────────────────────────────────
export async function raiseAlert(a: { dedupeKey: string; type: string; severity: 'INFO' | 'WARNING' | 'CRITICAL'; message: string; providerId?: string | null; resourceId?: string | null }): Promise<void> {
  await rows(sql`INSERT INTO api_alerts(id, dedupe_key, type, severity, message, provider_id, resource_id)
    VALUES (${newId('alr')}, ${a.dedupeKey.slice(0, 200)}, ${a.type}, ${a.severity}, ${a.message.slice(0, 400)}, ${a.providerId ?? null}, ${a.resourceId ?? null})
    ON CONFLICT (dedupe_key) DO UPDATE SET count = api_alerts.count + 1, updated_at = now(), message = EXCLUDED.message, severity = EXCLUDED.severity,
      status = CASE WHEN api_alerts.status = 'RESOLVED' THEN 'OPEN' ELSE api_alerts.status END`)
}

export type AuditInput = {
  actor: string; actorType: 'USER' | 'SERVICE' | 'SYSTEM'; action: string; resourceType: string; resourceId: string
  environment?: string | null; before?: Record<string, unknown> | null; after?: Record<string, unknown> | null; outcome: 'SUCCESS' | 'DENIED' | 'FAILED'
}
export const auditValues = (a: AuditInput): typeof apiAuditEvents.$inferInsert => ({
  id: newId('aud'), actor: a.actor, actorType: a.actorType, action: a.action, resourceType: a.resourceType, resourceId: a.resourceId.slice(0, 128),
  environment: a.environment ?? null, outcome: a.outcome,
  before: a.before ? (redactSecrets(a.before) as Record<string, unknown>) : null,
  after: a.after ? (redactSecrets(a.after) as Record<string, unknown>) : null,
})
export const audit = (a: AuditInput) => getDb().insert(apiAuditEvents).values(auditValues(a))

export const openAlertCount = async () => Number((await rows<{ n: string }>(sql`SELECT count(*) AS n FROM ${apiAlerts} WHERE status = 'OPEN'`))[0]?.n ?? 0)
