/**
 * Metin üretimi, belge okuma, web araması, sayfa metni ve iddia sorgusu. Medya motoruyla aynı kasayı, defteri, kotayı ve bayrağı kullanır.
 *
 * - Kendiliğinden yalnız ücretsiz haktan çalışır; ücretli çağrı `paid` ile tek tek onaylanır.
 * - İçerik duyarlılığı zorunludur. `SENSITIVE` ya da kişisel veri içeren metin yalnız eğitimde kullanmadığı doğrulanmış servise gider.
 * - Dönen hiçbir sonuç doğrulanmış bilgi değildir; kaynak olarak kaydedilip insan tarafından denetlenir.
 * - Mevcut haber hattının metin yönlendiricisi (`src/lib/ai/router`) bu modülü kullanmaz ve değişmemiştir.
 */
import 'server-only'
import { mediaEndpoint, type Upload } from './adapters/media'
import { getTextAdapter, type FactHit, type PageText, type SearchHit, type TextInput, type TextOutput } from './adapters/text'
import { isGatewayMediaEnabled, isMeteringEnabled, isPaidRoutingEnabled } from './flags'
import { call, MEDIA_ON, mainReason, mediaEnvironment, mediaSnapshot, noteFailure, safeHosts, type PaidChoice } from './media'
import { looksSensitive, type Sensitivity } from './privacy'
import { listCostOf, rankCandidates, type Candidate, type Rejection } from './router'
import * as store from './store'
import type { MediaOperation, Metric } from './types'

const SERVICE = 'ai-research'
export type ResearchContext = {
  sensitivity: Sensitivity
  purpose: string
  /** Aynı iş yeniden gönderilirse ikinci kez üretilmez ve ücretlenmez. */
  requestId?: string
  /** Yalnız bu servis denensin */
  provider?: string
  paid?: PaidChoice
}
export type ResearchResult<T> = { ok: true; value: T; provider: string; model: string; free: boolean; usd: number | null } | { ok: false; reason: string; message: string }

const MESSAGE: Record<string, string> = {
  GATEWAY_DISABLED: 'AI servisleri henüz açılmadı.', NOT_CONFIGURED: 'Bu iş için bağlı servis yok: API Merkezi → AI servisleri.', AUTOMATIC_USE_OFF: 'Servis bağlı ama kullanımı kapalı: API Merkezi → AI servisleri.',
  QUOTA_EXHAUSTED: 'Ücretsiz hak bitti; yenilenince yeniden deneyin.', RATE_LIMITED: 'Dakikalık hak doldu; bir dakika sonra deneyin.', PRIVACY_RESTRICTED: 'Bu içerik kişisel ya da gizli veri içeriyor. Bağlı servislerin veriyi eğitimde kullanmadığı doğrulanmadığı için gönderilmedi.',
  FREE_QUOTA_UNVERIFIED: 'Servisin kota sınırı onaylanmamış: API Merkezi → AI servisleri.', LICENSE_RESTRICTED: 'Servisin ücretsiz planı ticari kullanıma izin vermiyor.', PAID_FORBIDDEN: 'Ücretli kullanım onaylı değil.',
  SPENDING_CAP_REQUIRED: 'Bu servis için günlük ve aylık bütçe onaylanmamış.', PRICE_UNKNOWN: 'Modelin fiyatı bilinmediği için çalıştırılmadı.', PRICE_CHANGED: 'Tutar onayladığınız üst sınırı aşıyor; çalıştırılmadı.', DUPLICATE: 'Bu istek zaten gönderildi.',
  INVALID_CREDENTIAL: 'Anahtar reddedildi; API Merkezi’nden yenileyin.', TIMEOUT: 'Servis zamanında yanıt vermedi; sonuç belirsiz.', INVALID_REQUEST: 'Servis isteği kabul etmedi.', INPUT_TOO_LONG: 'Metin bağlı servislerin sınırından uzun.',
}
const no = (reason: string): { ok: false; reason: string; message: string } => ({ ok: false, reason, message: MESSAGE[reason] ?? 'Servis şu an yanıt vermedi; biraz sonra deneyin.' })

