/**
 * Görsel, video, konuşan avatar, müzik, kalite artırma, yazıya dökme ve stok motoru. Seslendirme gateway'iyle aynı defteri, kasayı ve kota sayaçlarını kullanır:
 * yönlendirme → atomik rezervasyon → kasa → bağdaştırıcı → sağlayıcı → defter.
 *
 * Yalnız NaHaber'in kendi stüdyosu çağırır. Kendiliğinden yalnız ÜCRETSİZ haktan çalışır; hak bittiyse iş hata vermez, yenileneceği zaman döner.
 * Ücretli üretim ayrı yoldur: çağıran servis, model ve azami tutarı açıkça vermelidir (`paid`); tek çağrı yapılır, yedeği ve yeniden denemesi yoktur.
 */
import 'server-only'
import { getMediaAdapter, mediaEndpoint, type MediaFile, type MediaInput, type SpeechSegment, type StockItem, type StockQuery } from './adapters/media'
import { AdapterError } from './adapters/tts'
import { isGatewayMediaEnabled, isMeteringEnabled, isPaidRoutingEnabled } from './flags'
import { looksSensitive } from './privacy'
import { applicablePolicies, rankCandidates, type Candidate, type Rejection, type Snapshot } from './router'
import * as store from './store'
import { ApiCenterError, RATE_PERIODS, type ApiEnvironment, type MediaOperation, type Metric, type UpstreamError } from './types'
import { callUpstream, downloadPublic, UpstreamFailure, type UpstreamRequest, type UpstreamResponse } from './upstream'

const SERVICE = 'ai-studio'
const MINUTE = 60_000
/** Bu süreyi aşan video işi belirsiz sayılır; rezervasyonu tutulur. */
export const VIDEO_MAX_AGE = 3 * 60 * MINUTE
const MAX_FILE = { image: 25 * 1024 * 1024, video: 300 * 1024 * 1024 }
export const mediaEnvironment = (): ApiEnvironment => (process.env.API_CENTER_ENVIRONMENT === 'production' ? 'production' : 'development')
export const mediaEngineOn = () => isMeteringEnabled() && isGatewayMediaEnabled()

export const MEDIA_KINDS = ['image', 'video', 'avatar', 'music', 'sfx', 'upscaleImage', 'upscaleVideo', 'stt'] as const
export type MediaKind = (typeof MEDIA_KINDS)[number]
const OPERATION: Record<MediaKind, MediaOperation> = {
  image: 'image-gen.generate', video: 'video-gen.generate', avatar: 'video-gen.avatar', music: 'music-gen.generate', sfx: 'music-gen.sfx',
  upscaleImage: 'image-gen.upscale', upscaleVideo: 'video-processing.upscale', stt: 'stt.transcribe',
}
const isPicture = (k: MediaKind) => k === 'image' || k === 'upscaleImage'
/** Servisin anında yanıtladığı türler; öbürleri dakikalar sürebilen iştir. */
const isInstant = (k: MediaKind) => k === 'image' || k === 'stt'

/** Sağlayıcıda süren iş. Sır içermez; iş kaydında saklanır. */
export type MediaTask = {
  eventId: string; providerId: string; providerName: string; adapterId: string; accountId: string; credentialId: string; modelId: string
  unit: Metric; units: number; currency: string | null; unitPrice: number | null; task: string; startedAt: number
  /** Eski kayıtlarda yok: video */
  kind?: MediaKind
  /** Ücretli iş: defterde gerçek maliyet yazılır. */
  paid?: boolean
  license?: string
}
export type MediaBytes = { bytes: Buffer; provider: string; model: string; /** Hesabın ticari kullanım durumu; çıktıyla birlikte saklanır */ license: string }
export type MediaOutcome =
  | ({ kind: 'file' } & MediaBytes)
  | { kind: 'task'; task: MediaTask }
  | { kind: 'segments'; segments: SpeechSegment[]; provider: string }
  /** Hak ya da hız sınırı: `until` zamanında yeniden denenir. */
  | { kind: 'wait'; reason: string; until: number }
  /** Hiç uygun servis yok; beklemekle düzelmez. */
  | { kind: 'none'; reason: string }
  | { kind: 'failed'; code: UpstreamError; provider: string }
/** Kullanıcının tek iş için onayladığı ücretli servis, model ve azami tutar. */
export type PaidChoice = { provider: string; model: string; maxUsd: number }
export type MediaRequest = Omit<MediaInput, 'model'> & { kind: MediaKind; requestId: string; attempt: number; paid?: PaidChoice; /** Kullanıcının seçtiği ücretsiz servis: yalnız o denenir, hakkı biterse beklenir. */ provider?: string }

const CONFIG = { mode: 'FREE_FIRST_WITHIN_FREE_POOL' as const, providerOrder: [], allowVoiceChange: false, autoRouting: true, paidRouting: false }
const PAID_CONFIG = { ...CONFIG, mode: 'MANUAL_PROVIDER' as const, paidRouting: true }

