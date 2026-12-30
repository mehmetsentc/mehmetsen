/**
 * Yönlendirici — saf karar fonksiyonu. Hiçbir kural belirsizlikte "izin ver" demez:
 * lisans, fiyat, birim veya kota bilinmiyorsa aday elenir ve gerekçesi döner.
 * Son söz veritabanındaki atomik rezervasyondadır; buradaki kota bakışı yalnız elemedir.
 */
import type { apiConnectedServices, apiCredentials, apiModels, apiPricingVersions, apiProviderAccounts, apiProviders, apiQuotaPolicies, apiRoutingPolicies, apiVoices } from '@/db/schema/apiCenter'
import { sharesBilling, trainingOf } from './providerCatalog'
import { isMediaOperation, MONEY_METRICS, RATE_PERIODS, type ApiEnvironment, type Metric, type RoutingMode } from './types'

export type ProviderRow = typeof apiProviders.$inferSelect
export type AccountRow = typeof apiProviderAccounts.$inferSelect
export type CredentialRow = typeof apiCredentials.$inferSelect & { activeVersionId: string | null }
export type ModelRow = typeof apiModels.$inferSelect
export type VoiceRow = typeof apiVoices.$inferSelect
export type PolicyRow = typeof apiQuotaPolicies.$inferSelect
export type PriceRow = typeof apiPricingVersions.$inferSelect
export type ServiceRow = typeof apiConnectedServices.$inferSelect
export type RoutingRow = typeof apiRoutingPolicies.$inferSelect
export type QuotaState = { used: number; reserved: number; effectiveUsed: number; externalUsed: number | null }

export type Snapshot = {
  providers: ProviderRow[]
  accounts: AccountRow[]
  credentials: CredentialRow[]
  models: ModelRow[]
  voices: VoiceRow[]
  policies: PolicyRow[]
  prices: PriceRow[]
  states: Record<string, QuotaState>
  /** Adaptörü yazılmış sağlayıcıların adaptör kimlikleri ve yalnız izinli modelleri. */
  adapters: Record<string, { onlyModels?: string[]; voiceRequired: boolean; maxBytes?: number }>
}

export type RouteRequest = {
  environment: ApiEnvironment
  operation: string
  text: string
  language: string
  provider?: string
  account?: string
  credential?: string
  model?: string
  voice?: string
  gender?: 'MALE' | 'FEMALE'
  /** Görsel / video: işin model başına tüketimi (karakterden hesaplanmaz). */
  usage?: (model: ModelRow) => Partial<Record<Metric, number>>
  /** Kişisel ya da gizli içerik: yalnız eğitimde kullanmadığı doğrulanmış servise gider. */
  sensitive?: boolean
  /** Ücretli işte kullanıcının onayladığı azami tutar. */
  maxCost?: number
  allowVoiceChange: boolean
  /** Panelden elle yapılan sınama: otomatik kullanım ve ticari lisans şartı aranmaz, ücretsiz kuralı aranır. */
  isTest: boolean
  scope: Pick<ServiceRow, 'allowedCategories' | 'allowedProviders' | 'allowedModels' | 'allowedOperations'> | null
}
export type RoutingConfig = {
  mode: RoutingMode
  providerOrder: string[]
  allowVoiceChange: boolean
  autoRouting: boolean
  paidRouting: boolean
}
export type Candidate = {
  provider: ProviderRow
  account: AccountRow
  credential: CredentialRow
  model: ModelRow
  voice: string | null
  isFree: boolean
  unit: Metric
  units: number
  price: PriceRow | null
  cost: number | null
  items: Array<{ policyId: string; amount: number }>
  remainingRatio: number
}
export type Rejection = { provider: string; account?: string; model?: string; reason: string }

/** Türkçe haber okuması ~14 karakter/sn; üst tahmin için 10 alınır (fazla ayrılan kapanışta düşer). */
const CHARS_PER_SECOND = 10

export function consumption(text: string, model: Pick<ModelRow, 'billingUnit' | 'unitsPerChar'>): Partial<Record<Metric, number>> {
  const chars = [...text].length
  const out: Partial<Record<Metric, number>> = {
    REQUEST: 1, CHARACTER: chars, BYTE: Buffer.byteLength(text, 'utf8'), AUDIO_SECOND: Math.ceil(chars / CHARS_PER_SECOND),
  }
  const unit = model.billingUnit as Metric
  if (out[unit] === undefined && model.unitsPerChar !== null) out[unit] = Math.ceil(chars * model.unitsPerChar * 1e4) / 1e4
  return out
}

