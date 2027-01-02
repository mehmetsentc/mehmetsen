import 'server-only'
import { and, desc, eq, gte, inArray, lte, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/db'
import {
  apiAlerts, apiAuditEvents, apiCenterSettings, apiConnectedServices, apiCredentials, apiCreditBalances, apiMediaCache, apiModels, apiPricingVersions, apiProviderAccounts, apiProviders, apiQuotaPolicies, apiRoutingPolicies, apiUsageEvents,
} from '@/db/schema/apiCenter'
import { isR2Configured } from '@/lib/storage'
import { apiCenterFlags, isAutoRoutingEnabled, isPaidRoutingEnabled } from '../flags'
import { legacyInventory } from '../legacyInventory'
import { hiddenProviders } from './retired'
import { evaluateAlerts } from '../maintenance'
import { rankCandidates } from '../router'
import * as store from '../store'
import { ApiCenterError, ENVIRONMENTS, METRICS, OPERATIONS, PERIODS, QUOTA_SCOPES, RATE_PERIODS, ROUTING_MODES, type Measured, type RoutingMode } from '../types'
import { vaultStatus } from '../vault'
import { adapterState, credentialColumns } from './providers'
import { changes, dateSchema, envSchema, httpsUrl, idSchema, modelIdSchema, notFound, parse, reqText, type Handler } from './shared'

const TZ = 'Europe/Istanbul'
const none: Measured = { value: null, state: 'NOT_MEASURED' }
const unknown: Measured = { value: null, state: 'UNKNOWN' }
const todayTr = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())

const sums = sql`coalesce(sum(requests),0)::float8 AS requests, coalesce(sum(succeeded),0)::float8 AS succeeded, coalesce(sum(failed),0)::float8 AS failed, coalesce(sum(denied),0)::float8 AS denied,
  coalesce(sum(rate_limited),0)::float8 AS rate_limited, coalesce(sum(auth_errors),0)::float8 AS auth_errors, coalesce(sum(cache_hits),0)::float8 AS cache_hits,
  sum(latency_ms_sum)::float8 / nullif(sum(latency_count),0) AS avg_latency`
type Sums = { requests: number; succeeded: number; failed: number; denied: number; rate_limited: number; auth_errors: number; cache_hits: number; avg_latency: number | null }
/** Dış çağrı = başarılı + hatalı. Ret ve önbellek isabeti çağrı sayılmaz. */
const calls = (s?: Sums) => (s ? s.succeeded + s.failed : 0)
const rate = (s?: Sums): Measured => (calls(s) > 0 ? { value: s!.succeeded / calls(s), state: 'MEASURED' } : none)

const eventFilters = (q: URLSearchParams): SQL | undefined => {
  const f: SQL[] = []
  const pick = (k: string) => q.get(k)?.slice(0, 200) || null
  const from = pick('from'), to = pick('to')
  if (from && !Number.isNaN(Date.parse(from))) f.push(gte(apiUsageEvents.createdAt, new Date(from)))
  if (to && !Number.isNaN(Date.parse(to))) f.push(lte(apiUsageEvents.createdAt, new Date(to)))
  const provider = pick('provider'), service = pick('service'), status = pick('status'), environment = pick('environment'), before = pick('before')
  if (provider) f.push(eq(apiUsageEvents.providerId, provider))
  if (service) f.push(eq(apiUsageEvents.serviceId, service))
  if (status) f.push(eq(apiUsageEvents.status, status))
  if (environment) f.push(eq(apiUsageEvents.environment, environment))
  if (before && !Number.isNaN(Date.parse(before))) f.push(lte(apiUsageEvents.createdAt, new Date(Date.parse(before) - 1)))
  return f.length ? and(...f) : undefined
}

const GROUPS = { provider: sql`provider_id`, model: sql`provider_id || ' / ' || model_id`, category: sql`category`, service: sql`service_id`, day: sql`day::text`, week: sql`to_char(day, 'IYYY-"W"IW')`, month: sql`to_char(day, 'YYYY-MM')`, plan: sql`CASE WHEN provider_id = '' THEN 'ret' WHEN is_free THEN 'ücretsiz' ELSE 'ücretli' END` } as const