/**
 * Görsel ve video için hesabın kendi anahtarı vardır (`config.media = 'acik'`). Aynı hesap seslendirmede de
 * kullanılıyorsa (Cloudflare) sesin «otomatik kullanım» ayarı bundan etkilenmez.
 */
export const MEDIA_ON = 'acik'
export async function mediaSnapshot(environment: ApiEnvironment, operation: MediaOperation): Promise<Snapshot> {
  const s = await store.loadSnapshot(environment, operation)
  return { ...s, accounts: s.accounts.map((a) => ({ ...a, automaticUse: a.config.media === MEDIA_ON })) }
}

function rank(s: Snapshot, environment: ApiEnvironment, kind: MediaKind, input: Omit<MediaInput, 'model'>, paid?: Omit<PaidChoice, 'maxUsd'> & { maxUsd?: number }, only?: string) {
  const adapterOf = (providerId: string) => getMediaAdapter(s.providers.find((p) => p.id === providerId)?.adapterId)
  // Ölçüyü ya da başlangıç resmini desteklemeyen model aday bile olmaz.
  const models = s.models.filter((m) => {
    if (only && m.providerId !== only) return false
    const a = adapterOf(m.providerId)
    return !a?.fits || a.fits({ ...input, model: m.modelId })
  })
  const { eligible, rejected } = rankCandidates(
    {
      environment, operation: OPERATION[kind], text: input.prompt, language: 'tr', allowVoiceChange: false, isTest: false, scope: null,
      usage: (m) => adapterOf(m.providerId)?.usage({ ...input, model: m.modelId }) ?? {},
      sensitive: looksSensitive(`${input.prompt}\n${input.lyrics ?? ''}`),
      ...(paid ? { provider: paid.provider, model: paid.model, maxCost: paid.maxUsd } : {}),
    },
    // Elle seçilen serviste de medya anahtarı açık olmalıdır.
    paid ? { ...s, models, accounts: s.accounts.filter((a) => a.automaticUse) } : { ...s, models }, paid ? PAID_CONFIG : CONFIG,
  )
  // Servis sırası yönlendiricinindir; aynı servisin modelleri bağdaştırıcı listesindeki sırayla (kaliteli önce) denenir.
  const byProvider = new Map<string, Candidate[]>()
  for (const c of eligible) byProvider.set(c.provider.id, [...(byProvider.get(c.provider.id) ?? []), c])
  for (const [id, list] of byProvider) list.sort((a, b) => adapterOf(id)!.models.indexOf(a.model.modelId) - adapterOf(id)!.models.indexOf(b.model.modelId))
  const list = eligible.map((c) => byProvider.get(c.provider.id)!.shift()!)
  // Cümle zamanı vermeyen servis en sona kalır.
  return { eligible: list.sort((a, b) => Number(Boolean(adapterOf(a.provider.id)?.last)) - Number(Boolean(adapterOf(b.provider.id)?.last))), rejected }
}

/** Reddedilen adaylardan en erken ne zaman yeniden denenebileceği. Beklemekle düzelmeyecekse null. */
export function resumeAt(rejected: Rejection[], s: Snapshot, now: number): number | null {
  const times: number[] = []
  for (const r of rejected) {
    if (['RATE_LIMITED', 'CONCURRENCY_LIMIT', 'TEMPORARILY_UNAVAILABLE'].includes(r.reason)) times.push(now + 2 * MINUTE)
    if (r.reason === 'CIRCUIT_OPEN') times.push(Math.max(now + MINUTE, s.accounts.find((a) => a.id === r.account)?.circuitOpenUntil?.getTime() ?? 0))
    if (r.reason === 'QUOTA_EXHAUSTED') {
      const credential = s.credentials.find((c) => c.accountId === r.account && c.status === 'ACTIVE')
      const ends = applicablePolicies(s.policies, { providerId: r.provider, accountId: r.account ?? '', credentialId: credential?.id ?? '', modelId: r.model ?? '' })
        .filter((p) => p.hard && !RATE_PERIODS.includes(p.period) && p.period !== 'ONE_TIME')
        .map((p) => Date.parse((s.states[p.id] as { periodEnd?: string | null } | undefined)?.periodEnd ?? ''))
        .filter((t) => t > now)
      // Gün dönümünde bir dakika pay: sayaç kesin yenilenmiş olsun.
      if (ends.length) times.push(Math.max(...ends) + MINUTE)
    }
  }
  return times.length ? Math.min(...times) : null
}

const BREAKER: UpstreamError[] = ['TEMPORARILY_UNAVAILABLE', 'PROVIDER_ERROR', 'TIMEOUT', 'INVALID_CREDENTIAL', 'UNAUTHORIZED', 'FORBIDDEN']

export type Call<T> = { ok: true; value: T; status: number; latencyMs: number } | { ok: false; code: UpstreamError; status: number | null; latencyMs: number; charged: boolean; uncertain: boolean }

