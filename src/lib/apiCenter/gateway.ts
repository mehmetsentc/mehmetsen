/**
 * API Gateway — kimliği doğrulanmış servis isteğini tanımlı işleme çevirir:
 * yetki → yönlendirme → atomik kota rezervasyonu → kasa → adaptör → sağlayıcı → defter → sonuç.
 *
 * Serbest URL, başlık veya model kabul etmez. Ölçüm kapalıysa çağrı yapmaz.
 */
import 'server-only'
import { z } from 'zod'
import { AdapterError, classifyError, endpointFor, getTtsAdapter, type SynthesisOutput } from './adapters/tts'
import { isAutoRoutingEnabled, isGatewayTtsEnabled, isMeteringEnabled, isPaidRoutingEnabled } from './flags'
import { consumption, denialCode, rankCandidates, type Candidate, type PolicyRow, type Rejection, type RoutingConfig, type ServiceRow } from './router'
import * as store from './store'
import { ApiCenterError, MONEY_METRICS, type ApiEnvironment, type Metric, type RoutingMode, type UpstreamError } from './types'
import { callUpstream, UpstreamFailure } from './upstream'
import { keyedHash } from './vault'
import { getDb } from '@/db'
import { apiQuotaPolicies } from '@/db/schema/apiCenter'
import { and, eq } from 'drizzle-orm'

export const OPERATION = 'tts.synthesize'
const CATEGORY = 'tts'
const slug = (max: number) => z.string().min(1).max(max).regex(/^[\p{L}\p{N}@._:/ -]+$/u)

export const synthesizeSchema = z
  .object({
    idempotencyKey: z.string().min(8).max(128).regex(/^[A-Za-z0-9._:-]+$/),
    text: z.string().min(1).max(20_000).refine((t) => t.trim().length > 0),
    language: z.string().regex(/^[a-z]{2}$/).default('tr'),
    provider: slug(64).optional(),
    model: slug(160).optional(),
    voice: slug(200).optional(),
    gender: z.enum(['MALE', 'FEMALE']).optional(),
    speed: z.number().min(0.5).max(2).default(1),
    purpose: z.string().max(48).regex(/^[A-Za-z0-9._:-]+$/).optional(),
    allowVoiceChange: z.boolean().default(false),
  })
  .strict()
  .refine((r) => !(r.model || r.voice) || r.provider, { message: 'model / voice için provider gerekli' })
export type SynthesizeRequest = z.infer<typeof synthesizeSchema>

export type Caller = {
  id: string
  environment: ApiEnvironment
  service: ServiceRow | null
  isTest: boolean
  /** Yalnız panel sınaması: belirli hesap, anahtar ve henüz etkin olmayan sürüm. */
  target?: { accountId: string; credentialId: string; versionId?: string }
}
export type SynthesizeResult = {
  requestId: string
  status: 'SUCCEEDED'
  provider: string
  model: string
  voice: string | null
  requestedVoice: string | null
  fallbackFrom: string | null
  cached: boolean
  contentType: string
  audioUrl: string | null
  audioBase64: string | null
  unit: string
  units: number
  unitsState: 'PROVIDER_CONFIRMED' | 'ESTIMATED'
}

const normalize = (t: string) => t.normalize('NFC').replace(/\s+/g, ' ').trim()
const FORMAT = 'mp3'

function cacheKeyFor(tenant: string, environment: string, text: string, p: { provider: string; model: string; version: string | null; voice: string | null; language: string; speed: number }): string {
  return keyedHash('tts-cache', JSON.stringify(['v1', tenant, environment, normalize(text), p.provider, p.model, p.version, p.voice, p.language, p.speed, FORMAT]))
}

async function servicePolicies(serviceId: string): Promise<PolicyRow[]> {
  return getDb().select().from(apiQuotaPolicies).where(and(eq(apiQuotaPolicies.serviceId, serviceId), eq(apiQuotaPolicies.enabled, true)))
}

