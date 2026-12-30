/** Sağlayıcı sınamaları. `consumesQuota: false` olanlar üretim yapmaz; seslendirme sınaması gateway hattından geçer. */
import 'server-only'
import { and, eq, inArray, sql } from 'drizzle-orm'
import { getDb } from '@/db'
import { apiCredentials, apiCredentialVersions, apiCreditBalances, apiHealthChecks, apiModels, apiProviderAccounts, apiProviders, apiVoices } from '@/db/schema/apiCenter'
import { getMediaAdapter, mediaEndpoint } from './adapters/media'
import { AdapterError, classifyError, endpointFor, getTtsAdapter, type AdapterContext } from './adapters/tts'
import { isMeteringEnabled } from './flags'
import * as store from './store'
import { ApiCenterError, type ApiEnvironment, type UpstreamError } from './types'
import { callUpstream, UpstreamFailure, type UpstreamRequest } from './upstream'

export type CheckKind = 'connection' | 'voices' | 'models' | 'balance'
export type CheckResult = { status: 'OK' | 'NOT_SUPPORTED' | UpstreamError; httpStatus: number | null; latencyMs: number; data?: Record<string, unknown> }

export async function runCheck(i: { kind: CheckKind; accountId: string; credentialId: string; versionId?: string; actor: string }): Promise<CheckResult> {
  const db = getDb()
  const [row] = await db.select({ a: apiProviderAccounts, p: apiProviders, c: { id: apiCredentials.id, accountId: apiCredentials.accountId, label: apiCredentials.label } })
    .from(apiProviderAccounts).innerJoin(apiProviders, eq(apiProviders.id, apiProviderAccounts.providerId))
    .innerJoin(apiCredentials, eq(apiCredentials.accountId, apiProviderAccounts.id)).where(eq(apiCredentials.id, i.credentialId)).limit(1)
  if (!row || row.a.id !== i.accountId) throw new ApiCenterError('NOT_FOUND', 404, 'Hesap veya anahtar bulunamadı.')
  if (!isMeteringEnabled()) throw new ApiCenterError('METERING_DISABLED', 503, 'Kullanım ölçümü kapalı; dış çağrı yapılmaz.')
  const { a: account, p: provider } = row
  const tts = getTtsAdapter(provider.adapterId)
  const all = getMediaAdapter(provider.adapterId)
  const media = tts ? undefined : all
  const adapter: Pick<NonNullable<typeof tts>, 'check' | 'voices' | 'models' | 'balance'> | undefined =
    tts || all ? { check: tts?.check ?? all?.check, voices: tts?.voices, balance: tts?.balance ?? all?.balance, models: all?.modelList ?? tts?.models } : undefined
  if (!adapter) throw new ApiCenterError('ADAPTER_REQUIRED', 409, 'Bu sağlayıcı için adaptör yazılmamış.')

  const build: ((c: AdapterContext) => UpstreamRequest) | undefined = i.kind === 'connection' ? adapter.check : adapter[i.kind]?.request
  if (!build) return { status: 'NOT_SUPPORTED', httpStatus: null, latencyMs: 0 }

  const environment = account.environment as ApiEnvironment
  const { secret, versionId } = await store.openCredential(i.credentialId, environment, i.versionId ? { versionId: i.versionId } : 'ACTIVE')
  const started = Date.now()
  let result: CheckResult
  let json: unknown = null
  try {
    const endpoint = (media ? mediaEndpoint : endpointFor)(provider.adapterId, account.config)
    const res = await callUpstream(build({ baseUrl: endpoint.baseUrl, config: account.config, secret }), { allowedHosts: endpoint.hosts, timeoutMs: Math.min(account.timeoutMs, 20_000), maxBytes: 5 * 1024 * 1024 })
    // Bazı medya servisleri hatayı HTTP 200 içinde bildirir; bağlantı denetiminde kendi yorumu geçerlidir.
    const problem = media ? media.checkProblem(res) : res.status >= 200 && res.status < 300 ? null : classifyError(res)
    const ok = problem === null
    result = { status: problem ?? 'OK', httpStatus: res.status, latencyMs: Date.now() - started }
    if (ok && i.kind !== 'connection') json = JSON.parse(res.body.toString('utf8'))
  } catch (e) {
    const code: UpstreamError = e instanceof AdapterError ? e.code : e instanceof UpstreamFailure ? (e.code === 'TIMEOUT' ? 'TIMEOUT' : e.code === 'BLOCKED_HOST' ? 'BLOCKED_HOST' : 'TEMPORARILY_UNAVAILABLE') : 'PROVIDER_ERROR'
    result = { status: code, httpStatus: null, latencyMs: Date.now() - started }
  }

  if (result.status === 'OK' && i.kind === 'voices') {
    const list = adapter.voices!.parse(json).filter((v) => v.voiceId && v.voiceId.length <= 200).slice(0, 500)
    if (list.length) {
      // Yöneticinin açıp kapattığı / işaretlediği alanlara dokunulmaz.
      const known = await db.select({ voiceId: apiVoices.voiceId }).from(apiVoices).where(eq(apiVoices.providerId, provider.id))
      const have = new Set(known.map((k) => k.voiceId))
      const fresh = list.filter((v) => !have.has(v.voiceId))
      if (fresh.length) {
        await db.insert(apiVoices).values(fresh.map((v) => ({ id: store.newId('voc'), providerId: provider.id, voiceId: v.voiceId, name: (v.name || v.voiceId).slice(0, 160), languages: v.languages, gender: v.gender, source: 'PROVIDER_CONFIRMED' }))).onConflictDoNothing()
      }
      result.data = { found: list.length, added: fresh.length }
    } else result.data = { found: 0, added: 0 }
  }
  if (result.status === 'OK' && i.kind === 'models') {
    const ids = [...new Set(adapter.models!.parse(json))].filter(Boolean)
    // Liste yalnız kapsadığı türü yargılar: ses modelleri listesinde olmayan görsel modeli «kaldırıldı» sayılmaz.
    const covers = (op: string) => (all?.modelList ? op === 'llm.generate' || provider.adapterId === 'google-gemini-tts' : op === 'tts.synthesize')
    const every = await db.select().from(apiModels).where(eq(apiModels.providerId, provider.id))
    const known = every.filter((k) => covers(k.operation))
    const unknown = all?.modelList ? [] : ids.filter((x) => !every.some((k) => k.modelId === x))
    const missing = known.filter((k) => k.status === 'ACTIVE' && ids.length > 0 && !ids.includes(k.modelId)).map((k) => k.modelId)
    // Servisin kaldırdığı model kullanımdan çıkar; geri gelirse yeniden açılır. Yöneticinin kapattığı modele dokunulmaz.
    const back = known.filter((k) => k.status === 'DEPRECATED' && ids.includes(k.modelId)).map((k) => k.modelId)
    const mark = (list: string[], status: string) => (list.length ? db.update(apiModels).set({ status, updatedAt: new Date() }).where(and(eq(apiModels.providerId, provider.id), inArray(apiModels.modelId, list))) : null)
    await Promise.all([mark(missing, 'DEPRECATED'), mark(back, 'ACTIVE')])
    // Yeni model kendiliğinden kullanıma açılmaz: birimi, fiyatı ve lisansı bilinmez.
    for (const m of unknown.slice(0, 20)) await store.raiseAlert({ dedupeKey: `new-model:${provider.id}:${m}`, type: 'NEW_MODEL', severity: 'INFO', message: `${provider.name}: yeni model görüldü (${m.slice(0, 120)}).`, providerId: provider.id })
    for (const m of missing.slice(0, 20)) await store.raiseAlert({ dedupeKey: `deprecated-model:${provider.id}:${m}`, type: 'MODEL_DEPRECATED', severity: 'WARNING', message: `${provider.name}: ${m} modeli sağlayıcının listesinde yok.`, providerId: provider.id })
    result.data = { found: ids.length, unknown: unknown.slice(0, 50), missing }
  }
  if (result.status === 'OK' && i.kind === 'balance') {
    const readings = adapter.balance!.parse(json).filter((b) => b.remaining !== null)
    if (readings.length) {
      await db.insert(apiCreditBalances).values(readings.map((b) => ({
        id: store.newId('bal'), accountId: account.id, kind: account.planType === 'FREE_TRIAL' ? 'TRIAL' : account.planType === 'PROMOTIONAL_CREDIT' ? 'PROMOTIONAL' : 'FREE',
        unit: b.metric, granted: b.limit, remaining: b.remaining, renewsAt: b.resetsAt ? new Date(b.resetsAt) : null, source: 'PROVIDER_CONFIRMED', createdBy: i.actor,
      })))
      result.data = { readings }
    } else result = { ...result, status: 'PROVIDER_ERROR' }
  }

  await Promise.all([
    db.insert(apiHealthChecks).values({ id: store.newId('hlt'), accountId: account.id, kind: i.kind, status: result.status, httpStatus: result.httpStatus, latencyMs: result.latencyMs }),
    i.kind === 'connection' ? db.update(apiProviderAccounts).set({ lastHealthStatus: result.status, lastHealthAt: new Date() }).where(eq(apiProviderAccounts.id, account.id)) : null,
    i.kind === 'connection' ? db.update(apiCredentialVersions).set({ verifyStatus: result.status, verifiedAt: new Date() }).where(eq(apiCredentialVersions.id, versionId)) : null,
  ])
  // Geçici bir ret yüzünden kapanan anahtar, denetim yeniden başarılı olunca açılır.
  if (result.status === 'OK' && i.kind === 'connection') {
    await store.rows(sql`UPDATE api_credentials SET status = 'ACTIVE', updated_at = now() WHERE id = ${i.credentialId} AND status = 'INVALID'
      AND EXISTS (SELECT 1 FROM api_credential_versions v WHERE v.id = ${versionId} AND v.state = 'ACTIVE')`)
  }
  if (result.status === 'INVALID_CREDENTIAL') {
    await store.raiseAlert({ dedupeKey: `invalid-credential:${i.credentialId}`, type: 'INVALID_CREDENTIAL', severity: 'CRITICAL', message: `${provider.name}: anahtar reddedildi (${row.c.label}).`, providerId: provider.id, resourceId: i.credentialId })
  }
  return result
}