export async function call<T>(request: () => UpstreamRequest, hosts: string[], timeoutMs: number, problem: (r: UpstreamResponse) => UpstreamError | null, parse: (r: UpstreamResponse) => T): Promise<Call<T>> {
  const started = Date.now()
  const fail = (code: UpstreamError, status: number | null, charged = false, uncertain = false): Call<T> => ({ ok: false, code, status, latencyMs: Date.now() - started, charged, uncertain })
  try {
    const res = await callUpstream(request(), { allowedHosts: hosts, timeoutMs, maxBytes: MAX_FILE.image * 1.5 })
    const bad = problem(res)
    if (bad) return fail(bad, res.status, res.status >= 500)
    try {
      return { ok: true, value: parse(res), status: res.status, latencyMs: Date.now() - started }
    } catch (e) {
      return fail(e instanceof AdapterError ? e.code : 'PROVIDER_ERROR', res.status, true)
    }
  } catch (e) {
    if (e instanceof UpstreamFailure) {
      const code: UpstreamError = e.code === 'TIMEOUT' ? 'TIMEOUT' : e.code === 'BLOCKED_HOST' ? 'BLOCKED_HOST' : 'TEMPORARILY_UNAVAILABLE'
      return fail(code, null, false, e.sent)
    }
    return fail(e instanceof AdapterError ? e.code : 'PROVIDER_ERROR', null)
  }
}

async function fetchFile(file: MediaFile, kind: MediaKind): Promise<Buffer | null> {
  if ('bytes' in file) return file.bytes
  for (let i = 0; i < 3; i++) {
    const r = await downloadPublic(file.url, { timeoutMs: 110_000, maxBytes: kind === 'image' ? MAX_FILE.image : kind === 'upscaleImage' ? 4 * MAX_FILE.image : MAX_FILE.video }).catch(() => null)
    if (r && r.status === 200 && r.body.length > 0) return r.body
    await new Promise((ok) => setTimeout(ok, 800 * (i + 1)))
  }
  return null
}

const actuals = (t: Pick<MediaTask, 'unit' | 'units' | 'currency' | 'unitPrice'>, measured: Partial<Record<Metric, number>> = {}): Record<string, number> => {
  const units = measured[t.unit] ?? t.units
  const out: Record<string, number> = { REQUEST: 1, [t.unit]: units, ...measured }
  if (t.currency && t.unitPrice !== null && out[t.currency] === undefined) out[t.currency] = units * t.unitPrice
  return out
}

/** Başarılı işi kapatır; ücretli işte gerçek tutar deftere yazılır. */
const settle = (t: Pick<MediaTask, 'eventId' | 'unit' | 'units' | 'currency' | 'unitPrice' | 'paid'>, measured: Partial<Record<Metric, number>> | undefined, fields: Record<string, unknown>) => {
  const a = actuals(t, measured)
  return store.finalize(t.eventId, 'SUCCEEDED', a, { ...fields, units_actual: a[t.unit], ...(t.paid && t.currency ? { cost_actual: a[t.currency] } : {}) })
}
let sttPause = 3000
export const setSttPauseForTests = (ms: number) => { sttPause = ms }

export async function noteFailure(c: { providerId: string; providerName: string; accountId: string; credentialId: string; modelId?: string }, code: UpstreamError, threshold: number) {
  await store.noteAccountResult(c.accountId, c.credentialId, { ok: false, breaker: BREAKER.includes(code) }, threshold)
  if (code === 'INVALID_CREDENTIAL') await store.raiseAlert({ dedupeKey: `invalid-credential:${c.credentialId}`, type: 'INVALID_CREDENTIAL', severity: 'CRITICAL', message: `${c.providerName}: anahtar reddedildi.`, providerId: c.providerId, resourceId: c.credentialId })
  if (code === 'MODEL_UNAVAILABLE' && c.modelId) await store.raiseAlert({ dedupeKey: `deprecated-model:${c.providerId}:${c.modelId}`, type: 'MODEL_DEPRECATED', severity: 'WARNING', message: `${c.providerName}: ${c.modelId} modeli yanıt vermedi; servis kaldırmış olabilir.`, providerId: c.providerId })
  if (code === 'QUOTA_EXHAUSTED') await store.raiseAlert({ dedupeKey: `provider-quota:${c.accountId}`, type: 'COUNTER_MISMATCH', severity: 'WARNING', message: `${c.providerName}: servis hakkın bittiğini bildirdi, yerel sayaç henüz dolmamıştı.`, providerId: c.providerId, resourceId: c.accountId })
}

