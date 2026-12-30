import 'server-only'
import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/db'
import { apiCredentials, apiCredentialVersions, apiCreditBalances, apiHealthChecks, apiModels, apiPricingVersions, apiProviderAccounts, apiProviders, apiQuotaPolicies } from '@/db/schema/apiCenter'
import { getMediaAdapter } from '../adapters/media'
import { getTtsAdapter } from '../adapters/tts'
import { catalogProvider, TTS_CATALOG } from '../catalog'
import { isCardRentalEnabled, isGatewayMediaEnabled, isMeteringEnabled, isPaidRoutingEnabled } from '../flags'
import { clearEngineStatus, mediaEnvironment, MEDIA_ON } from '../media'
import { MEDIA_GUIDE } from '../mediaCatalog'
import { COMPUTE_PROVIDERS, FREE_KINDS, isKeyless, KEYLESS, providerFacts, SECTIONS, sharesBilling, usableModel, VIDEO_MATRIX } from '../providerCatalog'
import { factCheck, runText, webSearch } from '../research'
import { PAID_OK } from '../router'
import { serviceState, type ServiceState } from '../serviceState'
import * as store from '../store'
import { ApiCenterError, RATE_PERIODS } from '../types'
import { idSchema, notFound, parse, type Handler } from './shared'

/** Haber hattının ortam anahtarı: yalnız «tanımlı mı» bilgisi. Yeni hesap açılmadan önce var olanı hatırlatır. */
const ENV_KEYS: Record<string, string[]> = {
  'google-gemini-tts': ['GEMINI_API_KEY', 'GOOGLE_GENERATIVE_AI_API_KEY'], openai: ['OPENAI_API_KEY'], groq: ['GROQ_API_KEY'], deepseek: ['DEEPSEEK_API_KEY'], openrouter: ['OPENROUTER_API_KEY'],
  'cloudflare-workers-ai': ['CLOUDFLARE_AI_TOKEN'], 'brave-search': ['BRAVE_SEARCH_API_KEY'], 'google-cloud-tts': ['GOOGLE_TTS_API_KEY'], anthropic: ['ANTHROPIC_API_KEY'],
}
export const BUDGET_NAMES = { DAY: 'Günlük bütçe', MONTH: 'Aylık bütçe' } as const
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null)

type Usage = { providerId: string; service: string; requests: number; today: number; month: number; estimated: number }
async function usage(environment: string): Promise<Usage[]> {
  const list = await store.rows<Record<string, unknown>>(sql`SELECT provider_id, service_id, sum(requests)::int AS requests,
      coalesce(sum(cost_actual) FILTER (WHERE NOT is_free AND day = (now() AT TIME ZONE 'Europe/Istanbul')::date), 0) AS today,
      coalesce(sum(cost_actual) FILTER (WHERE NOT is_free), 0) AS month, coalesce(sum(cost_estimated) FILTER (WHERE NOT is_free), 0) AS estimated
    FROM api_usage_daily WHERE environment = ${environment} AND (currency = 'USD' OR currency = '') AND day >= date_trunc('month', now() AT TIME ZONE 'Europe/Istanbul')::date GROUP BY 1, 2`)
  return list.map((r) => ({ providerId: String(r.provider_id), service: String(r.service_id), requests: Number(r.requests), today: Number(r.today), month: Number(r.month), estimated: Number(r.estimated) }))
}

async function claudeSummary() {
  try {
    const { listKeys } = await import('@/lib/mercek/keys')
    const k = (await listKeys()).find((x) => x.state === 'ACTIVE')
    return k ? { hint: k.hint, limit: k.allowanceUsd, used: k.spentUsd, remaining: k.remainingUsd, lastTestAt: k.lastTestAt, lastTest: k.lastTest } : null
  } catch {
    return undefined
  }
}