async function usageReport(q: URLSearchParams) {
  const group = (q.get('group') ?? 'provider') as keyof typeof GROUPS
  if (!(group in GROUPS)) throw new ApiCenterError('INVALID_REQUEST', 400, 'Geçersiz gruplama.')
  const isDay = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null)
  const to = isDay(q.get('to')) ?? todayTr()
  const from = isDay(q.get('from')) ?? new Date(Date.parse(to) - 29 * 86_400_000).toISOString().slice(0, 10)
  const includeTests = q.get('tests') === '1'
  const where = sql`day BETWEEN ${from}::date AND ${to}::date ${includeTests ? sql`` : sql`AND NOT is_test`}`
  const g = GROUPS[group]
  const [rows, units] = await Promise.all([
    store.rows<Sums & { key: string }>(sql`SELECT ${g} AS key, ${sums} FROM api_usage_daily WHERE ${where} GROUP BY 1 ORDER BY requests DESC, 1 LIMIT 400`),
    // Birimler ve para birimleri asla birbirine toplanmaz.
    store.rows<{ key: string; unit: string; currency: string; units_actual: number; units_estimated: number; units_saved: number; cost_actual: number; cost_estimated: number }>(sql`
      SELECT ${g} AS key, unit, currency, sum(units_actual)::float8 AS units_actual, sum(units_estimated)::float8 AS units_estimated, sum(units_saved)::float8 AS units_saved, sum(cost_actual)::float8 AS cost_actual, sum(cost_estimated)::float8 AS cost_estimated
        FROM api_usage_daily WHERE ${where} AND unit <> '' GROUP BY 1, 2, 3 LIMIT 2000`),
  ])
  return { group, from, to, rows: rows.map((r) => ({ ...r, units: units.filter((u) => u.key === r.key) })) }
}

const quotaFields = {
  name: reqText(160), scope: z.enum(QUOTA_SCOPES), accountIds: z.array(idSchema).max(50), credentialIds: z.array(idSchema).max(50), modelIds: z.array(modelIdSchema).max(100), metric: z.enum(METRICS), period: z.enum(PERIODS),
  timezone: z.string().max(64).refine((tz) => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true } catch { return false } }), anchorAt: dateSchema.nullish(), windowSeconds: z.number().int().positive().max(90 * 86_400).nullish(),
  limitAmount: z.number().min(0).max(1e15), hard: z.boolean(), validUntil: dateSchema.nullish(), sourceUrl: httpsUrl.nullish(), enabled: z.boolean(),
}
function checkQuota(q: { period: string; anchorAt?: Date | null; windowSeconds?: number | null }) {
  if (['SUBSCRIPTION', 'CUSTOM'].includes(q.period) && !q.anchorAt) throw new ApiCenterError('INVALID_REQUEST', 400, 'Bu dönem için başlangıç tarihi gerekli.')
  if (['ROLLING', 'CUSTOM'].includes(q.period) && !q.windowSeconds) throw new ApiCenterError('INVALID_REQUEST', 400, 'Bu dönem için pencere süresi gerekli.')
}