/** Bir görseli üretir, konuşmayı yazıya döker ya da uzun süren bir işi (video, avatar, müzik, yükseltme) başlatır. İkinci servis yalnız hesabında yedek olmasına izin verilmişse (`config.fallback`) denenir. */
export async function startMedia(req: MediaRequest): Promise<MediaOutcome> {
  if (!isMeteringEnabled()) throw new ApiCenterError('METERING_DISABLED', 503, 'Kullanım ölçümü kapalı; ölçülmeyen çağrı yapılmaz.')
  if (!isGatewayMediaEnabled()) throw new ApiCenterError('GATEWAY_DISABLED', 503, 'Görsel ve video motoru kapalı.')
  const environment = mediaEnvironment()
  const operation = OPERATION[req.kind]
  const [snapshot, settings] = await Promise.all([mediaSnapshot(environment, operation), store.getSettings()])
  const input: Omit<MediaInput, 'model'> = { prompt: req.prompt, width: req.width, height: req.height, seconds: isPicture(req.kind) ? 0 : req.seconds, image: req.image, taskId: req.taskId, upload: req.upload, lyrics: req.lyrics, language: req.language }
  if (req.paid && !isPaidRoutingEnabled()) return { kind: 'none', reason: 'PAID_FORBIDDEN' }
  const { eligible, rejected } = rank(snapshot, environment, req.kind, input, req.paid, req.paid ? undefined : req.provider)
  let last: { code: UpstreamError; provider: string } | null = null
  let calls = 0
  const failed = new Set<string>()

  for (const c of eligible) {
    if (calls >= (req.paid ? 1 : 2)) break
    // Onaylanmamış servis, başka servisin hatası yüzünden devreye girmez.
    if (failed.size && !failed.has(c.account.id) && c.account.config.fallback !== MEDIA_ON) { rejected.push({ provider: c.provider.id, account: c.account.id, model: c.model.modelId, reason: 'FALLBACK_OFF' }); continue }
    // Aynı hesabın öbür modeli yalnız «model yok» yanıtında denenir; öteki hatalarda sıradaki servise geçilir.
    if (failed.has(c.account.id)) continue
    const adapter = getMediaAdapter(c.provider.adapterId)
    if (!adapter?.start || !adapter.parseStart) continue
    const no = (reason: string) => void rejected.push({ provider: c.provider.id, account: c.account.id, model: c.model.modelId, reason })
    const { secret } = await store.openCredential(c.credential.id, environment, 'ACTIVE')
    const eventId = store.newId('evt')
    const held = await store.reserve(
      {
        id: eventId, request_id: req.requestId, attempt: req.attempt * 10 + calls, environment, service_id: SERVICE, purpose: `studio-${req.kind}`, is_test: false, category: operation.split('.')[0], operation,
        provider_id: c.provider.id, account_id: c.account.id, credential_id: c.credential.id, model_id: c.model.modelId, voice_id: null, input_size: [...req.prompt].length, unit: c.unit, units_estimated: c.units,
        cost_estimated: c.cost ?? 0, currency: c.price?.currency ?? null, pricing_version_id: c.price?.id ?? null, is_free: c.isFree, fallback_from: last ? last.provider : null,
      },
      c.items, Math.ceil((isInstant(req.kind) ? 5 * MINUTE : VIDEO_MAX_AGE) / 1000),
    )
    if (!held.ok) { no(held.reason); continue }
    calls++
    const ref = { eventId, providerId: c.provider.id, providerName: c.provider.name, adapterId: c.provider.adapterId!, accountId: c.account.id, credentialId: c.credential.id, modelId: c.model.modelId, unit: c.unit, units: c.units, currency: c.price?.currency ?? null, unitPrice: c.price?.unitPrice ?? null, ...(c.isFree ? {} : { paid: true }) }

    const ctx = () => ({ baseUrl: mediaEndpoint(ref.adapterId, c.account.config).baseUrl, config: c.account.config, secret })
    const full: MediaInput = { ...input, model: c.model.modelId }
    const send = <T,>(request: () => UpstreamRequest, parse: (x: UpstreamResponse) => T) => call(request, safeHosts(ref.adapterId, c.account.config), Math.max(c.account.timeoutMs, 110_000), adapter.problem, parse)
    // Dosyayı önce yükletip sonra işi başlatan servis: yükleme üretim değildir, sonucu belirsiz kalsa da ücret doğurmaz.
    const ready = adapter.prepare ? await send(() => adapter.prepare!.request(ctx(), full), (x) => adapter.prepare!.parse(x)) : null
    if (ready?.ok) full.prepared = ready.value
    const r = ready && !ready.ok ? { ...ready, charged: false, uncertain: false } : await send(() => adapter.start!(ctx(), full), adapter.parseStart)
    if (r.ok) {
      await Promise.all([store.noteAccountResult(c.account.id, c.credential.id, { ok: true, latencyMs: r.latencyMs, breaker: false }, settings.circuitFailureThreshold), store.markAdapterVerified(c.provider.id)])
      if ('task' in r.value) {
        const task: MediaTask = { ...ref, task: r.value.task, startedAt: Date.now(), kind: req.kind, license: licenseOf(c) }
        if (req.kind !== 'stt') return { kind: 'task', task }
        // Yazıya dökmeyi çağıran aynı turda yanıt bekler.
        for (let turn = 0; turn < 40; turn++) {
          await new Promise((ok) => setTimeout(ok, sttPause))
          const p = await pollMedia(task)
          if (p.state === 'segments') return { kind: 'segments', segments: p.segments, provider: c.provider.name }
          if (p.state === 'failed') return { kind: 'failed', code: p.code, provider: c.provider.name }
        }
        await store.finalize(eventId, 'UNCERTAIN', {}, { error_category: 'TIMEOUT' })
        return { kind: 'failed', code: 'TIMEOUT', provider: c.provider.name }
      }
      if ('segments' in r.value) {
        await settle(ref, undefined, { http_status: r.status, latency_ms: r.latencyMs })
        return { kind: 'segments', segments: r.value.segments, provider: c.provider.name }
      }
      // Servis üretti: hak düşer, dosya inmese bile.
      await settle(ref, r.value.actual, { http_status: r.status, latency_ms: r.latencyMs })
      const bytes = await fetchFile(r.value.file, req.kind)
      if (bytes) return { kind: 'file', bytes, provider: c.provider.name, model: c.model.name, license: licenseOf(c) }
      last = { code: 'PROVIDER_ERROR', provider: c.provider.name }
      continue
    }
    if (r.uncertain) await store.finalize(eventId, 'UNCERTAIN', {}, { error_category: r.code, latency_ms: r.latencyMs })
    else await store.finalize(eventId, 'FAILED', r.charged ? itemUse(c, snapshot) : r.status !== null ? { REQUEST: 1 } : {}, { error_category: r.code, http_status: r.status, latency_ms: r.latencyMs })
    await noteFailure(ref, r.code, settings.circuitFailureThreshold)
    last = { code: r.code, provider: c.provider.name }
    if (r.code !== 'MODEL_UNAVAILABLE') failed.add(c.account.id)
    // Sonucu belirsiz çağrı başka serviste yinelenmez: iki kez üretilmesin.
    if (r.uncertain) break
    if (['QUOTA_EXHAUSTED', 'RATE_LIMITED', 'TEMPORARILY_UNAVAILABLE'].includes(r.code)) no(r.code)
  }

  const now = Date.now()
  const waitable = !last || ['QUOTA_EXHAUSTED', 'RATE_LIMITED', 'TEMPORARILY_UNAVAILABLE'].includes(last.code)
  if (waitable) {
    // Servis hakkın bittiğini söyledi ama yenilenme günü bilinmiyorsa saatte bir yoklanır.
    const until = resumeAt(rejected, snapshot, now) ?? (last?.code === 'QUOTA_EXHAUSTED' ? now + 60 * MINUTE : null)
    if (until !== null) return { kind: 'wait', reason: rejected.some((x) => x.reason === 'QUOTA_EXHAUSTED') ? 'QUOTA_EXHAUSTED' : 'RATE_LIMITED', until }
  }
  if (last) return { kind: 'failed', ...last }
  return { kind: 'none', reason: mainReason(rejected) }
}