async function overview() {
  const db = getDb()
  const environment = mediaEnvironment()
  const facts = providerFacts(catalogProvider, TTS_CATALOG)
  const ids = facts.map((f) => f.id)
  const [providers, accounts, creds, versions, models, policies, prices, balances, health, spent, claude] = await Promise.all([
    db.select().from(apiProviders).where(inArray(apiProviders.id, ids)),
    db.select().from(apiProviderAccounts).where(and(inArray(apiProviderAccounts.providerId, ids), eq(apiProviderAccounts.environment, environment))),
    db.select({ id: apiCredentials.id, accountId: apiCredentials.accountId, status: apiCredentials.status, expiresAt: apiCredentials.expiresAt }).from(apiCredentials).where(eq(apiCredentials.environment, environment)),
    db.select({ credentialId: apiCredentialVersions.credentialId, hint: apiCredentialVersions.maskedHint, verifyStatus: apiCredentialVersions.verifyStatus, verifiedAt: apiCredentialVersions.verifiedAt, createdAt: apiCredentialVersions.createdAt }).from(apiCredentialVersions).where(eq(apiCredentialVersions.state, 'ACTIVE')),
    db.select().from(apiModels).where(inArray(apiModels.providerId, ids)),
    db.select().from(apiQuotaPolicies).where(and(inArray(apiQuotaPolicies.providerId, ids), eq(apiQuotaPolicies.enabled, true))),
    db.select().from(apiPricingVersions).where(inArray(apiPricingVersions.providerId, ids)).orderBy(desc(apiPricingVersions.effectiveFrom)),
    db.select().from(apiCreditBalances).orderBy(desc(apiCreditBalances.observedAt)).limit(300),
    db.select().from(apiHealthChecks).orderBy(desc(apiHealthChecks.createdAt)).limit(400),
    usage(environment), claudeSummary(),
  ])
  const states = await store.quotaStates(policies)
  const now = Date.now()
  const errors = await store.rows<{ p: string; e: string; at: string }>(sql`SELECT DISTINCT ON (provider_id) provider_id AS p, error_category AS e, created_at AS at FROM api_usage_events WHERE error_category IS NOT NULL AND provider_id IS NOT NULL AND environment = ${environment} ORDER BY provider_id, created_at DESC`)

  return facts.map((f) => {
    const p = providers.find((x) => x.id === f.id)
    // Anahtarı olan hesap öndedir: aynı ortamda boş kalmış ikinci hesap durumu gölgelemez.
    const own = accounts.filter((x) => x.providerId === f.id)
    const keyOf = (accountId: string) => creds.filter((c) => c.accountId === accountId && c.status !== 'REVOKED').map((c) => ({ ...c, v: versions.find((v) => v.credentialId === c.id) })).find((c) => c.v)
    const a = own.find((x) => keyOf(x.id)) ?? own[0]
    const key = a ? keyOf(a.id) : undefined
    const c = catalogProvider(f.id)
    const env = (ENV_KEYS[f.id] ?? []).some((n) => process.env[n]?.trim())
    const list = models.filter((m) => m.providerId === f.id && usableModel(f.id, m.modelId))
    const active = list.filter((m) => m.status === 'ACTIVE')
    const mine = policies.filter((q) => q.providerId === f.id && (!q.accountIds.length || (a && q.accountIds.includes(a.id))))
    const quotas = mine.filter((q) => !RATE_PERIODS.includes(q.period)).map((q) => {
      const s = states[q.id]
      const used = s ? s.effectiveUsed + s.reserved : 0
      return {
        id: q.id, name: q.name, metric: q.metric, period: q.period, limit: q.limitAmount, used, remaining: Math.max(0, q.limitAmount - used), resetsAt: s?.periodEnd ?? null, expiresAt: iso(q.validUntil), verified: Boolean(q.verifiedAt), budget: q.name === BUDGET_NAMES.DAY || q.name === BUDGET_NAMES.MONTH,
        // Servis kendi sayacını bildirdiyse kesin, yoksa bizim ölçümümüzdür.
        measured: s?.externalUsed !== null && s?.externalUsed !== undefined ? 'PROVIDER_CONFIRMED' : 'LOCAL_MEASURED',
      }
    })
    const approved = a?.config.paid === PAID_OK
    const money = quotas.filter((q) => q.budget)
    const last = errors.find((e) => e.p === f.id)
    // Üretimde reddedilen anahtar, sonraki başarılı çağrıya ya da yeni sürüme kadar hazır görünmez.
    const refused = Boolean(last && AUTH_ERRORS.includes(last.e) && new Date(last.at).getTime() > Math.max(a?.lastSuccessAt?.getTime() ?? 0, key?.v?.createdAt.getTime() ?? 0, key?.v?.verifyStatus === 'OK' ? key.v.verifiedAt?.getTime() ?? 0 : 0))
    let state: ServiceState = serviceState({
      installed: Boolean(p && a), hasKey: Boolean(key), keyInvalid: key?.status === 'INVALID' || refused, keyExpired: Boolean(key?.expiresAt && key.expiresAt.getTime() <= now), enabled: Boolean(p?.enabled && a?.enabled),
      verified: Boolean(key?.v?.verifyStatus === 'OK' || p?.adapterVerifiedAt || (key && !getMediaAdapter(p?.adapterId)?.check && !getTtsAdapter(p?.adapterId)?.check)), lastStatus: a?.lastHealthStatus ?? null, circuitOpen: Boolean(a?.circuitOpenUntil && a.circuitOpenUntil.getTime() > now),
      freeStatuses: COMPUTE_PROVIDERS.has(f.id) ? (f.freeKind === 'PAID' ? [] : ['FREE']) : approved && sharesBilling(f.id) ? [] : active.map((m) => m.freeStatus),
      allowances: quotas.filter((q) => active.some((m) => m.freeStatus !== 'PAID') ? !q.budget : q.budget).map((q) => ({ verified: q.verified, exhausted: q.remaining <= 0, expired: Boolean(q.expiresAt && Date.parse(q.expiresAt) <= now), money: q.budget })), paidApproved: approved && (f.id === 'vast-ai' ? isCardRentalEnabled() : isPaidRoutingEnabled()),
    })
    if (f.managedBy) state = claude ? (claude.remaining > 0 ? 'READY_CREDIT' : 'LIMIT_REACHED') : claude === null ? 'KEY_REQUIRED' : 'NOT_REGISTERED'
    const bal = a ? balances.find((b) => b.accountId === a.id) : undefined
    if (COMPUTE_PROVIDERS.has(f.id) && state === 'READY_FREE' && bal?.remaining === 0 && !(bal.renewsAt && bal.renewsAt.getTime() <= now)) state = 'LIMIT_REACHED'
    // Çalışan ortam anahtarı: kasada olmadığı için kalan hak burada ölçülmez.
    const external = !key && env && f.id === 'google-cloud-tts'
    if (external) state = 'READY_FREE'
    const checked = a ? health.find((h) => h.accountId === a.id) : undefined
    const byService = spent.filter((u) => u.providerId === f.id)
    return {
      ...f, freeKindLabel: FREE_KINDS[f.freeKind], state, external, envKey: env, keyless: isKeyless(f.id), installed: Boolean(p), linkable: Boolean(c && !f.managedBy && !f.waiting), authType: c?.authType ?? null, configFields: c?.configFields ?? [], notes: c?.notes || null,
      voiceOnly: f.sections.length === 1 && f.sections[0] === 'ses', compute: COMPUTE_PROVIDERS.has(f.id), steps: MEDIA_GUIDE.find((g) => g.id === f.id)?.steps ?? null, notAllowed: (a?.commercialUse ?? c?.commercialUse) === 'NOT_ALLOWED',
      keyHint: f.managedBy ? (claude?.hint ?? null) : isKeyless(f.id) ? null : key?.v?.hint ?? null,
      account: a ? { id: a.id, enabled: a.enabled && Boolean(p?.enabled), media: a.config.media === MEDIA_ON, fallback: a.config.fallback === MEDIA_ON, licenseAccepted: a.config.license === 'kabul', paid: approved, priority: a.priority, commercialUse: a.commercialUse } : null,
      models: (list.length ? list : (c?.models ?? []).map((m) => ({ modelId: m.modelId, name: m.name, operation: m.operation ?? 'tts.synthesize', billingUnit: m.billingUnit, freeStatus: m.freeStatus, status: 'CATALOG' }))).map((m) => {
        const price = (unit: string) => prices.find((x) => x.providerId === f.id && x.modelId === m.modelId && x.unit === unit && x.effectiveFrom.getTime() <= now)?.unitPrice ?? (p ? null : c?.prices.find((x) => x.modelId === m.modelId && x.unit === unit && !x.from)?.unitPrice) ?? null
        return { id: m.modelId, name: m.name, operation: m.operation, unit: m.billingUnit, free: m.freeStatus, status: m.status, price: price(m.billingUnit), outPrice: m.billingUnit === 'INPUT_TOKEN' ? price('OUTPUT_TOKEN') : null }
      }),
      quotas: f.managedBy && claude ? [{ id: 'claude', name: 'Aylık kredi', metric: 'USD', period: 'MONTH', limit: claude.limit, used: claude.used, remaining: claude.remaining, resetsAt: null, expiresAt: null, verified: true, budget: false, measured: 'LOCAL_MEASURED' }] : quotas,
      budget: { day: money.find((q) => q.name === BUDGET_NAMES.DAY)?.limit ?? null, month: money.find((q) => q.name === BUDGET_NAMES.MONTH)?.limit ?? null },
      balance: bal ? { metric: bal.unit, remaining: bal.remaining, granted: bal.granted, renewsAt: iso(bal.renewsAt), at: iso(bal.observedAt) } : null,
      cost: { today: byService.reduce((n, u) => n + u.today, 0), month: byService.reduce((n, u) => n + u.month, 0), estimated: byService.reduce((n, u) => n + u.estimated, 0) },
      usage: byService.map((u) => ({ service: u.service, requests: u.requests, usd: u.month })),
      lastCheck: f.managedBy ? (claude?.lastTestAt ? { status: claude.lastTest ?? 'OK', at: claude.lastTestAt } : null) : checked ? { status: checked.status, at: iso(checked.createdAt) } : null,
      lastError: last ? { code: last.e, at: new Date(last.at).toISOString() } : null,
    }
  })
}
export type AiService = Awaited<ReturnType<typeof overview>>[number]
export type AiServicesData = { environment: string; flags: { media: boolean; metering: boolean; paid: boolean }; sections: typeof SECTIONS; services: AiService[]; matrix: typeof VIDEO_MATRIX }