async function run(operation: MediaOperation, input: Omit<TextInput, 'model' | 'operation'>, o: ResearchContext): Promise<ResearchResult<TextOutput>> {
  if (!isMeteringEnabled() || !isGatewayMediaEnabled()) return no('GATEWAY_DISABLED')
  if (o.paid && !isPaidRoutingEnabled()) return no('PAID_FORBIDDEN')
  const environment = mediaEnvironment()
  const [snapshot, settings] = await Promise.all([mediaSnapshot(environment, operation), store.getSettings()])
  const adapterOf = (id: string) => getTextAdapter(snapshot.providers.find((p) => p.id === id)?.adapterId)
  const full = (model: string): TextInput => ({ ...input, operation, model })
  const models = snapshot.models.filter((m) => { const a = adapterOf(m.providerId); return a?.models.includes(m.modelId) && (!a.fits || a.fits(full(m.modelId))) })
  const sensitive = o.sensitivity === 'SENSITIVE' || looksSensitive(`${input.prompt}\n${input.system ?? ''}`)
  const wanted = o.paid?.provider ?? o.provider
  const { eligible, rejected } = rankCandidates(
    { environment, operation, text: input.prompt, language: 'tr', allowVoiceChange: false, isTest: false, scope: null, sensitive, usage: (m) => adapterOf(m.providerId)?.usage(full(m.modelId)) ?? {}, provider: wanted, model: o.paid?.model, maxCost: o.paid?.maxUsd },
    { ...snapshot, models, accounts: snapshot.accounts.filter((a) => !wanted || a.automaticUse) },
    { mode: o.paid ? 'MANUAL_PROVIDER' : 'FREE_FIRST_WITHIN_FREE_POOL', providerOrder: [], allowVoiceChange: false, autoRouting: true, paidRouting: Boolean(o.paid) },
  )
  if (!eligible.length) return no(models.length ? mainReason(rejected) : snapshot.models.length ? 'INPUT_TOO_LONG' : 'NOT_CONFIGURED')
  // Aynı servisin modelleri bağdaştırıcıdaki sırayla denenir.
  const place = (c: Candidate) => adapterOf(c.provider.id)!.models.indexOf(c.model.modelId)
  const order = [...new Set(eligible.map((c) => c.provider.id))]
  const queue = [...eligible].sort((a, b) => order.indexOf(a.provider.id) - order.indexOf(b.provider.id) || place(a) - place(b))

  const requestId = o.requestId ?? store.newId('req')
  const denied: Rejection[] = [...rejected]
  const failed = new Set<string>()
  let last = ''
  let calls = 0
  for (const c of queue) {
    if (calls >= (o.paid ? 1 : 2)) break
    if (failed.has(c.account.id)) continue
    if (failed.size && c.account.config.fallback !== MEDIA_ON) continue
    const adapter = adapterOf(c.provider.id)!
    const { secret } = await store.openCredential(c.credential.id, environment, 'ACTIVE')
    const eventId = store.newId('evt')
    const held = await store.reserve(
      {
        id: eventId, request_id: requestId, attempt: 1 + calls, environment, service_id: SERVICE, purpose: o.purpose.slice(0, 60), is_test: false, category: operation.split('.')[0]!, operation, provider_id: c.provider.id, account_id: c.account.id, credential_id: c.credential.id, model_id: c.model.modelId,
        input_size: [...input.prompt].length, unit: c.unit, units_estimated: c.units, cost_estimated: c.cost ?? 0, currency: c.price?.currency ?? null, pricing_version_id: c.price?.id ?? null, is_free: c.isFree, fallback_from: last || null,
      },
      c.items, 300,
    )
    if (!held.ok) {
      if (held.reason === 'DUPLICATE') return no('DUPLICATE')
      denied.push({ provider: c.provider.id, reason: held.reason })
      continue
    }
    calls++
    const i = full(c.model.modelId)
    const r = await call(() => adapter.request({ baseUrl: mediaEndpoint(c.provider.adapterId, c.account.config).baseUrl, config: c.account.config, secret }, i), safeHosts(c.provider.adapterId!, c.account.config), Math.max(c.account.timeoutMs, 90_000), adapter.problem, (x) => adapter.parse(x, i))
    if (r.ok) {
      const use: Partial<Record<Metric, number>> = { REQUEST: 1, ...adapter.usage(i), ...r.value.actual }
      const usd = listCostOf(snapshot.prices, c.provider.id, c.model, use, Date.now())
      const currency = c.price?.currency
      await store.finalize(eventId, 'SUCCEEDED', { ...use, ...(currency && usd !== null ? { [currency]: usd } : {}) } as Record<string, number>, { http_status: r.status, latency_ms: r.latencyMs, units_actual: use[c.unit], ...(c.isFree ? {} : { cost_actual: usd }) })
      await Promise.all([store.noteAccountResult(c.account.id, c.credential.id, { ok: true, latencyMs: r.latencyMs, breaker: false }, settings.circuitFailureThreshold), store.markAdapterVerified(c.provider.id)])
      return { ok: true, value: r.value, provider: c.provider.name, model: c.model.name, free: c.isFree, usd: c.isFree ? 0 : usd }
    }
    const held_ = Object.fromEntries(c.items.map((x) => [snapshot.policies.find((p) => p.id === x.policyId)!.metric, x.amount]))
    await store.finalize(eventId, r.uncertain ? 'UNCERTAIN' : 'FAILED', r.uncertain ? {} : r.charged ? held_ : r.status !== null ? { REQUEST: 1 } : {}, { error_category: r.code, http_status: r.status, latency_ms: r.latencyMs })
    await noteFailure({ providerId: c.provider.id, providerName: c.provider.name, accountId: c.account.id, credentialId: c.credential.id, modelId: c.model.modelId }, r.code, settings.circuitFailureThreshold)
    last = r.code
    // Sonucu belirsiz çağrı yinelenmez.
    if (r.uncertain) break
    if (r.code !== 'MODEL_UNAVAILABLE') failed.add(c.account.id)
  }
  return no(last || mainReason(denied))
}