const licenseOf = (c: Candidate) => (c.model.commercialUse === 'INHERIT' ? c.account.commercialUse : c.model.commercialUse)
export const safeHosts = (adapterId: string, config: Record<string, string>): string[] => {
  try {
    return mediaEndpoint(adapterId, config).hosts
  } catch {
    return []
  }
}
const itemUse = (c: Candidate, s: Snapshot) => Object.fromEntries(c.items.map((i) => [s.policies.find((p) => p.id === i.policyId)!.metric, i.amount]))
/** Kullanıcıya en çok işine yarayacak gerekçe önce. */
const ORDER = ['PRICE_CHANGED', 'SPENDING_CAP_REQUIRED', 'PRICE_UNKNOWN', 'QUOTA_EXHAUSTED', 'QUOTA_EXPIRED', 'FREE_QUOTA_UNVERIFIED', 'OVERAGE_UNKNOWN', 'LICENSE_RESTRICTED', 'PRIVACY_RESTRICTED', 'AUTOMATIC_USE_OFF', 'ACCOUNT_DISABLED', 'PROVIDER_DISABLED', 'NOT_CONFIGURED']
export const mainReason = (rejected: Rejection[]) => ORDER.find((o) => rejected.some((r) => r.reason === o)) ?? rejected[0]?.reason ?? 'NOT_CONFIGURED'

export type PollOutcome = { state: 'running' } | ({ state: 'done' } & MediaBytes) | { state: 'segments'; segments: SpeechSegment[] } | { state: 'failed'; code: UpstreamError; provider: string }