/** Servisin kendi sınırları. Ölçülemeyen sınır yok sayılmaz: null döner, aday elenir. */
function serviceItems(policies: PolicyRow[], c: Candidate, text: string): Candidate['items'] | null {
  const use = consumption(text, c.model)
  const listCost = c.price ? c.units * c.price.unitPrice : null
  const items: Candidate['items'] = []
  for (const p of policies) {
    const money = MONEY_METRICS.includes(p.metric)
    // Ücretsiz haktan giden çağrı servisin harcama sınırını azaltmaz.
    if (money && c.isFree) continue
    const amount = money ? (c.price?.currency === p.metric ? listCost : null) : use[p.metric as Metric]
    if (amount === null || amount === undefined) return null
    items.push({ policyId: p.id, amount })
  }
  return items
}

/** Google Cloud TTS'in ücretsiz hakkı canlı Reels akışıyla ortaktır; aynı sayaçtan düşülür. */
async function reserveSharedGoogle(text: string, voice: string | null): Promise<{ refund: () => Promise<void> } | null> {
  const { reserveTtsChars, refundTtsChars, TtsQuotaError } = await import('@/lib/reels/ttsQuota')
  try {
    const r = await reserveTtsChars(text, voice ?? '')
    if (r.overFree) {
      // Reels için verilmiş aşım onayı gateway'i ücretli yapmaz.
      await refundTtsChars(r)
      return null
    }
    return { refund: () => refundTtsChars(r) }
  } catch (e) {
    if (e instanceof TtsQuotaError) return null
    throw e
  }
}

type Attempt =
  | { kind: 'ok'; output: SynthesisOutput; status: number; latencyMs: number }
  | { kind: 'failed'; code: UpstreamError; status: number | null; latencyMs: number; executed: 'NO' | 'MAYBE_CHARGED' }
  | { kind: 'uncertain'; code: UpstreamError; latencyMs: number }

async function callProvider(c: Candidate, secret: string, req: { text: string; language: string; speed: number }): Promise<Attempt> {
  const adapter = getTtsAdapter(c.provider.adapterId)!
  const started = Date.now()
  const took = () => Date.now() - started
  try {
    const endpoint = endpointFor(c.provider.adapterId, c.account.config)
    const speed = adapter.speed ? Math.min(Math.max(req.speed, adapter.speed[0]), adapter.speed[1]) : 1
    const upstream = adapter.synthesize(
      { baseUrl: endpoint.baseUrl, config: c.account.config, secret },
      { text: req.text, model: c.model.modelId, voice: c.voice, language: req.language, speed },
    )
    const res = await callUpstream(upstream, { allowedHosts: endpoint.hosts, timeoutMs: c.account.timeoutMs })
    if (res.status < 200 || res.status >= 300) {
      return { kind: 'failed', code: classifyError(res), status: res.status, latencyMs: took(), executed: res.status >= 500 ? 'MAYBE_CHARGED' : 'NO' }
    }
    try {
      return { kind: 'ok', output: adapter.parse(res), status: res.status, latencyMs: took() }
    } catch (e) {
      // 2xx geldi ama ses yok: sağlayıcı saymış olabilir.
      const code = e instanceof AdapterError ? e.code : 'PROVIDER_ERROR'
      return { kind: 'failed', code, status: res.status, latencyMs: took(), executed: ['QUOTA_EXHAUSTED', 'INVALID_CREDENTIAL'].includes(code) ? 'NO' : 'MAYBE_CHARGED' }
    }
  } catch (e) {
    if (e instanceof UpstreamFailure) {
      const code: UpstreamError = e.code === 'TIMEOUT' ? 'TIMEOUT' : e.code === 'BLOCKED_HOST' ? 'BLOCKED_HOST' : 'TEMPORARILY_UNAVAILABLE'
      return e.sent ? { kind: 'uncertain', code, latencyMs: took() } : { kind: 'failed', code, status: null, latencyMs: took(), executed: 'NO' }
    }
    return { kind: 'failed', code: e instanceof AdapterError ? e.code : 'PROVIDER_ERROR', status: null, latencyMs: took(), executed: 'NO' }
  }
}