const csvCell = (v: unknown) => {
  let s = v === null || v === undefined ? '' : v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : String(v)
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export const toCsv = (rows: Record<string, unknown>[]) => (rows.length ? [Object.keys(rows[0]).join(','), ...rows.map((r) => Object.values(r).map(csvCell).join(','))].join('\r\n') : '')

export const reportHandlers: Handler[] = [
  {
    method: 'GET', path: 'overview',
    run: async () => {
      const db = getDb()
      const today = todayTr()
      const month = today.slice(0, 7)
      const live = sql`NOT is_test`
      const [everyProvider, hidden, accounts, creds, models, everyPolicy, balances, settings, services, openAlerts, t, m, all, byProvider, byService, units, costs, last, openEvents, paidMonth] = await Promise.all([
        db.select().from(apiProviders), hiddenProviders(), db.select().from(apiProviderAccounts), db.select(credentialColumns).from(apiCredentials), db.select({ providerId: apiModels.providerId, freeStatus: apiModels.freeStatus }).from(apiModels),
        db.select().from(apiQuotaPolicies).where(eq(apiQuotaPolicies.enabled, true)), db.select().from(apiCreditBalances).orderBy(desc(apiCreditBalances.observedAt)).limit(300), store.getSettings(),
        db.select({ id: apiConnectedServices.id, name: apiConnectedServices.name }).from(apiConnectedServices), store.openAlertCount(),
        store.rows<Sums>(sql`SELECT ${sums} FROM api_usage_daily WHERE ${live} AND day = ${today}::date`), store.rows<Sums>(sql`SELECT ${sums} FROM api_usage_daily WHERE ${live} AND to_char(day,'YYYY-MM') = ${month}`), store.rows<Sums>(sql`SELECT ${sums} FROM api_usage_daily WHERE ${live}`),
        store.rows<Sums & { provider_id: string }>(sql`SELECT provider_id, ${sums} FROM api_usage_daily WHERE ${live} AND provider_id <> '' AND day > ${today}::date - 30 GROUP BY 1`),
        store.rows<Sums & { service_id: string }>(sql`SELECT service_id, ${sums} FROM api_usage_daily WHERE ${live} AND day > ${today}::date - 30 GROUP BY 1 ORDER BY requests DESC LIMIT 20`),
        store.rows<{ unit: string; today: number; month: number; total: number; saved: number }>(sql`SELECT unit, coalesce(sum(greatest(units_actual, units_estimated)) FILTER (WHERE day = ${today}::date),0)::float8 AS today, coalesce(sum(greatest(units_actual, units_estimated)) FILTER (WHERE to_char(day,'YYYY-MM') = ${month}),0)::float8 AS month, sum(greatest(units_actual, units_estimated))::float8 AS total, sum(units_saved)::float8 AS saved FROM api_usage_daily WHERE unit <> '' GROUP BY 1 ORDER BY 1`),
        store.rows<{ currency: string; actual: number; estimated: number; actual_rows: number }>(sql`SELECT currency, sum(cost_actual)::float8 AS actual, sum(cost_estimated)::float8 AS estimated, count(*) FILTER (WHERE cost_actual > 0)::int AS actual_rows FROM api_usage_daily WHERE currency <> '' AND to_char(day,'YYYY-MM') = ${month} GROUP BY 1`),
        store.rows<{ provider_id: string; created_at: string }>(sql`SELECT provider_id, created_at FROM api_usage_events WHERE provider_id IS NOT NULL AND status NOT IN ('DENIED','CACHE_HIT') ORDER BY created_at DESC LIMIT 1`),
        store.rows<{ status: string; n: number }>(sql`SELECT status, count(*)::int AS n FROM api_usage_events WHERE status IN ('RESERVED','UNCERTAIN') GROUP BY 1`),
        store.rows<{ paid: number; rows: number }>(sql`SELECT coalesce(sum(requests) FILTER (WHERE NOT is_free),0)::int AS paid, count(*)::int AS rows FROM api_usage_daily WHERE ${live} AND provider_id <> '' AND to_char(day,'YYYY-MM') = ${month}`),
      ])
      const providers = everyProvider.filter((p) => !hidden.has(p.id))
      const policies = everyPolicy.filter((p) => !p.providerId || !hidden.has(p.providerId))
      const states = await store.quotaStates(policies)
      const acc = (id: string) => accounts.filter((a) => a.providerId === id)
      const active = providers.filter((p) => p.enabled && acc(p.id).some((a) => a.enabled && creds.some((c) => c.accountId === a.id && c.status === 'ACTIVE')))
      const broken = providers.filter((p) => acc(p.id).some((a) => (a.lastHealthStatus && a.lastHealthStatus !== 'OK') || (a.circuitOpenUntil && a.circuitOpenUntil.getTime() > Date.now())))
      const free = providers.filter((p) => models.some((x) => x.providerId === p.id && ['FREE', 'FREE_QUOTA', 'CREDIT'].includes(x.freeStatus)))
      const measuredCount = (v: number, total: number): Measured => (total > 0 ? { value: v, state: 'MEASURED' } : none)
      const any = calls(all[0]) + (all[0]?.denied ?? 0) + (all[0]?.cache_hits ?? 0)
      const name = (id: string) => everyProvider.find((p) => p.id === id)?.name ?? id
      const latest = new Map<string, (typeof balances)[number]>()
      for (const b of balances) if (!latest.has(`${b.accountId}:${b.kind}:${b.unit}`)) latest.set(`${b.accountId}:${b.kind}:${b.unit}`, b)
      const stale = (d: Date) => Date.now() - d.getTime() > settings.staleAfterHours * 3_600_000
      const quotaRows = policies.filter((p) => p.providerId && !RATE_PERIODS.includes(p.period) && p.limitAmount > 0).map((p) => ({
        id: p.id, provider: name(p.providerId!), name: p.name, metric: p.metric, limit: p.limitAmount, verified: Boolean(p.verifiedAt), used: states[p.id]?.effectiveUsed ?? 0, reserved: states[p.id]?.reserved ?? 0, resetsAt: states[p.id]?.periodEnd ?? null,
        ratio: ((states[p.id]?.effectiveUsed ?? 0) + (states[p.id]?.reserved ?? 0)) / p.limitAmount,
      }))
      const lastOk = accounts.filter((a) => a.lastSuccessAt || (a.lastHealthStatus === 'OK' && a.lastHealthAt)).map((a) => ({ provider: name(a.providerId), at: new Date(Math.max(a.lastSuccessAt?.getTime() ?? 0, a.lastHealthStatus === 'OK' ? (a.lastHealthAt?.getTime() ?? 0) : 0)).toISOString() })).sort((a, b) => b.at.localeCompare(a.at))[0] ?? null
      return {
        generatedAt: new Date().toISOString(), timezone: TZ, flags: apiCenterFlags(), vault: vaultStatus(),
        providers: {
          total: providers.length, active: active.length, passive: providers.length - active.length, broken: broken.length, free: free.length, paid: providers.filter((p) => models.some((x) => x.providerId === p.id && x.freeStatus === 'PAID')).length,
          pendingVerification: providers.filter((p) => adapterState(p) !== 'VERIFIED').length, notConfigured: providers.filter((p) => !acc(p.id).some((a) => creds.some((c) => c.accountId === a.id && c.status === 'ACTIVE'))).length,
        },
        calls: {
          today: measuredCount(calls(t[0]), any), month: measuredCount(calls(m[0]), any), succeededMonth: measuredCount(m[0]?.succeeded ?? 0, any), failedMonth: measuredCount(m[0]?.failed ?? 0, any), deniedMonth: measuredCount(m[0]?.denied ?? 0, any),
          rateLimitedMonth: measuredCount(m[0]?.rate_limited ?? 0, any), authErrorsMonth: measuredCount(m[0]?.auth_errors ?? 0, any), cacheHitsMonth: measuredCount(m[0]?.cache_hits ?? 0, any),
          successRateMonth: rate(m[0]), avgLatencyMonth: m[0]?.avg_latency != null ? ({ value: Math.round(m[0].avg_latency), state: 'MEASURED' } as Measured) : none,
        },
        open: { reserved: openEvents.find((e) => e.status === 'RESERVED')?.n ?? 0, uncertain: openEvents.find((e) => e.status === 'UNCERTAIN')?.n ?? 0 },
        units,
        /** Ücretli sayılan istekler (bu ay, sınama hariç). Hiç kullanım kaydı yoksa 0 değil «ölçülmedi». */
        paidCallsMonth: measuredCount(paidMonth[0]?.paid ?? 0, paidMonth[0]?.rows ?? 0),
        costs: { month, rows: costs.map((c) => ({ currency: c.currency, actual: c.actual_rows > 0 ? ({ value: c.actual, state: 'PROVIDER_CONFIRMED' } as Measured) : unknown, estimated: { value: c.estimated, state: 'ESTIMATED' } as Measured })) },
        credits: [...latest.values()].map((b) => ({ provider: name(accounts.find((a) => a.id === b.accountId)?.providerId ?? ''), kind: b.kind, unit: b.unit, granted: b.granted, recurring: b.recurring, remaining: { value: b.remaining, state: b.remaining === null ? 'UNKNOWN' : stale(b.observedAt) ? 'STALE' : b.source, at: b.observedAt.toISOString() }, renewsAt: b.renewsAt, expiresAt: b.expiresAt })),
        nearlyExhausted: quotaRows.filter((q) => q.ratio >= Math.min(...settings.quotaWarnPercents) / 100).sort((a, b) => b.ratio - a.ratio).slice(0, 10),
        upcomingResets: quotaRows.filter((q) => q.resetsAt).sort((a, b) => a.resetsAt!.localeCompare(b.resetsAt!)).slice(0, 8),
        byProvider: byProvider.map((r) => ({ id: r.provider_id, name: name(r.provider_id), calls: calls(r), successRate: rate(r), avgLatency: r.avg_latency })),
        byService: byService.map((r) => ({ id: r.service_id, name: services.find((s) => s.id === r.service_id)?.name ?? r.service_id, calls: calls(r), denied: r.denied, cacheHits: r.cache_hits })),
        lastUsed: last[0] ? { provider: name(last[0].provider_id), at: new Date(last[0].created_at).toISOString() } : null, lastSuccess: lastOk, openAlerts,
      }
    },
  },
  { method: 'GET', path: 'usage', run: async ({ query }) => ({ report: await usageReport(query) }) },
  {
    method: 'GET', path: 'usage/events',
    run: async ({ query }) => {
      const limit = Math.min(Math.max(Number(query.get('limit')) || 50, 1), 200)
      return { events: await getDb().select().from(apiUsageEvents).where(eventFilters(query)).orderBy(desc(apiUsageEvents.createdAt)).limit(limit) }
    },
  },
  {
    // Uzlaştırma: sağlayıcı panelinden bakılan sonuç elle işlenir.
    method: 'POST', path: 'usage/events/:id/resolve', reauth: true,
    run: async ({ params: [id], body, ctx }) => {
      const v = parse(z.object({ outcome: z.enum(['EXECUTED', 'NOT_EXECUTED']) }).strict(), body)
      const [e] = await getDb().select({ status: apiUsageEvents.status, environment: apiUsageEvents.environment }).from(apiUsageEvents).where(eq(apiUsageEvents.id, id)).limit(1)
      if (!e) throw notFound('Kayıt')
      if (e.status !== 'UNCERTAIN') throw new ApiCenterError('INVALID_STATE', 409, 'Yalnız belirsiz kayıtlar uzlaştırılır.')
      const r = await store.finalize(id, v.outcome === 'EXECUTED' ? 'SUCCEEDED' : 'FAILED', {}, {})
      await store.audit({ actor: ctx.uid, actorType: 'USER', action: 'usage.reconcile', resourceType: 'usage_event', resourceId: id, environment: e.environment, before: { status: e.status }, after: { outcome: v.outcome }, outcome: 'SUCCESS' })
      return { result: r }
    },
  },
  {
    method: 'GET', path: 'quotas',
    run: async () => {
      const db = getDb()
      const [quotas, providers, accounts, models, services] = await Promise.all([
        db.select().from(apiQuotaPolicies).orderBy(apiQuotaPolicies.providerId, apiQuotaPolicies.name), db.select({ id: apiProviders.id, name: apiProviders.name }).from(apiProviders),
        db.select({ id: apiProviderAccounts.id, label: apiProviderAccounts.label, providerId: apiProviderAccounts.providerId, environment: apiProviderAccounts.environment }).from(apiProviderAccounts),
        db.select({ modelId: apiModels.modelId, providerId: apiModels.providerId }).from(apiModels), db.select({ id: apiConnectedServices.id, name: apiConnectedServices.name }).from(apiConnectedServices),
      ])
      const states = await store.quotaStates(quotas)
      return { quotas: quotas.map((q) => ({ ...q, state: states[q.id] ?? null })), providers, accounts, models, services }
    },
  },
  {
    method: 'POST', path: 'quotas', reauth: true,
    run: async ({ body, ctx }) => {
      const v = parse(z.object({ providerId: idSchema.nullish(), serviceId: idSchema.nullish(), ...quotaFields, accountIds: quotaFields.accountIds.default([]), credentialIds: quotaFields.credentialIds.default([]), modelIds: quotaFields.modelIds.default([]), timezone: quotaFields.timezone.default('UTC'), hard: z.boolean().default(true), enabled: z.boolean().default(true) }).strict(), body)
      if (Boolean(v.providerId) === Boolean(v.serviceId)) throw new ApiCenterError('INVALID_REQUEST', 400, 'Sağlayıcı ya da servis seçin (yalnız biri).')
      checkQuota(v)
      const db = getDb()
      if (v.accountIds.length) {
        const own = await db.select({ id: apiProviderAccounts.id }).from(apiProviderAccounts).where(and(inArray(apiProviderAccounts.id, v.accountIds), eq(apiProviderAccounts.providerId, v.providerId ?? '')))
        if (own.length !== new Set(v.accountIds).size) throw new ApiCenterError('INVALID_REQUEST', 400, 'Hesap bu sağlayıcıya ait değil.')
      }
      const id = store.newId('qta')
      await db.batch([
        db.insert(apiQuotaPolicies).values({ ...v, id, source: 'MANUAL', createdBy: ctx.uid }),
        store.audit({ actor: ctx.uid, actorType: 'USER', action: 'quota.create', resourceType: 'quota', resourceId: id, after: { ...v }, outcome: 'SUCCESS' }),
      ])
      return { id }
    },
  },
  {
    method: 'PATCH', path: 'quotas/:id', reauth: true,
    run: async ({ params: [id], body, ctx }) => {
      const db = getDb()
      const [before] = await db.select().from(apiQuotaPolicies).where(eq(apiQuotaPolicies.id, id)).limit(1)
      if (!before) throw notFound('Kota')
      // Ölçü ve dönem değişmez: eski sayaç yeni kurala taşınmış gibi görünmesin. Yeni kota eklenir.
      const { metric: _m, period: _p, scope: _s, ...editable } = quotaFields
      const { confirmLimit, ...v } = parse(z.object({ ...editable, confirmLimit: z.boolean() }).partial().strict(), body)
      checkQuota({ period: before.period, anchorAt: v.anchorAt === undefined ? before.anchorAt : v.anchorAt, windowSeconds: v.windowSeconds === undefined ? before.windowSeconds : v.windowSeconds })
      const d = changes(before, v)
      const limitChanged = v.limitAmount !== undefined && v.limitAmount !== before.limitAmount
      const set = { ...v, ...(limitChanged ? { manualOverride: true, verifiedAt: null } : {}), ...(confirmLimit ? { verifiedAt: new Date(), source: 'MANUAL' } : {}), updatedAt: new Date() }
      await db.batch([
        db.update(apiQuotaPolicies).set(set).where(eq(apiQuotaPolicies.id, id)),
        store.audit({ actor: ctx.uid, actorType: 'USER', action: confirmLimit ? 'quota.confirm' : 'quota.update', resourceType: 'quota', resourceId: id, before: d.before, after: { ...d.after, confirmLimit: Boolean(confirmLimit) }, outcome: 'SUCCESS' }),
      ])
      return { ok: true }
    },
  },
  {
    // Sağlayıcı panelinde görülen kullanım. Yerel sayacı SIFIRLAMAZ, yanında tutulur.
    method: 'POST', path: 'quotas/:id/external', reauth: true,
    run: async ({ params: [id], body, ctx }) => {
      const v = parse(z.object({ used: z.number().min(0).max(1e15) }).strict(), body)
      const [p] = await getDb().select().from(apiQuotaPolicies).where(eq(apiQuotaPolicies.id, id)).limit(1)
      if (!p) throw notFound('Kota')
      if (['ROLLING', 'CONCURRENT', 'SECOND', 'MINUTE'].includes(p.period)) throw new ApiCenterError('INVALID_REQUEST', 400, 'Bu kota türünde sağlayıcı değeri girilmez.')
      await store.rows(sql`INSERT INTO api_quota_counters(policy_id, period_key, period_start, period_end, external_used, external_local_used, external_source, external_at)
        SELECT ${id}, s.period_key, s.period_start, s.period_end, ${v.used}::numeric, s.used, 'MANUAL', now() FROM api_center_quota_state(${id}) s
        ON CONFLICT (policy_id, period_key) DO UPDATE SET external_used = EXCLUDED.external_used, external_local_used = api_quota_counters.used, external_source = 'MANUAL', external_at = now(), updated_at = now()`)
      await store.audit({ actor: ctx.uid, actorType: 'USER', action: 'quota.external', resourceType: 'quota', resourceId: id, after: { used: v.used }, outcome: 'SUCCESS' })
      return { state: (await store.quotaStates([p]))[id] }
    },
  },
  {
    method: 'GET', path: 'balances',
    run: async () => {
      const db = getDb()
      const [balances, accounts, providers, prices, settings] = await Promise.all([
        db.select().from(apiCreditBalances).orderBy(desc(apiCreditBalances.observedAt)).limit(300), db.select({ id: apiProviderAccounts.id, label: apiProviderAccounts.label, providerId: apiProviderAccounts.providerId, environment: apiProviderAccounts.environment, planType: apiProviderAccounts.planType, overage: apiProviderAccounts.overage, freeOnly: apiProviderAccounts.freeOnly }).from(apiProviderAccounts),
        db.select({ id: apiProviders.id, name: apiProviders.name }).from(apiProviders), db.select().from(apiPricingVersions).orderBy(apiPricingVersions.providerId, desc(apiPricingVersions.effectiveFrom)), store.getSettings(),
      ])
      const costs = await store.rows(sql`SELECT to_char(day,'YYYY-MM') AS month, provider_id, currency, is_free, sum(cost_actual)::float8 AS actual, sum(cost_estimated)::float8 AS estimated FROM api_usage_daily WHERE currency <> '' GROUP BY 1,2,3,4 ORDER BY 1 DESC LIMIT 500`)
      return { balances: balances.map((b) => ({ ...b, stale: Date.now() - b.observedAt.getTime() > settings.staleAfterHours * 3_600_000 })), accounts, providers, prices, costs }
    },
  },
  {
    method: 'POST', path: 'balances',
    run: async ({ body, ctx }) => {
      const v = parse(z.object({
        accountId: idSchema, kind: z.enum(['FREE', 'TRIAL', 'PROMOTIONAL', 'PURCHASED']), unit: z.enum(METRICS), granted: z.number().min(0).nullish(), remaining: z.number().min(0).nullish(), recurring: z.boolean().nullish(), renewsAt: dateSchema.nullish(), expiresAt: dateSchema.nullish(),
        subscriptionFee: z.number().min(0).nullish(), feeCurrency: z.enum(['USD', 'EUR', 'TRY']).nullish(), autoReload: z.enum(['ON', 'OFF', 'UNKNOWN']).default('UNKNOWN'), billingStatus: z.enum(['NONE', 'CARD_ON_FILE', 'UNKNOWN']).default('UNKNOWN'),
      }).strict(), body)
      const [a] = await getDb().select({ id: apiProviderAccounts.id, environment: apiProviderAccounts.environment }).from(apiProviderAccounts).where(eq(apiProviderAccounts.id, v.accountId)).limit(1)
      if (!a) throw notFound('Hesap')
      const id = store.newId('bal')
      await getDb().insert(apiCreditBalances).values({ ...v, id, source: 'MANUAL', createdBy: ctx.uid })
      await store.audit({ actor: ctx.uid, actorType: 'USER', action: 'balance.manual', resourceType: 'account', resourceId: v.accountId, environment: a.environment, after: v, outcome: 'SUCCESS' })
      return { id }
    },
  },
  {
    method: 'GET', path: 'routing',
    run: async () => {
      const db = getDb()
      const [policies, providers] = await Promise.all([db.select().from(apiRoutingPolicies), db.select({ id: apiProviders.id, name: apiProviders.name, category: apiProviders.category }).from(apiProviders)])
      return { policies, providers, modes: ROUTING_MODES, operations: OPERATIONS, environments: ENVIRONMENTS, autoRouting: isAutoRoutingEnabled(), paidRouting: isPaidRoutingEnabled() }
    },
  },
  {
    method: 'PUT', path: 'routing', reauth: true,
    run: async ({ body, ctx }) => {
      const v = parse(z.object({ environment: envSchema, operation: z.enum(OPERATIONS), mode: z.enum(ROUTING_MODES), providerOrder: z.array(idSchema).max(100), allowVoiceChange: z.boolean(), maxAttempts: z.number().int().min(1).max(5), enabled: z.boolean() }).strict(), body)
      if (v.mode === 'COST_OPTIMIZED_WITHIN_APPROVED_BUDGET' && !isPaidRoutingEnabled()) throw new ApiCenterError('PAID_FORBIDDEN', 409, 'Ücretli yönlendirme kapalı (API_PAID_ROUTING_ENABLED).')
      const before = await store.loadRoutingPolicy(v.environment, v.operation)
      const set = { ...v, updatedBy: ctx.uid, updatedAt: new Date() }
      const d = changes((before ?? {}) as Record<string, unknown>, v)
      await getDb().batch([
        getDb().insert(apiRoutingPolicies).values({ id: store.newId('rte'), ...set }).onConflictDoUpdate({ target: [apiRoutingPolicies.environment, apiRoutingPolicies.operation], set }),
        store.audit({ actor: ctx.uid, actorType: 'USER', action: 'routing.update', resourceType: 'routing', resourceId: `${v.environment}:${v.operation}`, environment: v.environment, before: d.before, after: d.after, outcome: 'SUCCESS' }),
      ])
      return { ok: true }
    },
  },
  {
    // Kuru çalıştırma: dış çağrı yapmaz, kota ayırmaz; metin saklanmaz.
    method: 'POST', path: 'routing/simulate',
    run: async ({ body }) => {
      const v = parse(z.object({ environment: envSchema, operation: z.enum(OPERATIONS), characters: z.number().int().min(1).max(20_000), language: z.string().regex(/^[a-z]{2}$/).default('tr'), provider: idSchema.nullish(), gender: z.enum(['MALE', 'FEMALE']).nullish(), assumeAutoRouting: z.boolean().default(true) }).strict(), body)
      const [snapshot, policy] = await Promise.all([store.loadSnapshot(v.environment, v.operation), store.loadRoutingPolicy(v.environment, v.operation)])
      const r = rankCandidates(
        { environment: v.environment, operation: v.operation, text: 'a'.repeat(v.characters), language: v.language, provider: v.provider ?? undefined, gender: v.gender ?? undefined, allowVoiceChange: false, isTest: false, scope: null },
        snapshot, { mode: (policy?.mode ?? 'FREE_ONLY') as RoutingMode, providerOrder: policy?.providerOrder ?? [], allowVoiceChange: policy?.allowVoiceChange ?? false, autoRouting: v.assumeAutoRouting, paidRouting: isPaidRoutingEnabled() },
      )
      return { eligible: r.eligible.map((c) => ({ provider: c.provider.id, account: c.account.label, model: c.model.modelId, voice: c.voice, unit: c.unit, units: c.units, isFree: c.isFree, cost: c.cost, remainingRatio: c.remainingRatio })), rejected: r.rejected }
    },
  },
  { method: 'GET', path: 'alerts', run: async () => ({ alerts: await getDb().select().from(apiAlerts).orderBy(desc(apiAlerts.updatedAt)).limit(300) }) },
  { method: 'POST', path: 'alerts/evaluate', run: async () => evaluateAlerts() },
  {
    method: 'PATCH', path: 'alerts/:id',
    run: async ({ params: [id], body, ctx }) => {
      const v = parse(z.object({ status: z.enum(['OPEN', 'ACKNOWLEDGED', 'RESOLVED']) }).strict(), body)
      const r = await getDb().update(apiAlerts).set({ status: v.status, acknowledgedBy: v.status === 'OPEN' ? null : ctx.uid, updatedAt: new Date() }).where(eq(apiAlerts.id, id)).returning({ id: apiAlerts.id })
      if (!r.length) throw notFound('Uyarı')
      await store.audit({ actor: ctx.uid, actorType: 'USER', action: 'alert.update', resourceType: 'alert', resourceId: id, after: v, outcome: 'SUCCESS' })
      return { ok: true }
    },
  },
  {
    method: 'GET', path: 'audit',
    run: async ({ query }) => {
      const before = query.get('before')
      const type = query.get('type')
      const f: SQL[] = []
      if (before && !Number.isNaN(Date.parse(before))) f.push(lte(apiAuditEvents.createdAt, new Date(Date.parse(before) - 1)))
      if (type) f.push(eq(apiAuditEvents.resourceType, type.slice(0, 32)))
      return { events: await getDb().select().from(apiAuditEvents).where(f.length ? and(...f) : undefined).orderBy(desc(apiAuditEvents.createdAt)).limit(100) }
    },
  },
  {
    method: 'GET', path: 'security',
    run: async () => ({
      flags: apiCenterFlags(), vault: vaultStatus(), environment: process.env.API_CENTER_ENVIRONMENT === 'production' ? 'production' : 'production-dışı', legacy: legacyInventory(), mediaStorage: isR2Configured(),
      access: { role: 'super_admin', permission: 'system:api_keys', reauthMinutes: 15, mfa: 'NOT_AVAILABLE' },
    }),
  },
  {
    method: 'GET', path: 'settings',
    run: async () => {
      const [cache] = await getDb().select({ files: sql<number>`count(*)::int`, bytes: sql<number>`coalesce(sum(${apiMediaCache.bytes}),0)::float8`, hits: sql<number>`coalesce(sum(${apiMediaCache.hits}),0)::int` }).from(apiMediaCache)
      return { settings: await store.getSettings(), defaults: store.DEFAULT_SETTINGS, cache, flags: apiCenterFlags() }
    },
  },
  {
    method: 'PUT', path: 'settings', reauth: true,
    run: async ({ body, ctx }) => {
      const v = parse(z.object({
        quotaWarnPercents: z.array(z.number().int().min(1).max(100)).min(1).max(5), expiryWarnDays: z.number().int().min(1).max(90), circuitFailureThreshold: z.number().int().min(1).max(20), eventRetentionDays: z.number().int().min(35).max(730), cacheEnabled: z.boolean(),
        staleAfterHours: z.number().int().min(1).max(720), unusualTrafficPerHour: z.number().int().min(10).max(100_000),
      }).strict(), body)
      const before = await store.getSettings()
      const d = changes(before, v)
      await getDb().batch([
        getDb().insert(apiCenterSettings).values({ key: 'general', value: v, updatedBy: ctx.uid }).onConflictDoUpdate({ target: apiCenterSettings.key, set: { value: v, updatedBy: ctx.uid, updatedAt: new Date() } }),
        store.audit({ actor: ctx.uid, actorType: 'USER', action: 'settings.update', resourceType: 'settings', resourceId: 'general', before: d.before, after: d.after, outcome: 'SUCCESS' }),
      ])
      return { settings: v }
    },
  },
  {
    method: 'GET', path: 'export',
    run: async ({ query, ctx }) => {
      const kind = query.get('kind')
      let rows: Record<string, unknown>[]
      if (kind === 'usage') rows = (await usageReport(query)).rows.flatMap((r) => (r.units.length ? r.units : [null]).map((u) => ({ key: r.key, requests: r.requests, succeeded: r.succeeded, failed: r.failed, denied: r.denied, rate_limited: r.rate_limited, cache_hits: r.cache_hits, avg_latency_ms: r.avg_latency, unit: u?.unit ?? null, units_actual: u?.units_actual ?? null, units_estimated: u?.units_estimated ?? null, units_saved: u?.units_saved ?? null, currency: u?.currency ?? null, cost_actual: u?.cost_actual ?? null, cost_estimated: u?.cost_estimated ?? null })))
      else if (kind === 'events') rows = await getDb().select().from(apiUsageEvents).where(eventFilters(query)).orderBy(desc(apiUsageEvents.createdAt)).limit(5000)
      else if (kind === 'audit') rows = await getDb().select().from(apiAuditEvents).orderBy(desc(apiAuditEvents.createdAt)).limit(5000)
      else throw new ApiCenterError('INVALID_REQUEST', 400, 'Geçersiz dışa aktarma türü.')
      await store.audit({ actor: ctx.uid, actorType: 'USER', action: 'export', resourceType: 'report', resourceId: kind, after: { rows: rows.length }, outcome: 'SUCCESS' })
      return query.get('format') === 'json' ? { kind, rows } : { kind, csv: toCsv(rows) }
    },
  },
]