/** Süren işi yoklar. Yoklama üretim başlatmaz, hak harcamaz. */
export async function pollMedia(t: MediaTask): Promise<PollOutcome> {
  const failed = (code: UpstreamError): PollOutcome => ({ state: 'failed', code, provider: t.providerName })
  const adapter = getMediaAdapter(t.adapterId)
  if (!adapter?.poll || !adapter.parsePoll) return failed('PROVIDER_ERROR')
  const expired = Date.now() - t.startedAt > VIDEO_MAX_AGE
  const giveUp = async (): Promise<PollOutcome> => {
    if (!expired) return { state: 'running' }
    await store.finalize(t.eventId, 'UNCERTAIN', {}, { error_category: 'TIMEOUT' })
    return failed('TIMEOUT')
  }
  const environment = mediaEnvironment()
  const { getDb } = await import('@/db')
  const { apiProviderAccounts } = await import('@/db/schema/apiCenter')
  const { eq } = await import('drizzle-orm')
  const [account] = await getDb().select({ config: apiProviderAccounts.config }).from(apiProviderAccounts).where(eq(apiProviderAccounts.id, t.accountId)).limit(1)
  const opened = account ? await store.openCredential(t.credentialId, environment, 'ACTIVE').catch(() => null) : null
  // Anahtar iptal edildiyse iş hemen düşmez; süre dolana kadar yeni anahtar beklenir.
  if (!account || !opened) return giveUp()
  const r = await call(
    () => adapter.poll!({ baseUrl: mediaEndpoint(t.adapterId, account.config).baseUrl, config: account.config, secret: opened.secret }, t.task),
    // Runware hatayı iş sonucu olarak döndürür; onu parsePoll yorumlar.
    safeHosts(t.adapterId, account.config), 30_000, (res) => (t.adapterId === 'runware' && res.status < 500 ? null : adapter.problem(res)), adapter.parsePoll,
  )
  if (!r.ok) return giveUp()
  if (r.value.state === 'running') return giveUp()
  if (r.value.state === 'failed') {
    await store.finalize(t.eventId, 'FAILED', { REQUEST: 1, ...r.value.actual }, { error_category: r.value.code })
    return failed(r.value.code)
  }
  await settle(t, r.value.actual, { http_status: r.status, latency_ms: Date.now() - t.startedAt })
  if ('segments' in r.value) return { state: 'segments', segments: r.value.segments }
  const bytes = await fetchFile(r.value.file, t.kind ?? 'video')
  if (!bytes) return expired ? failed('PROVIDER_ERROR') : { state: 'running' }
  return { state: 'done', bytes, provider: t.providerName, model: t.modelId, license: t.license ?? 'UNKNOWN' }
}

// ── Stok arama ────────────────────────────────────────────────────────────
const stockCache = new Map<string, { at: number; items: StockItem[] }>()
const DAY = 24 * 60 * MINUTE

let stockPause = 700
export const setStockPauseForTests = (ms: number) => { stockPause = ms }
export async function searchStock(q: StockQuery): Promise<StockItem[]> {
  if (!mediaEngineOn()) throw new ApiCenterError('GATEWAY_DISABLED', 503, 'Görsel ve video motoru kapalı.')
  const key = JSON.stringify([q.source ?? '', q.kind, q.orientation, q.id ?? '', q.q.trim().toLocaleLowerCase('tr')])
  const hit = stockCache.get(key)
  if (hit && Date.now() - hit.at < DAY) return hit.items
  const environment = mediaEnvironment()
  const operation = 'search.stock'
  const [snapshot, settings] = await Promise.all([mediaSnapshot(environment, operation), store.getSettings()])
  const { eligible, rejected } = rankCandidates({ environment, operation, text: q.q || 'id', language: 'tr', allowVoiceChange: false, isTest: false, scope: null }, snapshot, CONFIG)
  // Kaynak seçilmediyse ilk hazır arşiv; seçilen arşiv yerine başkası aranmaz.
  const c = q.source ? eligible.find((x) => x.provider.id === q.source) : eligible[0]
  const adapter = getMediaAdapter(c?.provider.adapterId)
  if (!c || !adapter?.search) {
    const reason = mainReason(rejected)
    throw new ApiCenterError(reason, reason === 'RATE_LIMITED' ? 429 : 409, reason === 'RATE_LIMITED' ? 'Dakikalık arama hakkı doldu; bir dakika sonra deneyin.' : 'Stok arşivi bağlı değil: API Merkezi → Görsel ve video.')
  }
  const { secret } = await store.openCredential(c.credential.id, environment, 'ACTIVE')
  const eventId = store.newId('evt')
  const held = await store.reserve(
    { id: eventId, request_id: store.newId('req'), attempt: 1, environment, service_id: SERVICE, purpose: 'studio-stock', is_test: false, category: 'search', operation, provider_id: c.provider.id, account_id: c.account.id, credential_id: c.credential.id, model_id: c.model.modelId, input_size: q.q.length, unit: c.unit, units_estimated: 1, is_free: true },
    c.items, 60,
  )
  if (!held.ok) throw new ApiCenterError('RATE_LIMITED', 429, 'Dakikalık arama hakkı doldu; bir dakika sonra deneyin.')
  const ask = () => call(() => adapter.search!.request({ baseUrl: mediaEndpoint(c.provider.adapterId, c.account.config).baseUrl, config: c.account.config, secret }, q), safeHosts(c.provider.adapterId!, c.account.config), 20_000, adapter.problem, (res) => adapter.search!.parse(res, q.kind))
  let r = await ask()
  // Arşiv kısa süreliğine meşgulse (Wikimedia sık sık) aynı arama iki kez daha denenir.
  for (let n = 1; n <= 2 && !r.ok && !r.uncertain && r.code === 'TEMPORARILY_UNAVAILABLE'; n++) {
    await new Promise((ok) => setTimeout(ok, n * stockPause))
    r = await ask()
  }
  await store.finalize(eventId, r.ok ? 'SUCCEEDED' : 'FAILED', { REQUEST: 1 }, { http_status: r.status, latency_ms: r.latencyMs, ...(r.ok ? {} : { error_category: r.code }) })
  if (!r.ok) {
    await noteFailure({ providerId: c.provider.id, providerName: c.provider.name, accountId: c.account.id, credentialId: c.credential.id }, r.code, settings.circuitFailureThreshold)
    throw new ApiCenterError(r.code, 502, 'Stok arşivi şu an yanıt vermedi; biraz sonra deneyin.')
  }
  await Promise.all([store.noteAccountResult(c.account.id, c.credential.id, { ok: true, latencyMs: r.latencyMs, breaker: false }, settings.circuitFailureThreshold), store.markAdapterVerified(c.provider.id)])
  if (stockCache.size > 300) stockCache.delete(stockCache.keys().next().value!)
  stockCache.set(key, { at: Date.now(), items: r.value })
  return r.value
}
/** Arama sonucundaki dosyayı indirir. Adres istemciden değil, servisin kendi yanıtından gelir. */
export async function downloadStock(kind: StockQuery['kind'], id: string, source?: string): Promise<{ item: StockItem; bytes: Buffer }> {
  const item = (await searchStock({ q: '', kind, orientation: 'all', id, source })).find((x) => x.id === id)
  if (!item) throw new ApiCenterError('NOT_FOUND', 404, 'Bu dosya arşivde bulunamadı.')
  const bytes = await fetchFile({ url: item.fileUrl }, kind)
  if (!bytes) throw new ApiCenterError('PROVIDER_ERROR', 502, 'Dosya indirilemedi; yeniden deneyin.')
  return { item, bytes }
}