const as = <T>(r: ResearchResult<TextOutput>, pick: (o: TextOutput) => T): ResearchResult<T> => (r.ok ? { ...r, value: pick(r.value) } : r)

export const runText = async (i: { prompt: string; system?: string; json?: boolean; maxTokens?: number; image?: Upload }, o: ResearchContext): Promise<ResearchResult<string>> =>
  as(await run('llm.generate', { ...i, maxTokens: Math.min(Math.max(i.maxTokens ?? 1024, 16), 8192) }, o), (x) => x.text ?? '')

export const webSearch = async (query: string, o: ResearchContext, language = 'tr'): Promise<ResearchResult<SearchHit[]>> => as(await run('search.web', { prompt: query.trim(), maxTokens: 0, language }, o), (x) => x.hits ?? [])
export const factCheck = async (query: string, o: ResearchContext, language = 'tr'): Promise<ResearchResult<FactHit[]>> => as(await run('search.factcheck', { prompt: query.trim(), maxTokens: 0, language }, o), (x) => x.facts ?? [])

/** Yalnız herkese açık https sayfa; iç ağ adresi ve kimlik bilgisi taşıyan adres gönderilmez. */
export function isPublicPage(raw: string): boolean {
  try {
    const u = new URL(raw)
    return u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.') && !/^[\d.]+$/.test(u.hostname) && !u.hostname.startsWith('[') && !/\.(local|internal|lan|localhost|test)$/i.test(u.hostname)
  } catch {
    return false
  }
}
export const extractPages = async (urls: string[], o: ResearchContext): Promise<ResearchResult<PageText[]>> =>
  urls.length && urls.length <= 5 && urls.every(isPublicPage) ? as(await run('search.extract', { prompt: urls.join('\n'), urls, maxTokens: 0 }, o), (x) => x.pages ?? []) : no('INVALID_REQUEST')

/** Belge okuma ücretlidir: `paid` verilmezse çalışmaz. `pages` ücretin üst sınırıdır. */
export const ocrDocument = async (document: Upload, pages: number, o: ResearchContext): Promise<ResearchResult<string>> => as(await run('ocr.document', { prompt: '', maxTokens: 0, document, pages }, o), (x) => x.text ?? '')
