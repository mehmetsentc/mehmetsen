import 'server-only'
import { randomBytes } from 'node:crypto'
import { and, desc, eq, inArray, ne, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/db'
import { apiConnectedServices, apiCredentials, apiCredentialVersions, apiModels, apiProviderAccounts, apiProviders, apiQuotaPolicies } from '@/db/schema/apiCenter'
import { getMediaAdapter } from '../adapters/media'
import { getTtsAdapter } from '../adapters/tts'
import * as store from '../store'
import { ApiCenterError, OPERATIONS, SERVICE_TYPES } from '../types'
import { fingerprint, maskedHint, sealSecret } from '../vault'
import { credentialColumns, versionColumns } from './providers'
import { changes, dateSchema, envSchema, idSchema, modelIdSchema, notFound, parse, reqText, text, type Handler } from './shared'

const secretSchema = z.string().min(8).max(8192).refine((s) => s === s.trim() && !/[\u0000-\u0008\u000e-\u001f]/.test(s))

async function getCredential(id: string) {
  const [c] = await getDb().select({ ...credentialColumns, providerId: apiProviderAccounts.providerId }).from(apiCredentials).innerJoin(apiProviderAccounts, eq(apiProviderAccounts.id, apiCredentials.accountId)).where(eq(apiCredentials.id, id)).limit(1)
  if (!c) throw notFound('Anahtar')
  return c
}

async function stageVersion(credentialId: string, environment: string, version: number, secret: string, uid: string) {
  const id = store.newId('ver')
  const { sealed, kekId } = sealSecret(secret, { kind: 'credential', id, version, environment })
  return { id, credentialId, version, state: 'STAGED', secretSealed: sealed, kekId, fingerprint: fingerprint(secret), maskedHint: maskedHint(secret), createdBy: uid }
}

const serviceColumns = {
  id: apiConnectedServices.id, name: apiConnectedServices.name, type: apiConnectedServices.type, environment: apiConnectedServices.environment, status: apiConnectedServices.status, secretHint: apiConnectedServices.secretHint,
  secretVersion: apiConnectedServices.secretVersion, previousValidUntil: apiConnectedServices.previousValidUntil, allowedCategories: apiConnectedServices.allowedCategories, allowedProviders: apiConnectedServices.allowedProviders,
  allowedModels: apiConnectedServices.allowedModels, allowedOperations: apiConnectedServices.allowedOperations, lastSeenAt: apiConnectedServices.lastSeenAt, lastSuccessAt: apiConnectedServices.lastSuccessAt, createdBy: apiConnectedServices.createdBy, createdAt: apiConnectedServices.createdAt,
}
async function getServiceView(id: string) {
  const [s] = await getDb().select(serviceColumns).from(apiConnectedServices).where(eq(apiConnectedServices.id, id)).limit(1)
  if (!s) throw notFound('Servis')
  return s
}
const scopeFields = {
  allowedCategories: z.array(idSchema).max(40), allowedProviders: z.array(z.union([z.literal('*'), idSchema])).max(100), allowedModels: z.array(z.union([z.literal('*'), modelIdSchema])).max(200), allowedOperations: z.array(z.enum(OPERATIONS)).max(20),
}
const newServiceSecret = () => `nhs_${randomBytes(32).toString('base64url')}`

export const vaultHandlers: Handler[] = [
  {
    method: 'GET', path: 'credentials',
    run: async () => {
      const db = getDb()
      const [creds, versions, accounts, providers] = await Promise.all([
        db.select(credentialColumns).from(apiCredentials).orderBy(desc(apiCredentials.createdAt)), db.select(versionColumns).from(apiCredentialVersions).orderBy(desc(apiCredentialVersions.version)),
        db.select({ id: apiProviderAccounts.id, label: apiProviderAccounts.label, providerId: apiProviderAccounts.providerId, environment: apiProviderAccounts.environment }).from(apiProviderAccounts),
        db.select({ id: apiProviders.id, name: apiProviders.name, adapterId: apiProviders.adapterId }).from(apiProviders),
      ])
      return { credentials: creds.map((c) => ({ ...c, versions: versions.filter((v) => v.credentialId === c.id) })), accounts, providers: providers.map((p) => ({ id: p.id, name: p.name, canVerify: Boolean(getTtsAdapter(p.adapterId)?.check ?? getMediaAdapter(p.adapterId)?.check) })) }
    },
  },
  {
    method: 'POST', path: 'credentials', reauth: true,
    run: async ({ body, ctx }) => {
      const v = parse(z.object({ accountId: idSchema, label: reqText(120), purpose: text(240).nullish(), scopes: z.array(text(80)).max(20).default([]), expiresAt: dateSchema.nullish(), secret: secretSchema }).strict(), body)
      const db = getDb()
      const [account] = await db.select().from(apiProviderAccounts).where(eq(apiProviderAccounts.id, v.accountId)).limit(1)
      if (!account) throw notFound('Hesap')
      const id = store.newId('crd')
      const version = await stageVersion(id, account.environment, 1, v.secret, ctx.uid)
      const [dup] = await db.select({ credentialId: apiCredentialVersions.credentialId }).from(apiCredentialVersions).where(and(eq(apiCredentialVersions.fingerprint, version.fingerprint), ne(apiCredentialVersions.state, 'REVOKED'))).limit(1)
      const [exists] = await db.select({ id: apiCredentials.id }).from(apiCredentials).where(and(eq(apiCredentials.accountId, account.id), eq(apiCredentials.label, v.label))).limit(1)
      if (exists) throw new ApiCenterError('ALREADY_EXISTS', 409, 'Bu hesapta aynı etiketli anahtar var; yeni sürüm ekleyin.')
      await db.batch([
        db.insert(apiCredentials).values({ id, accountId: account.id, environment: account.environment, label: v.label, purpose: v.purpose ?? null, scopes: v.scopes, expiresAt: v.expiresAt ?? null, createdBy: ctx.uid }),
        db.insert(apiCredentialVersions).values(version),
        store.audit({ actor: ctx.uid, actorType: 'USER', action: 'credential.create', resourceType: 'credential', resourceId: id, environment: account.environment, after: { label: v.label, version: 1, fingerprint: version.fingerprint }, outcome: 'SUCCESS' }),
      ])
      return { credentialId: id, versionId: version.id, maskedHint: version.maskedHint, duplicateOf: dup?.credentialId ?? null }
    },
  },
  {
    // Rotasyon 1. adım: yeni sürüm hazırlanır, eskisi çalışmaya devam eder.
    method: 'POST', path: 'credentials/:id/versions', reauth: true,
    run: async ({ params: [id], body, ctx }) => {
      const v = parse(z.object({ secret: secretSchema }).strict(), body)
      const c = await getCredential(id)
      if (c.status === 'REVOKED') throw new ApiCenterError('REVOKED', 409, 'İptal edilmiş anahtara sürüm eklenemez.')
      const db = getDb()
      const [last] = await db.select({ version: apiCredentialVersions.version }).from(apiCredentialVersions).where(eq(apiCredentialVersions.credentialId, id)).orderBy(desc(apiCredentialVersions.version)).limit(1)
      const version = await stageVersion(id, c.environment, (last?.version ?? 0) + 1, v.secret, ctx.uid)
      await db.batch([
        // Yarım kalmış eski taslak sürüm silinir; kasada boşta anahtar kalmaz.
        db.update(apiCredentialVersions).set({ state: 'REVOKED', secretSealed: null, retiredAt: new Date() }).where(and(eq(apiCredentialVersions.credentialId, id), eq(apiCredentialVersions.state, 'STAGED'))),
        db.insert(apiCredentialVersions).values(version),
        store.audit({ actor: ctx.uid, actorType: 'USER', action: 'credential.stage', resourceType: 'credential', resourceId: id, environment: c.environment, after: { version: version.version, fingerprint: version.fingerprint }, outcome: 'SUCCESS' }),
      ])
      return { versionId: version.id, version: version.version, maskedHint: version.maskedHint }
    },
  },
  {
    method: 'POST', path: 'credentials/:id/activate', reauth: true,
    run: async ({ params: [id], body, ctx }) => {
      const v = parse(z.object({ versionId: idSchema, acceptUnverified: z.boolean().default(false) }).strict(), body)
      const c = await getCredential(id)
      if (c.status === 'REVOKED') throw new ApiCenterError('REVOKED', 409, 'Anahtar iptal edilmiş.')
      const db = getDb()
      const [ver] = await db.select(versionColumns).from(apiCredentialVersions).where(and(eq(apiCredentialVersions.id, v.versionId), eq(apiCredentialVersions.credentialId, id))).limit(1)
      if (!ver) throw notFound('Sürüm')
      if (ver.state !== 'STAGED') throw new ApiCenterError('INVALID_STATE', 409, 'Yalnız hazırlanan sürüm etkinleştirilebilir.')
      if (ver.verifyStatus !== 'OK' && !v.acceptUnverified) throw new ApiCenterError('NOT_VERIFIED', 409, 'Önce bağlantı testi başarılı olmalı.')
      const now = new Date()
      await db.batch([
        db.update(apiCredentialVersions).set({ state: 'RETIRED', retiredAt: now }).where(and(eq(apiCredentialVersions.credentialId, id), eq(apiCredentialVersions.state, 'ACTIVE'))),
        db.update(apiCredentialVersions).set({ state: 'ACTIVE', activatedAt: now }).where(and(eq(apiCredentialVersions.id, ver.id), eq(apiCredentialVersions.state, 'STAGED'))),
        db.update(apiCredentials).set({ status: 'ACTIVE', updatedAt: now }).where(and(eq(apiCredentials.id, id), ne(apiCredentials.status, 'REVOKED'))),
        store.audit({ actor: ctx.uid, actorType: 'USER', action: 'credential.activate', resourceType: 'credential', resourceId: id, environment: c.environment, after: { version: ver.version, verifyStatus: ver.verifyStatus, acceptUnverified: v.acceptUnverified }, outcome: 'SUCCESS' }),
      ])
      return { ok: true }
    },
  },
  {
    // Rotasyon son adımı: emekli sürümlerin şifreli değeri kalıcı silinir.
    method: 'POST', path: 'credentials/:id/retire-old', reauth: true,
    run: async ({ params: [id], ctx }) => {
      const c = await getCredential(id)
      const db = getDb()
      await db.batch([
        db.update(apiCredentialVersions).set({ state: 'REVOKED', secretSealed: null }).where(and(eq(apiCredentialVersions.credentialId, id), eq(apiCredentialVersions.state, 'RETIRED'))),
        store.audit({ actor: ctx.uid, actorType: 'USER', action: 'credential.retire_old', resourceType: 'credential', resourceId: id, environment: c.environment, outcome: 'SUCCESS' }),
      ])
      return { ok: true }
    },
  },
  {
    method: 'POST', path: 'credentials/:id/revoke', reauth: true,
    run: async ({ params: [id], ctx }) => {
      const c = await getCredential(id)
      const db = getDb()
      await db.batch([
        db.update(apiCredentials).set({ status: 'REVOKED', updatedAt: new Date() }).where(eq(apiCredentials.id, id)),
        db.update(apiCredentialVersions).set({ state: 'REVOKED', secretSealed: null, retiredAt: new Date() }).where(and(eq(apiCredentialVersions.credentialId, id), ne(apiCredentialVersions.state, 'REVOKED'))),
        store.audit({ actor: ctx.uid, actorType: 'USER', action: 'credential.revoke', resourceType: 'credential', resourceId: id, environment: c.environment, before: { status: c.status }, after: { status: 'REVOKED' }, outcome: 'SUCCESS' }),
      ])
      return { ok: true, note: 'Sağlayıcının kendi panelinden de iptal edin.' }
    },
  },

  // ── Bağlı servisler ──────────────────────────────────────────────────────
  {
    method: 'GET', path: 'services',
    run: async () => {
      const db = getDb()
      const [services, policies, usage, providers, models] = await Promise.all([
        db.select(serviceColumns).from(apiConnectedServices).orderBy(apiConnectedServices.name),
        db.select().from(apiQuotaPolicies).where(and(eq(apiQuotaPolicies.scope, 'SERVICE'), eq(apiQuotaPolicies.enabled, true))),
        store.rows<{ service_id: string; n: string }>(sql`SELECT service_id, sum(requests) AS n FROM api_usage_daily GROUP BY 1`),
        db.select({ id: apiProviders.id, name: apiProviders.name }).from(apiProviders), db.select({ modelId: apiModels.modelId, providerId: apiModels.providerId }).from(apiModels),
      ])
      const states = await store.quotaStates(policies)
      return { services: services.map((s) => ({ ...s, totalRequests: Number(usage.find((u) => u.service_id === s.id)?.n ?? 0), quotas: policies.filter((p) => p.serviceId === s.id).map((p) => ({ ...p, state: states[p.id] ?? null })) })), providers, models }
    },
  },
  {
    method: 'POST', path: 'services', reauth: true,
    run: async ({ body, ctx }) => {
      const v = parse(z.object({ name: reqText(120), type: z.enum(SERVICE_TYPES), environment: envSchema, allowedCategories: scopeFields.allowedCategories.default([]), allowedProviders: scopeFields.allowedProviders.default([]), allowedModels: scopeFields.allowedModels.default([]), allowedOperations: scopeFields.allowedOperations.default([]), dailyRequestLimit: z.number().int().positive().max(1_000_000), minuteRequestLimit: z.number().int().positive().max(10_000) }).strict(), body)
      const { dailyRequestLimit, minuteRequestLimit, ...service } = v
      const db = getDb()
      const [exists] = await db.select({ id: apiConnectedServices.id }).from(apiConnectedServices).where(and(eq(apiConnectedServices.name, v.name), eq(apiConnectedServices.environment, v.environment))).limit(1)
      if (exists) throw new ApiCenterError('ALREADY_EXISTS', 409, 'Bu ortamda aynı adlı servis var.')
      const id = store.newId('svc')
      const secret = newServiceSecret()
      const { sealed } = sealSecret(secret, { kind: 'service', id, version: 1, environment: v.environment })
      const policy = (name: string, period: string, limitAmount: number) => ({ id: store.newId('qta'), name, scope: 'SERVICE', serviceId: id, metric: 'REQUEST', period, timezone: 'Europe/Istanbul', limitAmount, source: 'MANUAL', createdBy: ctx.uid })
      await db.batch([
        db.insert(apiConnectedServices).values({ ...service, id, secretSealed: sealed, secretHint: maskedHint(secret), createdBy: ctx.uid }),
        db.insert(apiQuotaPolicies).values([policy('Servis günlük istek', 'DAY', dailyRequestLimit), policy('Servis dakika sınırı', 'MINUTE', minuteRequestLimit)]),
        store.audit({ actor: ctx.uid, actorType: 'USER', action: 'service.create', resourceType: 'service', resourceId: id, environment: v.environment, after: service, outcome: 'SUCCESS' }),
      ])
      // Servisin kendi imza anahtarı yalnız bu yanıtta, bir kez görünür.
      return { serviceId: id, signingSecretOnce: secret }
    },
  },
  {
    method: 'PATCH', path: 'services/:id', reauth: true,
    run: async ({ params: [id], body, ctx }) => {
      const before = await getServiceView(id)
      const v = parse(z.object({ ...scopeFields, status: z.enum(['ACTIVE', 'SUSPENDED']) }).partial().strict(), body)
      if (before.status === 'REVOKED') throw new ApiCenterError('REVOKED', 409, 'İptal edilmiş servis değiştirilemez.')
      const d = changes(before, v)
      if (d.changed) {
        await getDb().batch([
          getDb().update(apiConnectedServices).set({ ...v, updatedAt: new Date() }).where(eq(apiConnectedServices.id, id)),
          store.audit({ actor: ctx.uid, actorType: 'USER', action: 'service.update', resourceType: 'service', resourceId: id, environment: before.environment, before: d.before, after: d.after, outcome: 'SUCCESS' }),
        ])
      }
      return { service: await getServiceView(id) }
    },
  },
  {
    method: 'POST', path: 'services/:id/rotate', reauth: true,
    run: async ({ params: [id], body, ctx }) => {
      const { overlapMinutes } = parse(z.object({ overlapMinutes: z.number().int().min(0).max(1440).default(60) }).strict(), body)
      const db = getDb()
      const [s] = await db.select().from(apiConnectedServices).where(eq(apiConnectedServices.id, id)).limit(1)
      if (!s) throw notFound('Servis')
      if (s.status === 'REVOKED') throw new ApiCenterError('REVOKED', 409, 'İptal edilmiş servis yenilenemez.')
      const secret = newServiceSecret()
      const version = s.secretVersion + 1
      const { sealed } = sealSecret(secret, { kind: 'service', id, version, environment: s.environment })
      const updated = await db.update(apiConnectedServices).set({
        secretSealed: sealed, secretHint: maskedHint(secret), secretVersion: version, previousSecretSealed: overlapMinutes ? s.secretSealed : null,
        previousValidUntil: overlapMinutes ? new Date(Date.now() + overlapMinutes * 60_000) : null, updatedAt: new Date(),
      }).where(and(eq(apiConnectedServices.id, id), eq(apiConnectedServices.secretVersion, s.secretVersion), inArray(apiConnectedServices.status, ['ACTIVE', 'SUSPENDED']))).returning({ id: apiConnectedServices.id })
      if (!updated.length) throw new ApiCenterError('CONFLICT', 409, 'Servis aynı anda değişti; yeniden deneyin.')
      await store.audit({ actor: ctx.uid, actorType: 'USER', action: 'service.rotate', resourceType: 'service', resourceId: id, environment: s.environment, after: { version, overlapMinutes }, outcome: 'SUCCESS' })
      return { serviceId: id, signingSecretOnce: secret }
    },
  },
  {
    method: 'POST', path: 'services/:id/revoke', reauth: true,
    run: async ({ params: [id], ctx }) => {
      const s = await getServiceView(id)
      const db = getDb()
      await db.batch([
        db.update(apiConnectedServices).set({ status: 'REVOKED', secretSealed: null, previousSecretSealed: null, previousValidUntil: null, updatedAt: new Date() }).where(eq(apiConnectedServices.id, id)),
        store.audit({ actor: ctx.uid, actorType: 'USER', action: 'service.revoke', resourceType: 'service', resourceId: id, environment: s.environment, before: { status: s.status }, after: { status: 'REVOKED' }, outcome: 'SUCCESS' }),
      ])
      return { ok: true }
    },
  },
]