const BREAKER: UpstreamError[] = ['TEMPORARILY_UNAVAILABLE', 'PROVIDER_ERROR', 'TIMEOUT', 'INVALID_CREDENTIAL', 'UNAUTHORIZED', 'FORBIDDEN']
const RETRYABLE: UpstreamError[] = ['TEMPORARILY_UNAVAILABLE', 'RATE_LIMITED']

export async function synthesize(req: SynthesizeRequest, caller: Caller): Promise<SynthesizeResult> {
  if (!isMeteringEnabled()) throw new ApiCenterError('METERING_DISABLED', 503, 'Kullanım ölçümü kapalı; ölçülmeyen çağrı yapılmaz.')
  if (!caller.isTest && !isGatewayTtsEnabled()) throw new ApiCenterError('GATEWAY_DISABLED', 503, 'Seslendirme gateway\'i kapalı.')
  if (!caller.isTest) {
    const scope = caller.service
    const has = (l: string[] | undefined, x: string) => Boolean(l && (l.includes('*') || l.includes(x)))
    if (!scope || !has(scope.allowedOperations, OPERATION) || !has(scope.allowedCategories, CATEGORY)) {
      throw new ApiCenterError('FORBIDDEN', 403, 'Bu servis bu işlem için yetkili değil.')
    }
  }

  const requestId = store.newId('req')
  const requestHash = keyedHash('request', JSON.stringify({ ...req, idempotencyKey: undefined }))
  const claim = await store.claimRequest({ id: requestId, serviceId: caller.id, idempotencyKey: req.idempotencyKey, requestHash, operation: OPERATION })
  if (!claim.created) {
    const e = claim.existing
    if (!e || e.requestHash !== requestHash) throw new ApiCenterError('IDEMPOTENCY_CONFLICT', 409, 'Bu idempotencyKey başka bir istekte kullanıldı.')
    const prev = e.result as SynthesizeResult | null
    if (e.status === 'SUCCEEDED' && prev?.audioUrl) return { ...prev, cached: true }
    throw new ApiCenterError(e.status === 'RUNNING' ? 'IN_PROGRESS' : `ALREADY_${e.status}`, 409, 'Bu istek daha önce işlendi; yeniden üretim yapılmadı.', { requestId: e.id })
  }

  let attempt = 0
  const base = {
    request_id: requestId, environment: caller.environment, service_id: caller.id, purpose: req.purpose ?? null, is_test: caller.isTest,
    category: CATEGORY, operation: OPERATION, input_size: [...req.text].length,
  }
  const rejected: Rejection[] = []
  let lastFailure: { code: string; uncertain: boolean } | null = null
  let calls = 0
  let settled = false

  try {
    const [snapshot, policy, settings, svcPolicies] = await Promise.all([
      store.loadSnapshot(caller.environment, OPERATION), store.loadRoutingPolicy(caller.environment, OPERATION), store.getSettings(), servicePolicies(caller.id),
    ])
    const autoRouting = isAutoRoutingEnabled() && policy?.enabled === true
    if (!req.provider && !autoRouting) throw new ApiCenterError('PROVIDER_REQUIRED', 400, 'Otomatik yönlendirme kapalı; sağlayıcı belirtilmeli.')
    const cfg: RoutingConfig = {
      mode: (policy?.enabled ? policy.mode : 'FREE_ONLY') as RoutingMode, providerOrder: policy?.providerOrder ?? [],
      allowVoiceChange: policy?.enabled ? policy.allowVoiceChange : false, autoRouting, paidRouting: isPaidRoutingEnabled(),
    }
    const useCache = settings.cacheEnabled && !caller.isTest
    const { isR2Configured, getStorage } = await import('@/lib/storage')

    const fromCache = async (provider: string, model: { modelId: string; version: string | null }, voice: string | null): Promise<SynthesizeResult | null> => {
      const key = cacheKeyFor(caller.id, caller.environment, req.text, { provider, model: model.modelId, version: model.version, voice, language: req.language, speed: req.speed })
      const hit = await store.findCached(key, caller.id)
      if (!hit) return null
      await Promise.all([
        store.noteCacheHit(key),
        store.recordTerminal({ ...base, id: store.newId('evt'), attempt: ++attempt, provider_id: provider, model_id: model.modelId, voice_id: voice, unit: hit.unit, units_estimated: hit.units, is_free: true, status: 'CACHE_HIT' }),
      ])
      return {
        requestId, status: 'SUCCEEDED', provider, model: model.modelId, voice, requestedVoice: req.voice ?? null, fallbackFrom: req.provider && req.provider !== provider ? req.provider : null,
        cached: true, contentType: hit.contentType, audioUrl: getStorage().getPublicUrl(hit.storageKey), audioBase64: null, unit: hit.unit, units: 0, unitsState: 'ESTIMATED',
      }
    }
    const succeed = async (r: SynthesizeResult) => {
      await store.completeRequest(requestId, 'SUCCEEDED', { ...r, audioBase64: null })
      settled = true
      return r
    }

    // Sağlayıcı + model + ses belliyse önbelleğe kotadan önce bakılır: kota bitmiş olsa da üretilmiş ses kullanılır.
    if (useCache && req.provider && req.model && req.voice) {
      const p = snapshot.providers.find((x) => x.id === req.provider && x.enabled)
      const md = snapshot.models.find((x) => x.providerId === req.provider && x.modelId === req.model)
      const scope = caller.service!
      const inScope = (l: string[], x: string) => l.includes('*') || l.includes(x)
      if (p && md && inScope(scope.allowedProviders, p.id) && inScope(scope.allowedModels, md.modelId)) {
        const hit = await fromCache(p.id, md, req.voice)
        if (hit) return await succeed(hit)
      }
    }

    // Panel sınamasında anahtar henüz etkin olmayabilir; yalnız hedeflenen sürüm kullanılır.
    if (caller.target) {
      const t = caller.target
      snapshot.credentials = snapshot.credentials
        .filter((c) => c.id === t.credentialId && c.accountId === t.accountId)
        .map((c) => ({ ...c, status: 'ACTIVE', activeVersionId: t.versionId ?? c.activeVersionId }))
    }
    const ranked = rankCandidates(
      {
        environment: caller.environment, operation: OPERATION, text: req.text, language: req.language, provider: req.provider, account: caller.target?.accountId,
        credential: caller.target?.credentialId, model: req.model, voice: req.voice, gender: req.gender, allowVoiceChange: req.allowVoiceChange, isTest: caller.isTest,
        scope: caller.isTest ? null : caller.service,
      },
      snapshot, cfg,
    )
    rejected.push(...ranked.rejected)

    const maxAttempts = Math.min(Math.max(policy?.maxAttempts ?? 1, 1), 5)
    let first: Candidate | null = null
    outer: for (const c of ranked.eligible) {
      if (first && c !== first && !c.account.fallbackAllowed) {
        rejected.push({ provider: c.provider.id, account: c.account.id, model: c.model.modelId, reason: 'FALLBACK_OFF' })
        continue
      }
      if (useCache) {
        const hit = await fromCache(c.provider.id, c.model, c.voice)
        if (hit) return await succeed(hit)
      }
      const extra = serviceItems(svcPolicies, c, req.text)
      if (!extra) { rejected.push({ provider: c.provider.id, account: c.account.id, model: c.model.modelId, reason: 'QUOTA_UNMEASURABLE' }); continue }

      for (let retry = 0; retry <= Math.min(c.account.maxRetries, 3); retry++) {
        if (calls >= maxAttempts) break outer
        const secret = (await store.openCredential(c.credential.id, caller.environment, caller.target?.versionId ? { versionId: caller.target.versionId } : 'ACTIVE')).secret
        const eventId = store.newId('evt')
        const held = await store.reserve(
          {
            ...base, id: eventId, attempt: ++attempt, provider_id: c.provider.id, account_id: c.account.id, credential_id: c.credential.id, model_id: c.model.modelId, voice_id: c.voice,
            unit: c.unit, units_estimated: c.units, cost_estimated: c.cost, currency: c.price?.currency ?? null, pricing_version_id: c.price?.id ?? null, is_free: c.isFree,
            fallback_from: first && c !== first ? first.provider.id : null,
          },
          [...c.items, ...extra], Math.ceil(c.account.timeoutMs / 1000) + 60,
        )
        if (!held.ok) {
          rejected.push({ provider: c.provider.id, account: c.account.id, model: c.model.modelId, reason: held.reason })
          continue outer
        }
        const shared = c.provider.adapterId === 'google-cloud-tts' ? await reserveSharedGoogle(req.text, c.voice).catch(async (e) => {
          await store.finalize(eventId, 'FAILED', {}, { error_category: 'QUOTA_STORE_ERROR' })
          throw e
        }) : undefined
        if (shared === null) {
          await store.finalize(eventId, 'FAILED', {}, { error_category: 'QUOTA_EXHAUSTED' })
          rejected.push({ provider: c.provider.id, account: c.account.id, model: c.model.modelId, reason: 'QUOTA_EXHAUSTED' })
          continue outer
        }

        calls++
        first ??= c
        const r = await callProvider(c, secret, req)

        if (r.kind === 'ok') {
          const measured = r.output.units ?? {}
          const units = measured[c.unit] ?? c.units
          const actual: Record<string, number> = { REQUEST: 1, ...measured, [c.unit]: units }
          if (c.price) actual[c.price.currency] = units * c.price.unitPrice
          await store.finalize(eventId, 'SUCCEEDED', actual, {
            units_actual: measured[c.unit] ?? null, http_status: r.status, latency_ms: r.latencyMs, output_size: r.output.audio.length,
            upstream_request_id: r.output.upstreamRequestId?.slice(0, 128) ?? null,
          })
          const voice = r.output.actualVoice ?? c.voice
          const cacheable = useCache && isR2Configured() && !r.output.actualVoice
          let audioUrl: string | null = null
          if (cacheable) {
            // Önbellek yazılamazsa üretilmiş ses yine döner.
            try {
              const key = cacheKeyFor(caller.id, caller.environment, req.text, { provider: c.provider.id, model: c.model.modelId, version: c.model.version, voice: c.voice, language: req.language, speed: req.speed })
              const storageKey = `api-center/tts/${caller.environment}/${key}.${r.output.contentType === 'audio/wav' ? 'wav' : r.output.contentType === 'audio/ogg' ? 'ogg' : 'mp3'}`
              audioUrl = (await getStorage().upload(storageKey, r.output.audio, { contentType: r.output.contentType })).url
              await store.saveCached({ cacheKey: key, tenant: caller.id, environment: caller.environment, providerId: c.provider.id, modelId: c.model.modelId, voiceId: c.voice ?? '', storageKey, contentType: r.output.contentType, bytes: r.output.audio.length, unit: c.unit, units })
            } catch {
              console.warn('[api-center] önbellek yazılamadı', requestId)
            }
          }
          await Promise.all([
            store.noteAccountResult(c.account.id, c.credential.id, { ok: true, latencyMs: r.latencyMs, breaker: false }, settings.circuitFailureThreshold),
            store.markAdapterVerified(c.provider.id),
          ])
          return await succeed({
            requestId, status: 'SUCCEEDED', provider: c.provider.id, model: c.model.modelId, voice, requestedVoice: req.voice ?? null,
            fallbackFrom: c !== first ? first.provider.id : req.provider && req.provider !== c.provider.id ? req.provider : null, cached: false, contentType: r.output.contentType,
            audioUrl, audioBase64: r.output.audio.toString('base64'), unit: c.unit, units, unitsState: measured[c.unit] !== undefined ? 'PROVIDER_CONFIRMED' : 'ESTIMATED',
          })
        }

        const charged = r.kind === 'failed' && r.executed === 'MAYBE_CHARGED'
        if (r.kind === 'uncertain') {
          // Zaman aşımı "çalışmadı" demek değildir: rezervasyon tutulur, uzlaştırma ekranına düşer.
          await store.finalize(eventId, 'UNCERTAIN', {}, { error_category: r.code, latency_ms: r.latencyMs })
        } else {
          const all = Object.fromEntries([...c.items, ...extra].map((i) => [[...snapshot.policies, ...svcPolicies].find((p) => p.id === i.policyId)!.metric, i.amount]))
          await store.finalize(eventId, 'FAILED', charged ? all : r.status !== null ? { REQUEST: 1 } : {}, { error_category: r.code, http_status: r.status, latency_ms: r.latencyMs })
          if (!charged) await shared?.refund()
        }
        lastFailure = { code: r.code, uncertain: r.kind === 'uncertain' }
        await store.noteAccountResult(c.account.id, c.credential.id, { ok: false, breaker: BREAKER.includes(r.code) }, settings.circuitFailureThreshold)
        if (r.code === 'INVALID_CREDENTIAL') {
          await store.raiseAlert({ dedupeKey: `invalid-credential:${c.credential.id}`, type: 'INVALID_CREDENTIAL', severity: 'CRITICAL', message: `${c.provider.name}: anahtar reddedildi (${c.credential.label}).`, providerId: c.provider.id, resourceId: c.credential.id })
          if (!caller.isTest && c.account.circuitFailures + 1 >= settings.circuitFailureThreshold) await store.markCredentialInvalid(c.credential.id)
        }
        if (r.code === 'QUOTA_EXHAUSTED') {
          await store.raiseAlert({ dedupeKey: `provider-quota:${c.account.id}`, type: 'COUNTER_MISMATCH', severity: 'WARNING', message: `${c.provider.name}: sağlayıcı kotanın bittiğini bildirdi, yerel sayaç henüz dolmamıştı.`, providerId: c.provider.id, resourceId: c.account.id })
        }
        if (!RETRYABLE.includes(r.code) || r.kind === 'uncertain') continue outer
        if (retry < c.account.maxRetries) await new Promise((ok) => setTimeout(ok, 250 * 2 ** retry + Math.random() * 100))
      }
    }

    if (lastFailure) {
      const { code, uncertain } = lastFailure
      await store.completeRequest(requestId, uncertain ? 'UNCERTAIN' : 'FAILED', { code })
      settled = true
      throw new ApiCenterError(code, code === 'RATE_LIMITED' || code === 'QUOTA_EXHAUSTED' ? 429 : 502, 'Sağlayıcı isteği tamamlayamadı.', { requestId, uncertain })
    }
    const code = denialCode(rejected)
    await store.recordTerminal({ ...base, id: store.newId('evt'), attempt: ++attempt, provider_id: req.provider ?? null, model_id: req.model ?? null, voice_id: req.voice ?? null, status: 'DENIED', error_category: code })
    throw new ApiCenterError(code, code === 'NO_ELIGIBLE_PROVIDER' ? 409 : 429, 'Politikaya uygun sağlayıcı yok; ücretli sağlayıcıya geçilmedi.', {
      requestId, reasons: [...new Set(rejected.map((r) => `${r.provider}:${r.reason}`))].slice(0, 40),
    })
  } catch (e) {
    // Dış çağrı hiç yapılmadıysa aynı anahtarla yeniden denenebilir; yapıldıysa sonuç belirsizdir.
    if (!settled) await (calls === 0 ? store.releaseRequest(requestId) : store.completeRequest(requestId, 'UNCERTAIN', { code: 'INTERNAL' })).catch(() => undefined)
    throw e
  }
}