export function priceFor(prices: PriceRow[], providerId: string, model: Pick<ModelRow, 'modelId' | 'billingUnit'>, now: number): PriceRow | null {
  return (
    prices
      .filter((p) => p.providerId === providerId && p.unit === model.billingUnit && (p.modelId === model.modelId || p.modelId === null) && p.effectiveFrom.getTime() <= now)
      .sort((a, b) => Number(b.modelId !== null) - Number(a.modelId !== null) || b.effectiveFrom.getTime() - a.effectiveFrom.getTime())[0] ?? null
  )
}

/** İşin liste fiyatı. Jetonla ücretlenen modelde çıktı fiyatı da bilinmek zorundadır; bilinmiyorsa null. */
export function listCostOf(prices: PriceRow[], providerId: string, model: Pick<ModelRow, 'modelId' | 'billingUnit'>, use: Partial<Record<Metric, number>>, now: number): number | null {
  const price = priceFor(prices, providerId, model, now)
  const units = use[model.billingUnit as Metric]
  if (!price || units === undefined) return null
  if (model.billingUnit !== 'INPUT_TOKEN' || use.OUTPUT_TOKEN === undefined) return units * price.unitPrice
  const out = priceFor(prices, providerId, { modelId: model.modelId, billingUnit: 'OUTPUT_TOKEN' }, now)
  return out && out.currency === price.currency ? units * price.unitPrice + use.OUTPUT_TOKEN * out.unitPrice : null
}

export function applicablePolicies(policies: PolicyRow[], c: { providerId: string; accountId: string; credentialId: string; modelId: string }): PolicyRow[] {
  const inList = (l: string[], x: string) => l.length === 0 || l.includes(x)
  return policies.filter(
    (p) => p.enabled && p.providerId === c.providerId && inList(p.accountIds, c.accountId) && inList(p.credentialIds, c.credentialId) && inList(p.modelIds, c.modelId),
  )
}

/** `account.config?.paid`: hesap sahibinin medyada ücretli kullanıma verdiği açık onay. */
export const PAID_OK = 'onayli'
const allowed = (l: string[], x: string) => l.includes('*') || l.includes(x)