const AUTH_ERRORS = ['INVALID_CREDENTIAL', 'UNAUTHORIZED', 'FORBIDDEN']
const usdAmount = z.number().min(0.01).max(1000)
export const aiServiceHandlers: Handler[] = [
  {
    method: 'GET', path: 'ai-services',
    run: async (): Promise<AiServicesData> => ({ environment: mediaEnvironment(), flags: { media: isGatewayMediaEnabled(), metering: isMeteringEnabled(), paid: isPaidRoutingEnabled() }, sections: SECTIONS, services: await overview(), matrix: VIDEO_MATRIX }),
  },
  {
    /** Ücretli kullanım onayı. Günlük ve aylık sert sınır olmadan verilemez; geri alınınca ücretli yol anında kapanır. */
    method: 'POST', path: 'ai-services/:id/budget', reauth: true,
    run: async ({ params: [id], body, ctx }) => {
      const v = parse(z.discriminatedUnion('approve', [
        z.object({ approve: z.literal(true), accountId: idSchema, dailyUsd: usdAmount, monthlyUsd: usdAmount }).strict(),
        z.object({ approve: z.literal(false), accountId: idSchema }).strict(),
      ]), body)
      const db = getDb()
      const [account] = await db.select().from(apiProviderAccounts).where(and(eq(apiProviderAccounts.id, v.accountId), eq(apiProviderAccounts.providerId, id))).limit(1)
      if (!account) throw notFound('Hesap')
      const old = (await db.select().from(apiQuotaPolicies).where(eq(apiQuotaPolicies.providerId, id))).filter((q) => q.accountIds.length === 1 && q.accountIds[0] === account.id && Object.values(BUDGET_NAMES).includes(q.name as 'Günlük bütçe'))
      const audit = (after: Record<string, unknown>) => store.audit({ actor: ctx.uid, actorType: 'USER', action: v.approve ? 'budget.approve' : 'budget.revoke', resourceType: 'account', resourceId: account.id, environment: account.environment, before: { paid: account.config.paid ?? null }, after, outcome: 'SUCCESS' })
      const setPaid = (paid: string) => db.update(apiProviderAccounts).set({ config: { ...account.config, paid }, updatedAt: new Date() }).where(eq(apiProviderAccounts.id, account.id))
      if (!v.approve) {
        await db.batch([setPaid('kapali'), db.update(apiQuotaPolicies).set({ enabled: false, updatedAt: new Date() }).where(inArray(apiQuotaPolicies.id, ['-', ...old.map((q) => q.id)])), audit({ paid: 'kapali' })])
        clearEngineStatus()
        return { paid: false }
      }
      if (v.dailyUsd > v.monthlyUsd) throw new ApiCenterError('INVALID_REQUEST', 400, 'Günlük bütçe aylık bütçeden büyük olamaz.')
      const paid = await db.select({ modelId: apiModels.modelId }).from(apiModels).where(and(eq(apiModels.providerId, id), eq(apiModels.freeStatus, 'PAID')))
      // Kiralık kartta model yoktur; bütçe hesabın bütün harcamasını kapsar.
      if (!paid.length && id !== 'vast-ai') throw new ApiCenterError('NOT_SUPPORTED', 409, 'Bu serviste ücretli model yok.')
      // Faturası ortak hesapta bütçe bütün modelleri, öbürlerinde yalnız ücretli modelleri kapsar; ücretsiz kota ayrı sayılır.
      const modelIds = sharesBilling(id) ? [] : paid.map((m) => m.modelId)
      const plan = [['DAY', v.dailyUsd], ['MONTH', v.monthlyUsd]] as const
      await db.batch([
        setPaid(PAID_OK), audit({ paid: PAID_OK, dailyUsd: v.dailyUsd, monthlyUsd: v.monthlyUsd }),
        ...plan.map(([period, limitAmount]) => {
          const q = old.find((x) => x.name === BUDGET_NAMES[period])
          return q
            ? db.update(apiQuotaPolicies).set({ limitAmount, modelIds, hard: true, enabled: true, verifiedAt: new Date(), updatedAt: new Date() }).where(eq(apiQuotaPolicies.id, q.id))
            : db.insert(apiQuotaPolicies).values({ id: store.newId('qta'), name: BUDGET_NAMES[period], scope: 'ACCOUNT', providerId: id, accountIds: [account.id], modelIds, metric: 'USD', period, timezone: 'Europe/Istanbul', limitAmount, hard: true, source: 'MANUAL', verifiedAt: new Date(), createdBy: ctx.uid })
        }),
      ])
      clearEngineStatus()
      return { paid: true }
    },
  },
  {
    /** Küçük, ücretsiz deneme. Ücretli modele gidemez; sonuç deftere yazılır. */
    method: 'POST', path: 'ai-services/:id/try',
    run: async ({ params: [id], body }) => {
      const { operation } = parse(z.object({ operation: z.enum(['llm.generate', 'search.web', 'search.factcheck']) }).strict(), body)
      const o = { sensitivity: 'PUBLIC' as const, purpose: 'panel-deneme', provider: id }
      if (operation === 'llm.generate') {
        const r = await runText({ prompt: 'Türkiye’nin başkenti neresidir? Tek cümleyle yanıtla.', maxTokens: 400 }, o)
        return r.ok ? { ok: true, model: r.model, text: r.value.slice(0, 300) } : r
      }
      const r = operation === 'search.web' ? await webSearch('AFAD deprem açıklaması', o) : await factCheck('deprem', o)
      return r.ok ? { ok: true, model: r.model, text: `${r.value.length} sonuç geldi.` } : r
    },
  },
]
export { KEYLESS }