// ── Stüdyo için özet ──────────────────────────────────────────────────────
export type EngineQuota = { name: string; metric: string; period: string; limit: number; remaining: number; resetsAt: string | null }
export type EngineProvider = { id: string; name: string; models: string[]; ready: boolean; reason: string | null; quotas: EngineQuota[] }
export type EngineKind = { ready: boolean; reason: string | null; providers: EngineProvider[] }
/** `voice`: seslendirme hazır mı? Ses, bu motorun değil Seslendirme ayarlarının seçtiği sesle okunur. */
export type EngineStatus = { on: boolean; stock: boolean; voice: boolean; stockSources: Array<{ id: string; name: string }>; paid: PaidOption[] } & Record<MediaKind, EngineKind>

const SAMPLE: Record<MediaKind, Omit<MediaInput, 'model'>> = {
  image: { prompt: 'haber görseli', width: 1024, height: 1024, seconds: 0, image: null, taskId: 'sample' },
  video: { prompt: 'haber videosu', width: 720, height: 1280, seconds: 5, image: null, taskId: 'sample' },
  avatar: { prompt: 'spiker', width: 720, height: 1280, seconds: 8, image: null, taskId: 'sample' },
  music: { prompt: 'haber müziği', width: 0, height: 0, seconds: 60, image: null, taskId: 'sample' },
  sfx: { prompt: 'kapı sesi', width: 0, height: 0, seconds: 5, image: null, taskId: 'sample' },
  upscaleImage: { prompt: '', width: 1024, height: 1024, seconds: 0, image: null, taskId: 'sample' },
  upscaleVideo: { prompt: '', width: 720, height: 1280, seconds: 10, image: null, taskId: 'sample' },
  // Kayıt isteyen servisler dosyasız örnekte elenir; gerçek iş gibi ses dosyası taşır.
  stt: { prompt: '', width: 0, height: 0, seconds: 60, image: null, taskId: 'sample', upload: { bytes: Buffer.alloc(0), name: 'ornek.mp3', type: 'audio/mpeg' } },
}
// ── Ücretli üretim ────────────────────────────────────────────────────────
export type PaidOption = { kind: MediaKind; provider: string; providerName: string; model: string; modelName: string; unit: Metric; unitPrice: number; license: string }
const PAID_KINDS: MediaKind[] = ['image', 'video', 'music', 'sfx']

/** Bütçesi onaylı ve fiyatı bilinen modeller. Bayrak kapalıysa ya da onay yoksa boştur; stüdyoda seçenek görünmez. */
async function paidOptions(environment: ApiEnvironment): Promise<PaidOption[]> {
  if (!isPaidRoutingEnabled()) return []
  const lists = await Promise.all(PAID_KINDS.map(async (kind): Promise<PaidOption[]> => {
    const s = await mediaSnapshot(environment, OPERATION[kind])
    const { eligible } = rankCandidates(
      { environment, operation: OPERATION[kind], text: 'a', language: 'tr', allowVoiceChange: false, isTest: false, scope: null, usage: (m) => getMediaAdapter(s.providers.find((p) => p.id === m.providerId)?.adapterId)?.usage({ ...SAMPLE[kind], model: m.modelId }) ?? {} },
      s, { ...PAID_CONFIG, mode: 'COST_OPTIMIZED_WITHIN_APPROVED_BUDGET' },
    )
    return eligible.filter((c) => !c.isFree && c.price).map((c) => ({
      kind, provider: c.provider.id, providerName: c.provider.name, model: c.model.modelId, modelName: c.model.name, unit: c.unit, unitPrice: c.price!.unitPrice, license: c.model.commercialUse === 'INHERIT' ? c.account.commercialUse : c.model.commercialUse,
    }))
  }))
  return lists.flat()
}