export function rankCandidates(req: RouteRequest, s: Snapshot, cfg: RoutingConfig, now = Date.now()): { eligible: Candidate[]; rejected: Rejection[] } {
  const eligible: Candidate[] = []
  const rejected: Rejection[] = []
  const production = req.environment === 'production' && !req.isTest
  const manual = Boolean(req.provider)
  const media = isMediaOperation(req.operation)

  for (const provider of s.providers) {
    // Aynı anahtar birden çok işe yarayabilir (Cloudflare: ses ve görsel); medya işinde modelin işlemi belirler.
    if (media ? !s.models.some((m) => m.providerId === provider.id && m.operation === req.operation) : provider.category !== req.operation.split('.')[0]) continue
    const no = (reason: string, account?: string, model?: string) => void rejected.push({ provider: provider.id, account, model, reason })
    const otherProvider = manual && provider.id !== req.provider
    if (otherProvider && !(req.allowVoiceChange && cfg.allowVoiceChange && cfg.autoRouting)) continue
    const isFallback = otherProvider

    if (req.scope && !allowed(req.scope.allowedProviders, provider.id)) { no('SERVICE_SCOPE'); continue }
    if (!provider.enabled) { no('PROVIDER_DISABLED'); continue }
    if (req.sensitive && trainingOf(provider.id) !== 'NO') { no('PRIVACY_RESTRICTED'); continue }
    const adapter = provider.adapterId ? s.adapters[provider.adapterId] : undefined
    if (!adapter) { no('ADAPTER_REQUIRED'); continue }

    for (const account of s.accounts.filter((a) => a.providerId === provider.id && a.environment === req.environment)) {
      if (req.account && account.id !== req.account && !isFallback) continue
      if (!account.enabled && !req.isTest) { no('ACCOUNT_DISABLED', account.id); continue }
      if ((!manual || isFallback) && !account.automaticUse) { no('AUTOMATIC_USE_OFF', account.id); continue }
      if (isFallback && !account.fallbackAllowed) { no('FALLBACK_OFF', account.id); continue }
      if (account.circuitOpenUntil && account.circuitOpenUntil.getTime() > now && !req.isTest) { no('CIRCUIT_OPEN', account.id); continue }
      const credential = s.credentials.find(
        (c) => c.accountId === account.id && c.environment === req.environment && c.status === 'ACTIVE' && c.activeVersionId &&
          (!req.credential || isFallback || c.id === req.credential) && (!c.expiresAt || c.expiresAt.getTime() > now),
      )
      if (!credential) { no('NOT_CONFIGURED', account.id); continue }

      for (const model of s.models.filter((m) => m.providerId === provider.id && m.operation === req.operation)) {
        if (req.model && !isFallback && model.modelId !== req.model) continue
        const reject = (reason: string) => no(reason, account.id, model.modelId)
        if (model.status !== 'ACTIVE') { reject('MODEL_INACTIVE'); continue }
        if (adapter.onlyModels && !adapter.onlyModels.includes(model.modelId)) { reject('MODEL_NOT_SUPPORTED_BY_ADAPTER'); continue }
        if (req.scope && !allowed(req.scope.allowedModels, model.modelId)) { reject('SERVICE_SCOPE'); continue }
        if (!media && !model.languages.includes(req.language)) { reject('LANGUAGE_UNSUPPORTED'); continue }
        const commercial = model.commercialUse === 'INHERIT' ? account.commercialUse : model.commercialUse
        // Medyada koşulu okunamayan servis etiketle geçer; ticari kullanımı yasaklayan servis yalnız sahibinin açık kararıyla (`license`) çalışır.
        if (production && media && commercial === 'NOT_ALLOWED' && account.config?.license !== 'kabul') { reject('LICENSE_RESTRICTED'); continue }
        if (production && !media && commercial !== 'ALLOWED') { reject(commercial === 'NOT_ALLOWED' ? 'LICENSE_RESTRICTED' : 'LICENSE_UNKNOWN'); continue }
        const use = { ...consumption(req.text, model), ...req.usage?.(model) }
        if (model.inputLimit !== null && (use.CHARACTER ?? 0) > model.inputLimit) { reject('INPUT_TOO_LONG'); continue }
        if (adapter.maxBytes && (use.BYTE ?? 0) > adapter.maxBytes) { reject('INPUT_TOO_LONG'); continue }

        // Ses: istenen ses asla sessizce değişmez.
        const voices = media ? [] : s.voices.filter((x) => x.providerId === provider.id && x.enabled && (!x.modelId || x.modelId === model.modelId))
        let voice: string | null = null
        if (req.voice && !isFallback) {
          if (!voices.some((x) => x.voiceId === req.voice)) { reject('VOICE_UNKNOWN'); continue }
          voice = req.voice
        } else {
          const match = voices
            .filter((x) => (x.languages.length === 0 || x.languages.includes(req.language)) && (!req.gender || x.gender === req.gender))
            .sort((a, b) => Number(b.newsSuitable === true) - Number(a.newsSuitable === true) || a.voiceId.localeCompare(b.voiceId))[0]
          if (!match && (adapter.voiceRequired || req.gender)) { reject('VOICE_UNAVAILABLE'); continue }
          voice = match?.voiceId ?? null
        }

        const unit = model.billingUnit as Metric
        const units = use[unit]
        if (units === undefined) { reject('UNIT_UNKNOWN'); continue }
        const price = priceFor(s.prices, provider.id, model, now)
        const policies = applicablePolicies(s.policies, { providerId: provider.id, accountId: account.id, credentialId: credential.id, modelId: model.modelId })

        // Ücretsiz sayılmanın şartı: kanıtlanmış hak + sert yerel sınır.
        // Faturalaması ortak hesapta ücretli kullanım onaylandıysa ücretsiz katman da ücretlenir: artık ücretsiz sayılmaz.
        const isFree = ['FREE', 'FREE_QUOTA', 'CREDIT'].includes(model.freeStatus) && !(account.config?.paid === PAID_OK && sharesBilling(provider.id))
        const allowance = policies.filter((p) => p.hard && !RATE_PERIODS.includes(p.period))
        if (isFree) {
          if (model.freeStatus !== 'FREE') {
            if (!allowance.length) { reject('FREE_QUOTA_UNDEFINED'); continue }
            if (!allowance.some((p) => p.verifiedAt && !['UNKNOWN', 'ESTIMATED', 'STALE'].includes(p.source))) { reject('FREE_QUOTA_UNVERIFIED'); continue }
          }
          if (production && account.overage === 'UNKNOWN') { reject('OVERAGE_UNKNOWN'); continue }
          if (account.overage === 'BILLED' && !allowance.some((p) => p.metric === unit || MONEY_METRICS.includes(p.metric))) { reject('HARD_CAP_REQUIRED'); continue }
        } else {
          if (model.freeStatus === 'UNKNOWN') { reject('PRICE_UNKNOWN'); continue }
          if (!cfg.paidRouting || (media ? account.config?.paid !== PAID_OK : account.freeOnly) || !['MANUAL_PROVIDER', 'COST_OPTIMIZED_WITHIN_APPROVED_BUDGET'].includes(cfg.mode) || isFallback) { reject('PAID_FORBIDDEN'); continue }
          if (!price) { reject('PRICE_UNKNOWN'); continue }
          const caps = allowance.filter((p) => p.metric === price.currency)
          if (!caps.length || (media && !(['DAY', 'MONTH'] as const).every((x) => caps.some((p) => p.period === x)))) { reject('SPENDING_CAP_REQUIRED'); continue }
        }

        const listCost = media ? listCostOf(s.prices, provider.id, model, use, now) : price ? units * price.unitPrice : null
        if (!isFree && listCost === null) { reject('PRICE_UNKNOWN'); continue }
        // Kullanıcının gördüğü tutardan pahalıya üretilmez.
        if (!isFree && req.maxCost !== undefined && listCost! > req.maxCost + 1e-9) { reject('PRICE_CHANGED'); continue }
        const items: Candidate['items'] = []
        let blockedBy: string | null = null
        let remainingRatio = 1
        for (const p of policies) {
          const amount = MONEY_METRICS.includes(p.metric) ? (price?.currency === p.metric ? listCost : null) : use[p.metric as Metric]
          // Ölçülemeyen sınır yok sayılmaz.
          if (amount === null || amount === undefined) { blockedBy = 'QUOTA_UNMEASURABLE'; break }
          if (p.validUntil && p.validUntil.getTime() <= now) { blockedBy = 'QUOTA_EXPIRED'; break }
          const st = s.states[p.id]
          const left = p.limitAmount - (st ? st.effectiveUsed + st.reserved : 0)
          if (p.hard && amount > left) { blockedBy = RATE_PERIODS.includes(p.period) ? 'RATE_LIMITED' : 'QUOTA_EXHAUSTED'; break }
          if (!RATE_PERIODS.includes(p.period) && p.limitAmount > 0) remainingRatio = Math.min(remainingRatio, Math.max(left / p.limitAmount, 0))
          items.push({ policyId: p.id, amount })
        }
        if (blockedBy) { reject(blockedBy); continue }

        eligible.push({ provider, account, credential, model, voice, isFree, unit, units, price, cost: isFree ? 0 : listCost, items, remainingRatio })
      }
    }
  }

  const order = (c: Candidate) => {
    const i = cfg.providerOrder.indexOf(c.provider.id)
    return i < 0 ? cfg.providerOrder.length : i
  }
  const requested = (c: Candidate) => Number(manual && c.provider.id !== req.provider)
  const byPriority = (a: Candidate, b: Candidate) => order(a) - order(b) || a.account.priority - b.account.priority
  const byMode: Record<RoutingMode, (a: Candidate, b: Candidate) => number> = {
    FREE_ONLY: byPriority,
    MANUAL_PROVIDER: byPriority,
    PRIORITY_ORDER: byPriority,
    // Her gün / ay yenilenen hak, tek seferlik krediden önce harcanır; sonra en boş havuz.
    FREE_FIRST_WITHIN_FREE_POOL: (a, b) => Number(a.model.freeStatus === 'CREDIT') - Number(b.model.freeStatus === 'CREDIT') || b.remainingRatio - a.remainingRatio,
    QUALITY_OPTIMIZED_WITHIN_POLICY: (a, b) => (b.model.qualityScore ?? -1) - (a.model.qualityScore ?? -1),
    LATENCY_OPTIMIZED_WITHIN_POLICY: (a, b) => (a.account.avgLatencyMs ?? Infinity) - (b.account.avgLatencyMs ?? Infinity) || 0,
    COST_OPTIMIZED_WITHIN_APPROVED_BUDGET: (a, b) => (a.cost ?? Infinity) - (b.cost ?? Infinity) || 0,
  }
  eligible.sort((a, b) => requested(a) - requested(b) || byMode[cfg.mode](a, b) || byPriority(a, b) || a.account.id.localeCompare(b.account.id) || a.model.modelId.localeCompare(b.model.modelId))
  return { eligible, rejected }
}

/** Ret gerekçelerinden çağırana verilecek tek kod. */
export function denialCode(rejected: Rejection[]): string {
  const reasons = new Set(rejected.map((r) => r.reason))
  if (reasons.has('QUOTA_EXHAUSTED')) return 'QUOTA_EXHAUSTED'
  // Eşzamanlılık sınırı da geçicidir: çağıran bekleyip yeniden deneyebilir.
  if (reasons.has('RATE_LIMITED') || reasons.has('CONCURRENCY_LIMIT')) return 'RATE_LIMITED'
  return 'NO_ELIGIBLE_PROVIDER'
}
