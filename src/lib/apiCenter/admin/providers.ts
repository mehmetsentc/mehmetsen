import 'server-only'
import { and, desc, eq, isNull, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/db'
import {
  apiCategories, apiCredentials, apiCredentialVersions, apiCreditBalances, apiHealthChecks, apiModels, apiPricingVersions, apiProviderAccounts, apiProviders, apiQuotaPolicies, apiVoices,
} from '@/db/schema/apiCenter'
import { getMediaAdapter } from '../adapters/media'
import { getTtsAdapter } from '../adapters/tts'
import { CATALOG_CHECKED_AT, catalogProvider, FULL_CATALOG, type CatalogProvider, type CatalogQuota } from '../catalog'
import { runCheck } from '../checks'
import { synthesize, synthesizeSchema } from '../gateway'
import * as store from '../store'
import { ApiCenterError, AUTH_TYPES, COMMERCIAL, FREE_STATUS, METRICS, MODEL_COMMERCIAL, OPERATIONS, OVERAGE, PLAN_TYPES, type AdapterState, type ApiEnvironment } from '../types'
import { changes, configSchema, dateSchema, envSchema, httpsUrl, idSchema, modelIdSchema, notFound, parse, reqText, text, type Handler } from './shared'

type ProviderRow = typeof apiProviders.$inferSelect
export const adapterState = (p: Pick<ProviderRow, 'adapterId' | 'adapterVerifiedAt'>): AdapterState =>
  !getTtsAdapter(p.adapterId) && !getMediaAdapter(p.adapterId) ? 'ADAPTER_REQUIRED' : p.adapterVerifiedAt ? 'VERIFIED' : 'READY'

const linksSchema = z.record(z.enum(['docs', 'pricing', 'terms', 'console', 'website', 'portal', 'support', 'status']), httpsUrl)
const hostSchema = z.string().max(200).regex(/^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/)

const providerFields = {
  name: reqText(160), category: idSchema, description: text(1000).nullish(), logoUrl: httpsUrl.nullish(), links: linksSchema.default({}),
  authType: z.enum(AUTH_TYPES), authHeader: z.string().max(64).regex(/^[A-Za-z0-9-]+$/).nullish(), baseUrl: httpsUrl.nullish(), allowedHosts: z.array(hostSchema).max(10).default([]),
  turkishSupport: z.enum(['YES', 'NO', 'LIMITED', 'UNKNOWN']).default('UNKNOWN'), notes: text(2000).nullish(),
}
const providerCreate = z.object({ id: z.string().regex(/^[a-z0-9][a-z0-9-]{1,62}$/), ...providerFields }).strict()
const providerPatch = z.object({ ...providerFields, links: linksSchema, allowedHosts: z.array(hostSchema).max(10), turkishSupport: z.enum(['YES', 'NO', 'LIMITED', 'UNKNOWN']), enabled: z.boolean() }).partial().strict()

const accountFields = {
  label: reqText(120), ownerLabel: text(160).nullish(), config: configSchema, timeoutMs: z.number().int().min(1000).max(120_000), maxRetries: z.number().int().min(0).max(3),
  planType: z.enum(PLAN_TYPES), commercialUse: z.enum(COMMERCIAL), commercialSource: text(500).nullish(), overage: z.enum(OVERAGE), freeOnly: z.boolean(), automaticUse: z.boolean(),
  fallbackAllowed: z.boolean(), priority: z.number().int().min(0).max(1000), healthIntervalMinutes: z.number().int().min(0).max(10_080), enabled: z.boolean(),
}
const accountCreate = z.object({ providerId: idSchema, environment: envSchema, ...accountFields }).partial().required({ providerId: true, environment: true, label: true }).strict()
const accountPatch = z.object(accountFields).partial().strict()

const modelFields = {
  name: reqText(160), version: text(64).nullish(), languages: z.array(z.string().regex(/^[a-z]{2}$/)).max(80), inputLimit: z.number().int().positive().nullish(), billingUnit: z.enum(METRICS),
  unitsPerChar: z.number().min(0).max(1000).nullish(), freeStatus: z.enum(FREE_STATUS), commercialUse: z.enum(MODEL_COMMERCIAL), qualityScore: z.number().int().min(0).max(100).nullish(),
  status: z.enum(['ACTIVE', 'INACTIVE', 'DEPRECATED']),
}
const modelCreate = z.object({ providerId: idSchema, modelId: modelIdSchema, operation: z.enum(OPERATIONS).default('tts.synthesize'), ...modelFields }).partial().required({ providerId: true, modelId: true, name: true, billingUnit: true }).strict()

const voiceFields = { name: reqText(160), languages: z.array(z.string().regex(/^[a-z]{2}$/)).max(80), accent: text(80).nullish(), gender: z.enum(['MALE', 'FEMALE', 'UNKNOWN']), styles: z.array(text(60)).max(20), newsSuitable: z.boolean().nullish(), enabled: z.boolean() }
const voiceCreate = z.object({ providerId: idSchema, modelId: modelIdSchema.nullish(), voiceId: z.string().min(1).max(200).regex(/^[\p{L}\p{N}@._:/ -]+$/u), ...voiceFields }).partial().required({ providerId: true, voiceId: true, name: true }).strict()

const catalogQuota = (c: CatalogProvider, q: CatalogQuota, accountId: string, uid: string): typeof apiQuotaPolicies.$inferInsert => ({
  id: store.newId('qta'), name: q.name, scope: q.pool ? 'POOL' : 'ACCOUNT', providerId: c.id, accountIds: [accountId], modelIds: q.pool ? c.models.filter((m) => m.pool === q.pool).map((m) => m.modelId) : [],
  metric: q.metric, period: q.period, timezone: q.timezone ?? 'UTC', limitAmount: q.limit, validUntil: q.validDays ? new Date(Date.now() + q.validDays * 86_400_000) : null, source: 'MANUAL', sourceUrl: c.links.pricing, createdBy: uid,
})

async function getProvider(id: string) {
  const [p] = await getDb().select().from(apiProviders).where(eq(apiProviders.id, id)).limit(1)
  if (!p) throw notFound('Sağlayıcı')
  return p
}

/** Anahtarın hiçbir şifreli alanı seçilmez: kasadan okuma yalnız üst veridir. */
export const credentialColumns = {
  id: apiCredentials.id, accountId: apiCredentials.accountId, environment: apiCredentials.environment, label: apiCredentials.label, purpose: apiCredentials.purpose, scopes: apiCredentials.scopes,
  status: apiCredentials.status, expiresAt: apiCredentials.expiresAt, lastUsedAt: apiCredentials.lastUsedAt, createdBy: apiCredentials.createdBy, createdAt: apiCredentials.createdAt,
}
export const versionColumns = {
  id: apiCredentialVersions.id, credentialId: apiCredentialVersions.credentialId, version: apiCredentialVersions.version, state: apiCredentialVersions.state, kekId: apiCredentialVersions.kekId,
  fingerprint: apiCredentialVersions.fingerprint, maskedHint: apiCredentialVersions.maskedHint, verifyStatus: apiCredentialVersions.verifyStatus, verifiedAt: apiCredentialVersions.verifiedAt,
  activatedAt: apiCredentialVersions.activatedAt, retiredAt: apiCredentialVersions.retiredAt, createdBy: apiCredentialVersions.createdBy, createdAt: apiCredentialVersions.createdAt,
}

export const providerHandlers: Handler[] = [
  { method: 'GET', path: 'categories', run: async () => ({ categories: await getDb().select().from(apiCategories).orderBy(apiCategories.name) }) },
  {
    method: 'POST', path: 'categories',
    run: async ({ body, ctx }) => {
      const v = parse(z.object({ slug: z.string().regex(/^[a-z0-9-]{2,48}$/), name: reqText(120), units: z.array(z.enum(METRICS)).min(1).max(12), sensitive: z.boolean().default(false) }).strict(), body)
      const r = await getDb().insert(apiCategories).values(v).onConflictDoNothing().returning()
      if (!r.length) throw new ApiCenterError('ALREADY_EXISTS', 409, 'Bu kategori zaten var.')
      await store.audit({ actor: ctx.uid, actorType: 'USER', action: 'category.create', resourceType: 'category', resourceId: v.slug, after: v, outcome: 'SUCCESS' })
      return { category: r[0] }
    },
  },
  {
    method: 'GET', path: 'catalog',
    run: async () => {
      // Bağdaştırıcısı sonradan yazılan kayıt (Polly) kurulmamış sayılır; «ekle» onu tamamlar.
      const have = new Set((await getDb().select({ id: apiProviders.id, adapterId: apiProviders.adapterId }).from(apiProviders)).filter((p) => p.adapterId || !catalogProvider(p.id)?.adapterId).map((p) => p.id))
      return { checkedAt: CATALOG_CHECKED_AT, templates: FULL_CATALOG().map((p) => ({ ...p, installed: have.has(p.id), adapterState: getTtsAdapter(p.adapterId) || getMediaAdapter(p.adapterId) ? 'READY' : 'ADAPTER_REQUIRED' })) }
    },
  },
  {
    // Sağlayıcı, model, ses ve liste fiyatını ekler. Hesap, anahtar ve kota eklemez; her şey kapalı gelir.
    method: 'POST', path: 'catalog/install',
    run: async ({ body, ctx }) => {
      const { ids } = parse(z.object({ ids: z.array(idSchema).min(1).max(200) }).strict(), body)
      const db = getDb()
      const installed: string[] = []
      for (const id of ids) {
        const c = catalogProvider(id)
        if (!c) throw notFound('Katalog kaydı')
        const created = await db.insert(apiProviders).values({
          id: c.id, name: c.name, category: c.category ?? 'tts', description: c.description, links: Object.fromEntries(Object.entries(c.links).filter(([, x]) => x)) as Record<string, string>, authType: c.authType,
          authHeader: c.authHeader ?? null, baseUrl: c.baseUrl, allowedHosts: c.allowedHosts, adapterId: c.adapterId, turkishSupport: c.turkish, docsStatus: 'DOCS_READ', docsCheckedAt: CATALOG_CHECKED_AT, notes: c.notes, createdBy: ctx.uid,
        }).onConflictDoNothing().returning({ id: apiProviders.id })
        if (!created.length && c.adapterId) {
          created.push(...await db.update(apiProviders).set({ name: c.name, description: c.description, notes: c.notes, adapterId: c.adapterId, authType: c.authType, baseUrl: c.baseUrl, allowedHosts: c.allowedHosts, updatedAt: new Date() })
            .where(and(eq(apiProviders.id, id), isNull(apiProviders.adapterId))).returning({ id: apiProviders.id }))
        }
        // Sağlayıcı zaten kuruluysa yalnız eksik medya modelleri eklenir; var olan kayıtlara dokunulmaz.
        const models = created.length ? c.models : c.models.filter((m) => m.operation)
        if (created.length) installed.push(c.id)
        if (models.length) {
          await db.insert(apiModels).values(models.map((m) => ({ id: store.newId('mdl'), providerId: c.id, modelId: m.modelId, name: m.name, operation: m.operation ?? 'tts.synthesize', category: (m.operation ?? 'tts').split('.')[0], languages: m.languages, inputLimit: m.inputLimit, billingUnit: m.billingUnit, unitsPerChar: m.unitsPerChar, freeStatus: m.freeStatus, source: 'CATALOG' }))).onConflictDoNothing()
        }
        const price = (p: (typeof c.prices)[number]) => ({ id: store.newId('prc'), providerId: c.id, modelId: p.modelId, unit: p.unit, unitPrice: p.unitPrice, currency: p.currency, source: 'CATALOG', sourceUrl: c.links.pricing, createdBy: ctx.uid, ...(p.from ? { effectiveFrom: new Date(p.from) } : {}) })
        if (!created.length) {
          // Kurulu servise yalnız eksikler eklenir: fiyatı hiç olmayan modelin fiyatı ve yeni modellerin havuzlu kotaları.
          const ids = new Set(models.map((m) => m.modelId))
          const [have, accounts, policies] = await Promise.all([
            db.select({ modelId: apiPricingVersions.modelId, unit: apiPricingVersions.unit }).from(apiPricingVersions).where(eq(apiPricingVersions.providerId, c.id)),
            db.select({ id: apiProviderAccounts.id }).from(apiProviderAccounts).where(eq(apiProviderAccounts.providerId, c.id)),
            db.select({ name: apiQuotaPolicies.name, accountIds: apiQuotaPolicies.accountIds }).from(apiQuotaPolicies).where(eq(apiQuotaPolicies.providerId, c.id)),
          ])
          const prices = c.prices.filter((p) => p.modelId && ids.has(p.modelId) && !have.some((h) => h.modelId === p.modelId && h.unit === p.unit))
          if (prices.length) await db.insert(apiPricingVersions).values(prices.map(price))
          const quotas = accounts.flatMap((a) => c.quotas.filter((q) => q.pool && models.some((m) => m.pool === q.pool) && !policies.some((x) => x.name === q.name && (!x.accountIds.length || x.accountIds.includes(a.id)))).map((q) => catalogQuota(c, q, a.id, ctx.uid)))
          if (quotas.length) await db.insert(apiQuotaPolicies).values(quotas)
          continue
        }
        if (c.voices.length) {
          await db.insert(apiVoices).values(c.voices.map((v) => ({ id: store.newId('voc'), providerId: c.id, modelId: v.modelId ?? null, voiceId: v.voiceId, name: v.name, languages: v.languages ?? ['tr'], gender: v.gender, source: 'CATALOG' }))).onConflictDoNothing()
        }
        if (c.prices.length) {
          await db.insert(apiPricingVersions).values(c.prices.map(price))
        }
      }
      if (installed.length) await store.audit({ actor: ctx.uid, actorType: 'USER', action: 'catalog.install', resourceType: 'provider', resourceId: installed[0], after: { ids: installed }, outcome: 'SUCCESS' })
      return { installed }
    },
  },
  {
    method: 'GET', path: 'providers',
    run: async () => {
      const db = getDb()
      const [providers, accounts, creds, models, voices, policies, balances] = await Promise.all([
        db.select().from(apiProviders).orderBy(apiProviders.name), db.select().from(apiProviderAccounts), db.select(credentialColumns).from(apiCredentials),
        db.select({ providerId: apiModels.providerId, freeStatus: apiModels.freeStatus, n: sql<number>`count(*)::int` }).from(apiModels).groupBy(apiModels.providerId, apiModels.freeStatus),
        db.select({ providerId: apiVoices.providerId, n: sql<number>`count(*)::int` }).from(apiVoices).where(eq(apiVoices.enabled, true)).groupBy(apiVoices.providerId),
        db.select().from(apiQuotaPolicies).where(eq(apiQuotaPolicies.enabled, true)),
        db.select().from(apiCreditBalances).orderBy(desc(apiCreditBalances.observedAt)).limit(500),
      ])
      const states = await store.quotaStates(policies)
      return {
        providers: providers.map((p) => {
          const acc = accounts.filter((a) => a.providerId === p.id)
          return {
            ...p, adapterState: adapterState(p), modelCount: models.filter((m) => m.providerId === p.id).reduce((n, m) => n + m.n, 0), freeStatuses: models.filter((m) => m.providerId === p.id).map((m) => m.freeStatus),
            voiceCount: voices.find((v) => v.providerId === p.id)?.n ?? 0,
            accounts: acc.map((a) => ({ ...a, credentials: creds.filter((c) => c.accountId === a.id), balance: balances.find((b) => b.accountId === a.id) ?? null })),
            quotas: policies.filter((q) => q.providerId === p.id).map((q) => ({ ...q, state: states[q.id] ?? null })),
          }
        }),
      }
    },
  },
  {
    method: 'POST', path: 'providers',
    run: async ({ body, ctx }) => {
      const v = parse(providerCreate, body)
      if (catalogProvider(v.id)) throw new ApiCenterError('USE_CATALOG', 409, 'Bu sağlayıcı katalogda var; katalogdan ekleyin.')
      const [cat] = await getDb().select().from(apiCategories).where(eq(apiCategories.slug, v.category)).limit(1)
      if (!cat) throw notFound('Kategori')
      // Elle eklenen sağlayıcı kayıt amaçlıdır: adaptörü yazılana kadar çağrı yapılamaz.
      const r = await getDb().insert(apiProviders).values({ ...v, adapterId: null, createdBy: ctx.uid }).onConflictDoNothing().returning()
      if (!r.length) throw new ApiCenterError('ALREADY_EXISTS', 409, 'Bu kısa ad kullanılıyor.')
      await store.audit({ actor: ctx.uid, actorType: 'USER', action: 'provider.create', resourceType: 'provider', resourceId: v.id, after: v, outcome: 'SUCCESS' })
      return { provider: { ...r[0], adapterState: adapterState(r[0]) } }
    },
  },
  {
    method: 'GET', path: 'providers/:id',
    run: async ({ params: [id] }) => {
      const db = getDb()
      const p = await getProvider(id)
      const accounts = await db.select().from(apiProviderAccounts).where(eq(apiProviderAccounts.providerId, id))
      const [creds, versions, models, voices, policies, prices, balances, health] = await Promise.all([
        db.select(credentialColumns).from(apiCredentials).innerJoin(apiProviderAccounts, eq(apiProviderAccounts.id, apiCredentials.accountId)).where(eq(apiProviderAccounts.providerId, id)),
        db.select(versionColumns).from(apiCredentialVersions).innerJoin(apiCredentials, eq(apiCredentials.id, apiCredentialVersions.credentialId)).innerJoin(apiProviderAccounts, eq(apiProviderAccounts.id, apiCredentials.accountId)).where(eq(apiProviderAccounts.providerId, id)).orderBy(desc(apiCredentialVersions.version)),
        db.select().from(apiModels).where(eq(apiModels.providerId, id)).orderBy(apiModels.name), db.select().from(apiVoices).where(eq(apiVoices.providerId, id)).orderBy(apiVoices.name),
        db.select().from(apiQuotaPolicies).where(eq(apiQuotaPolicies.providerId, id)), db.select().from(apiPricingVersions).where(eq(apiPricingVersions.providerId, id)).orderBy(desc(apiPricingVersions.effectiveFrom)),
        db.select({ b: apiCreditBalances }).from(apiCreditBalances).innerJoin(apiProviderAccounts, eq(apiProviderAccounts.id, apiCreditBalances.accountId)).where(eq(apiProviderAccounts.providerId, id)).orderBy(desc(apiCreditBalances.observedAt)).limit(50),
        db.select({ h: apiHealthChecks }).from(apiHealthChecks).innerJoin(apiProviderAccounts, eq(apiProviderAccounts.id, apiHealthChecks.accountId)).where(eq(apiProviderAccounts.providerId, id)).orderBy(desc(apiHealthChecks.createdAt)).limit(30),
      ])
      const states = await store.quotaStates(policies)
      const tts = getTtsAdapter(p.adapterId)
      const media = getMediaAdapter(p.adapterId)
      const c = catalogProvider(id)
      return {
        provider: { ...p, adapterState: adapterState(p) }, accounts, credentials: creds.map((x) => ({ ...x, versions: versions.filter((v) => v.credentialId === x.id) })), models, voices,
        quotas: policies.map((q) => ({ ...q, state: states[q.id] ?? null })), prices, balances: balances.map((x) => x.b), health: health.map((x) => x.h), configFields: c?.configFields ?? [],
        tests: { connection: Boolean(tts?.check ?? media?.check), voices: Boolean(tts?.voices), models: Boolean(tts?.models ?? media?.modelList), balance: Boolean(tts?.balance ?? media?.balance), synthesize: Boolean(tts) },
      }
    },
  },
  {
    method: 'PATCH', path: 'providers/:id', reauth: true,
    run: async ({ params: [id], body, ctx }) => {
      const before = await getProvider(id)
      const v = parse(providerPatch, body)
      if (catalogProvider(id) && (v.baseUrl !== undefined || v.allowedHosts !== undefined || v.authType !== undefined || v.authHeader !== undefined)) {
        throw new ApiCenterError('LOCKED_FIELD', 409, 'Adaptörlü sağlayıcının adresi ve kimlik türü koddan gelir, panelden değişmez.')
      }
      const d = changes(before, v)
      if (d.changed) {
        await getDb().batch([
          getDb().update(apiProviders).set({ ...v, updatedAt: new Date() }).where(eq(apiProviders.id, id)),
          store.audit({ actor: ctx.uid, actorType: 'USER', action: 'provider.update', resourceType: 'provider', resourceId: id, before: d.before, after: d.after, outcome: 'SUCCESS' }),
        ])
      }
      return { provider: { ...(await getProvider(id)), adapterState: adapterState(before) } }
    },
  },
  {
    method: 'POST', path: 'accounts',
    run: async ({ body, ctx }) => {
      const v = parse(accountCreate, body)
      if (v.config?.paid) throw new ApiCenterError('INVALID_REQUEST', 400, 'Ücretli kullanım yalnız bütçe onayıyla açılır.')
      const p = await getProvider(v.providerId)
      const c = catalogProvider(p.id)
      const db = getDb()
      // Yeni hesap her zaman kapalı, yalnız ücretsiz ve elle kullanımda başlar.
      const id = store.newId('acc')
      const r = await db.insert(apiProviderAccounts).values({
        ...v, id, planType: v.planType ?? c?.planType ?? 'UNKNOWN', commercialUse: v.commercialUse ?? c?.commercialUse ?? 'UNKNOWN', commercialSource: v.commercialSource ?? c?.links.terms ?? null,
        overage: v.overage ?? c?.overage ?? 'UNKNOWN', enabled: false, automaticUse: false, freeOnly: true, fallbackAllowed: false, createdBy: ctx.uid,
      }).onConflictDoNothing().returning()
      if (!r.length) throw new ApiCenterError('ALREADY_EXISTS', 409, 'Bu ortamda aynı adlı hesap var.')
      if (c?.quotas.length) {
        // Katalog kotası "doğrulanmadı" olarak gelir: yönetici onaylayana kadar ücretsiz hak sayılmaz.
        await db.insert(apiQuotaPolicies).values(c.quotas.map((q) => catalogQuota(c, q, id, ctx.uid)))
      }
      await store.audit({ actor: ctx.uid, actorType: 'USER', action: 'account.create', resourceType: 'account', resourceId: id, environment: v.environment, after: v, outcome: 'SUCCESS' })
      return { account: r[0] }
    },
  },
  {
    method: 'PATCH', path: 'accounts/:id', reauth: true,
    run: async ({ params: [id], body, ctx }) => {
      const db = getDb()
      const [before] = await db.select().from(apiProviderAccounts).where(eq(apiProviderAccounts.id, id)).limit(1)
      if (!before) throw notFound('Hesap')
      const v = parse(accountPatch, body)
      // Ücretli onay yalnız bütçe ucundan verilir; hesap ayarı kaydedilirken değişmez.
      if (v.config) { const { paid: _, ...rest } = v.config; v.config = { ...rest, ...(before.config.paid ? { paid: before.config.paid } : {}) } }
      const d = changes(before, v)
      if (d.changed) {
        await db.batch([
          db.update(apiProviderAccounts).set({ ...v, updatedAt: new Date() }).where(eq(apiProviderAccounts.id, id)),
          store.audit({ actor: ctx.uid, actorType: 'USER', action: 'account.update', resourceType: 'account', resourceId: id, environment: before.environment, before: d.before, after: d.after, outcome: 'SUCCESS' }),
        ])
      }
      const [after] = await db.select().from(apiProviderAccounts).where(eq(apiProviderAccounts.id, id)).limit(1)
      return { account: after }
    },
  },
  {
    method: 'GET', path: 'models',
    run: async () => {
      const db = getDb()
      const [models, voices, providers] = await Promise.all([db.select().from(apiModels).orderBy(apiModels.providerId, apiModels.name), db.select().from(apiVoices).orderBy(apiVoices.providerId, apiVoices.name), db.select({ id: apiProviders.id, name: apiProviders.name }).from(apiProviders)])
      return { models, voices, providers }
    },
  },
  {
    method: 'POST', path: 'models',
    run: async ({ body, ctx }) => {
      const v = parse(modelCreate, body)
      const p = await getProvider(v.providerId)
      const r = await getDb().insert(apiModels).values({ ...v, id: store.newId('mdl'), category: p.category }).onConflictDoNothing().returning()
      if (!r.length) throw new ApiCenterError('ALREADY_EXISTS', 409, 'Bu model zaten kayıtlı.')
      await store.audit({ actor: ctx.uid, actorType: 'USER', action: 'model.create', resourceType: 'model', resourceId: r[0].id, after: v, outcome: 'SUCCESS' })
      return { model: r[0] }
    },
  },
  {
    method: 'PATCH', path: 'models/:id', reauth: true,
    run: async ({ params: [id], body, ctx }) => {
      const db = getDb()
      const [before] = await db.select().from(apiModels).where(eq(apiModels.id, id)).limit(1)
      if (!before) throw notFound('Model')
      const v = parse(z.object(modelFields).partial().strict(), body)
      const d = changes(before, v)
      if (d.changed) {
        await db.batch([
          db.update(apiModels).set({ ...v, updatedAt: new Date() }).where(eq(apiModels.id, id)),
          store.audit({ actor: ctx.uid, actorType: 'USER', action: 'model.update', resourceType: 'model', resourceId: id, before: d.before, after: d.after, outcome: 'SUCCESS' }),
        ])
      }
      return { ok: true }
    },
  },
  {
    method: 'POST', path: 'voices',
    run: async ({ body, ctx }) => {
      const v = parse(voiceCreate, body)
      await getProvider(v.providerId)
      const r = await getDb().insert(apiVoices).values({ ...v, id: store.newId('voc') }).onConflictDoNothing().returning()
      if (!r.length) throw new ApiCenterError('ALREADY_EXISTS', 409, 'Bu ses zaten kayıtlı.')
      await store.audit({ actor: ctx.uid, actorType: 'USER', action: 'voice.create', resourceType: 'voice', resourceId: r[0].id, after: v, outcome: 'SUCCESS' })
      return { voice: r[0] }
    },
  },
  {
    method: 'PATCH', path: 'voices/:id',
    run: async ({ params: [id], body, ctx }) => {
      const db = getDb()
      const [before] = await db.select().from(apiVoices).where(eq(apiVoices.id, id)).limit(1)
      if (!before) throw notFound('Ses')
      const v = parse(z.object(voiceFields).partial().strict(), body)
      const d = changes(before, v)
      if (d.changed) {
        await db.batch([
          db.update(apiVoices).set({ ...v, updatedAt: new Date() }).where(eq(apiVoices.id, id)),
          store.audit({ actor: ctx.uid, actorType: 'USER', action: 'voice.update', resourceType: 'voice', resourceId: id, before: d.before, after: d.after, outcome: 'SUCCESS' }),
        ])
      }
      return { ok: true }
    },
  },
  {
    method: 'POST', path: 'tests/check',
    run: async ({ body, ctx }) => {
      const v = parse(z.object({ kind: z.enum(['connection', 'voices', 'models', 'balance']), accountId: idSchema, credentialId: idSchema, versionId: idSchema.optional() }).strict(), body)
      const result = await runCheck({ ...v, actor: ctx.uid })
      await store.audit({ actor: ctx.uid, actorType: 'USER', action: `test.${v.kind}`, resourceType: 'account', resourceId: v.accountId, after: { status: result.status, httpStatus: result.httpStatus }, outcome: result.status === 'OK' ? 'SUCCESS' : 'FAILED' })
      return { result }
    },
  },
  {
    // Gerçek kota tüketir: tek istek, en çok 200 karakter, tüketim onayı zorunlu.
    method: 'POST', path: 'tests/synthesize',
    run: async ({ body, ctx }) => {
      const v = parse(z.object({
        accountId: idSchema, credentialId: idSchema, versionId: idSchema.optional(), model: modelIdSchema, voice: z.string().min(1).max(200).optional(), text: z.string().trim().min(1).max(200),
        consumptionAcknowledged: z.literal(true), attemptId: z.string().regex(/^[A-Za-z0-9-]{8,64}$/),
      }).strict(), body)
      const [row] = await getDb().select({ a: apiProviderAccounts, c: apiCredentials.accountId }).from(apiProviderAccounts).innerJoin(apiCredentials, and(eq(apiCredentials.accountId, apiProviderAccounts.id), eq(apiCredentials.id, v.credentialId))).where(eq(apiProviderAccounts.id, v.accountId)).limit(1)
      if (!row) throw notFound('Hesap veya anahtar')
      const req = parse(synthesizeSchema, { idempotencyKey: `panel-${v.attemptId}`, text: v.text, provider: row.a.providerId, model: v.model, ...(v.voice ? { voice: v.voice } : {}), purpose: 'panel-test' })
      const log = (outcome: 'SUCCESS' | 'FAILED', after: Record<string, unknown>) => store.audit({ actor: ctx.uid, actorType: 'USER', action: 'test.synthesize', resourceType: 'account', resourceId: v.accountId, environment: row.a.environment, after, outcome })
      try {
        const r = await synthesize(req, { id: 'admin-panel', environment: row.a.environment as ApiEnvironment, service: null, isTest: true, target: { accountId: v.accountId, credentialId: v.credentialId, versionId: v.versionId } })
        await log('SUCCESS', { provider: r.provider, model: r.model, unit: r.unit, units: r.units })
        return { result: r }
      } catch (e) {
        await log('FAILED', { code: e instanceof ApiCenterError ? e.code : 'INTERNAL' })
        throw e
      }
    },
  },
  {
    method: 'POST', path: 'pricing', reauth: true,
    run: async ({ body, ctx }) => {
      const v = parse(z.object({ providerId: idSchema, modelId: modelIdSchema.nullish(), unit: z.enum(METRICS), unitPrice: z.number().min(0).max(10_000), currency: z.enum(['USD', 'EUR', 'TRY']), effectiveFrom: dateSchema.optional(), sourceUrl: httpsUrl.nullish() }).strict(), body)
      const p = await getProvider(v.providerId)
      const prev = (await getDb().select().from(apiPricingVersions).where(and(eq(apiPricingVersions.providerId, v.providerId), eq(apiPricingVersions.unit, v.unit))).orderBy(desc(apiPricingVersions.effectiveFrom))).find((x) => x.modelId === (v.modelId ?? null))
      // Eski fiyat değişmez, yeni sürüm eklenir.
      const [r] = await getDb().insert(apiPricingVersions).values({ ...v, id: store.newId('prc'), source: 'MANUAL', createdBy: ctx.uid }).returning()
      if (prev && prev.unitPrice !== v.unitPrice) await store.raiseAlert({ dedupeKey: `price:${r.id}`, type: 'PRICE_CHANGED', severity: 'WARNING', message: `${p.name}: ${v.modelId ?? 'genel'} fiyatı güncellendi.`, providerId: p.id })
      await store.audit({ actor: ctx.uid, actorType: 'USER', action: 'pricing.create', resourceType: 'pricing', resourceId: r.id, before: prev ? { unitPrice: prev.unitPrice } : null, after: { providerId: v.providerId, modelId: v.modelId ?? null, unit: v.unit, unitPrice: v.unitPrice, currency: v.currency }, outcome: 'SUCCESS' })
      return { price: r }
    },
  },
]