/** İş başlamadan önce tutarı hesaplar; dış çağrı yapmaz, bütçe ayırmaz. */
export async function quotePaid(kind: MediaKind, input: Omit<MediaInput, 'model'>, choice: Omit<PaidChoice, 'maxUsd'>): Promise<{ ok: true; usd: number } | { ok: false; reason: string }> {
  if (!mediaEngineOn() || !isPaidRoutingEnabled()) return { ok: false, reason: 'PAID_FORBIDDEN' }
  const environment = mediaEnvironment()
  const { eligible, rejected } = rank(await mediaSnapshot(environment, OPERATION[kind]), environment, kind, input, { provider: choice.provider, model: choice.model })
  const c = eligible.find((x) => !x.isFree && x.cost !== null && x.price?.currency === 'USD')
  return c ? { ok: true, usd: c.cost! } : { ok: false, reason: rejected.length ? mainReason(rejected) : 'NOT_SUPPORTED' }
}

let statusCache: { at: number; value: EngineStatus } | null = null
export const clearEngineStatus = () => { statusCache = null; stockCache.clear() }

export async function engineStatus(maxAgeMs = 45_000): Promise<EngineStatus> {
  const voice = Boolean(process.env.GOOGLE_TTS_API_KEY?.trim())
  const all = (list: EngineKind[]) => Object.fromEntries(MEDIA_KINDS.map((k, i) => [k, list[i]!])) as Record<MediaKind, EngineKind>
  if (!mediaEngineOn()) return { on: false, stock: false, stockSources: [], paid: [], voice, ...all(MEDIA_KINDS.map(() => ({ ready: false, reason: 'GATEWAY_DISABLED', providers: [] }))) }
  if (statusCache && Date.now() - statusCache.at < maxAgeMs) return statusCache.value
  const environment = mediaEnvironment()
  const one = async (kind: MediaKind): Promise<EngineKind> => {
    const s = await mediaSnapshot(environment, OPERATION[kind])
    const { eligible, rejected } = rank(s, environment, kind, SAMPLE[kind])
    const providers = s.providers.flatMap((p): EngineProvider[] => {
      const account = s.accounts.find((a) => a.providerId === p.id && s.credentials.some((c) => c.accountId === a.id && c.status === 'ACTIVE' && c.activeVersionId))
      // Bu iş için modeli kalmamış servis (ör. üretmeyen modeli kaldırılmış) listelenmez.
      if (!account || !s.models.some((m) => m.providerId === p.id)) return []
      const models = s.models.filter((m) => m.providerId === p.id && m.status === 'ACTIVE')
      const policies = new Map(models.flatMap((m) => applicablePolicies(s.policies, { providerId: p.id, accountId: account.id, credentialId: '', modelId: m.modelId })).filter((q) => !RATE_PERIODS.includes(q.period)).map((q) => [q.id, q]))
      const ok = eligible.some((c) => c.provider.id === p.id)
      return [{
        id: p.id, name: p.name, models: models.map((m) => m.name), ready: ok, reason: ok ? null : rejected.some((r) => r.provider === p.id) ? mainReason(rejected.filter((r) => r.provider === p.id)) : 'NOT_SUITABLE',
        quotas: [...policies.values()].map((q) => {
          const st = s.states[q.id] as ({ effectiveUsed: number; reserved: number; periodEnd?: string | null }) | undefined
          return { name: q.name, metric: q.metric, period: q.period, limit: q.limitAmount, remaining: Math.max(0, q.limitAmount - (st ? st.effectiveUsed + st.reserved : 0)), resetsAt: st?.periodEnd ?? null }
        }),
      }]
    })
    // Hak bugün bitmiş olsa da iş alınır: yenilenince kendiliğinden üretilir.
    const waits = resumeAt(rejected, s, Date.now()) !== null
    return { ready: eligible.length > 0 || waits, reason: eligible.length ? null : mainReason(rejected), providers }
  }
  const stock = async () => {
    const s = await mediaSnapshot(environment, 'search.stock')
    return rankCandidates({ environment, operation: 'search.stock', text: 'a', language: 'tr', allowVoiceChange: false, isTest: false, scope: null }, s, CONFIG).eligible.map((c) => ({ id: c.provider.id, name: c.provider.name }))
  }
  const [kinds, st, paid] = await Promise.all([Promise.all(MEDIA_KINDS.map(one)), stock(), paidOptions(environment)])
  const value: EngineStatus = { on: true, stock: st.length > 0, stockSources: st, paid, voice, ...all(kinds) }
  statusCache = { at: Date.now(), value }
  return value
}
