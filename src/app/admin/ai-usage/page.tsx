'use client'

import { Suspense, createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { auth } from '@/lib/firebase/auth'
import { cn } from '@/lib/utils'
import type { AiUsageAggregate, AiUsageRange } from '@/lib/ai/usage/aggregate'

async function authHeaders(): Promise<Record<string, string>> {
  const token = (await auth.currentUser?.getIdToken()) ?? ''
  return token ? { Authorization: `Bearer ${token}` } : {}
}

function fmtInt(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—'
  return Math.round(n).toLocaleString('tr-TR')
}

function fmtNum(n: number | null | undefined, digits = 1): string {
  if (n == null || !Number.isFinite(n)) return '—'
  return n.toLocaleString('tr-TR', { maximumFractionDigits: digits })
}

function fmtUsd(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—'
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`
}

function fmtPct(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—'
  return `${(n * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}%`
}

type UsageResponse = AiUsageAggregate & {
  pricingConfigured?: boolean
  telemetryEnabled?: boolean
  deepseekTokenWarningThreshold?: number | null
  error?: string
}

/** Zaman aralığı adreste ?aralik= ile tutulur; varsayılan (bugün) adrese yazılmaz. */
const RANGES = ['today', '7d', '30d'] as const satisfies readonly AiUsageRange[]
const parseRange = (raw: string | null): AiUsageRange => (RANGES as readonly string[]).includes(raw ?? '') ? (raw as AiUsageRange) : 'today'

/** Sağlayıcı maliyet ekranı yalnız API Merkezi bayrağı açıkken vardır (bayrak burada yalnız okunur). */
const API_CENTER_ENABLED = process.env.NEXT_PUBLIC_API_CENTER_ADMIN_ENABLED === 'true'

/**
 * Verinin durumu: okunuyor · okunamadı · okundu. Alt bileşenler boş listeyi buna göre adlandırır:
 * okunamayan veri «henüz veri yok» diye gösterilmez.
 */
type LoadState = 'loading' | 'error' | 'ok'
const LoadStateContext = createContext<LoadState>('ok')

export default function AiUsagePage() {
  // useSearchParams için Suspense sınırı gerekir.
  return (
    <Suspense fallback={null}>
      <AiUsageInner />
    </Suspense>
  )
}

function AiUsageInner() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const urlRange = parseRange(searchParams.get('aralik'))
  const [range, setRangeState] = useState<AiUsageRange>(urlRange)
  useEffect(() => {
    setRangeState(urlRange)
  }, [urlRange])
  const setRange = (next: AiUsageRange) => {
    setRangeState(next)
    const params = new URLSearchParams(searchParams.toString())
    if (next === 'today') params.delete('aralik')
    else params.set('aralik', next)
    const qs = params.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }
  const [data, setData] = useState<UsageResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadSeq = useRef(0)
  const load = useCallback(async () => {
    // Aralık değişince önceki aralığın verisi yeni aralığın altında kalmaz; geç gelen eski yanıt yok sayılır.
    const seq = ++loadSeq.current
    setLoading(true)
    setError(null)
    setData(null)
    try {
      const res = await fetch(`/api/admin/ai-usage?range=${range}`, { headers: await authHeaders() })
      const body = (await res.json()) as UsageResponse
      if (!res.ok) throw new Error(body.error || 'Yüklenemedi')
      if (seq !== loadSeq.current) return
      setData(body)
    } catch (err) {
      if (seq !== loadSeq.current) return
      setData(null)
      setError(err instanceof Error ? err.message : 'Yüklenemedi')
    } finally {
      if (seq === loadSeq.current) setLoading(false)
    }
  }, [range])

  useEffect(() => {
    void load()
  }, [load])

  // Veri okunmadan fiyat ayarı hakkında hüküm verilmez.
  const costHint = !data
    ? undefined
    : data.pricingConfigured
      ? 'DeepSeek faturası ile birebir aynı olmayabilir'
      : 'Fiyat env tanımlı değil — token ölçümü çalışır'
  const loadState: LoadState = loading ? 'loading' : error || !data ? 'error' : 'ok'

  const deepseekRow = data?.providers?.find((p) => p.provider === 'deepseek')
  const groqRow = data?.providers?.find((p) => p.provider === 'groq')
  const warningThreshold = data?.deepseekTokenWarningThreshold ?? null
  const deepseekTokens = deepseekRow?.total ?? 0
  const warningExceeded =
    warningThreshold != null && deepseekTokens >= warningThreshold

  return (
    <LoadStateContext.Provider value={loadState}>
    <AdminOsPageShell
      title="AI Maliyet"
      subtitle="Tahmini API maliyeti — DeepSeek provider billing ile aynı olduğu iddia edilmez"
      actions={
        <div className="inline-flex overflow-hidden rounded-lg border border-[rgb(var(--color-border))]" role="group" aria-label="Zaman aralığı">
          {RANGES.map((key, i) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              aria-pressed={range === key}
              className={cn(
                'px-3 py-1.5 text-xs font-semibold',
                i > 0 && 'border-l border-[rgb(var(--color-border))]',
                range === key
                  ? 'bg-[rgb(var(--admin-sidebar))] text-white'
                  : 'bg-[rgb(var(--color-card))] text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]'
              )}
            >
              {key === 'today' ? 'Bugün' : key === '7d' ? '7 gün' : '30 gün'}
            </button>
          ))}
        </div>
      }
    >
      {error ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          <span className="flex-1">Kullanım verisi okunamadı: {error}. Aşağıdaki «—» değerler sıfır değil, bilinmiyor demektir.</span>
          <button
            type="button"
            disabled={loading}
            onClick={() => void load()}
            className="rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-1.5 text-xs font-semibold text-[rgb(var(--color-text))] disabled:opacity-50"
          >
            Yeniden dene
          </button>
        </div>
      ) : null}

      {/* UI-OS-1 final: dört değer türü görsel olarak ayrılır — ölçülen · tahmini · başarısız · veri yok */}
      <ValueLegend />

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel kind="measured" title="Gerçek kullanım" note="Telemetriden ölçülen istek ve token">
          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            <Metric big label="İstekler" value={loading ? '…' : fmtInt(data?.requests)} hint={data?.truncated ? 'Kırılım örneklem' : undefined} />
            <Metric big label="Toplam token" value={loading ? '…' : fmtInt(data?.totalTokens)} />
            <Metric label="Input token" value={loading ? '…' : fmtInt(data?.inputTokens)} />
            <Metric label="Output token" value={loading ? '…' : fmtInt(data?.outputTokens)} />
            <Metric label="Cache hit token" value={loading ? '…' : fmtInt(data?.cacheHitTokens)} />
            <Metric label="Cache hit oranı" value={loading ? '…' : fmtPct(data?.cacheHitRate)} />
            <Metric label="Usage coverage" value={loading ? '…' : fmtPct(data?.usageCoverage)} hint="Token alanlı event / tüm event" />
          </div>
        </Panel>

        <Panel kind="estimate" title="Tahmini maliyet" note={costHint}>
          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            <div className="col-span-2">
              <Metric big kind="estimate" label="Tahmini API maliyeti" value={loading ? '…' : fmtUsd(data?.estimatedCostUsd)} />
            </div>
            <Metric kind="estimate" label="Crawler otomatik AI" value={loading ? '…' : fmtUsd(data?.automaticAiCost?.crawlerUsd)} hint="Telemetry — fake estimate yok" />
            <Metric kind="estimate" label="Legacy otomatik AI" value={loading ? '…' : fmtUsd(data?.automaticAiCost?.legacyUsd)} hint="Telemetry — fake estimate yok" />
            <Metric kind="estimate" label="Manuel editör AI" value={loading ? '…' : fmtUsd(data?.automaticAiCost?.manualEditorUsd)} />
            <Metric
              kind="estimate"
              label="Tahmini maliyet / yayınlanan haber"
              value={loading ? '…' : data?.perPublished.available ? fmtUsd(data.perPublished.estimatedCostUsd ?? null) : '—'}
              hint={!loading && data && !data.perPublished.available ? 'Yeterli attribution verisi yok' : undefined}
            />
          </div>
          {API_CENTER_ENABLED ? (
            <p className="mt-3 text-[11.5px] leading-relaxed text-[rgb(var(--color-muted))]">
              Sağlayıcı bazında bakiye ve tutarlar:{' '}
              <Link href="/admin/api-merkezi/maliyet" className="font-semibold text-[rgb(var(--color-brand))] hover:underline">
                Sağlayıcı maliyetleri
              </Link>
            </p>
          ) : null}
        </Panel>

        <Panel kind="failure" title="Başarısız işlemler" note="Hata veren ve yeniden denenen AI çağrıları">
          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            <Metric big kind={(data?.failures ?? 0) > 0 ? 'failure' : 'measured'} label="Hatalar" value={loading ? '…' : fmtInt(data?.failures)} />
            <Metric big kind={(data?.retries ?? 0) > 0 ? 'failure' : 'measured'} label="Retry" value={loading ? '…' : fmtInt(data?.retries)} />
          </div>
          <p className="mt-3 text-[11.5px] leading-relaxed text-[rgb(var(--color-muted))]">
            Ajan bazında hata ve yeniden deneme: aşağıdaki <a href="#tablo-ajanlar" className="font-semibold text-[rgb(var(--color-brand))] hover:underline">Ajanlar</a> ve{' '}
            <a href="#tablo-retry" className="font-semibold text-[rgb(var(--color-brand))] hover:underline">Retry</a> tabloları.
          </p>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel kind="measured" title="Sağlayıcı token kullanımı" className="lg:col-span-2">
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-4">
            <Metric
              kind={warningExceeded ? 'failure' : 'measured'}
              label="DeepSeek token"
              value={loading ? '…' : fmtInt(deepseekRow?.total)}
              hint={
                !data
                  ? undefined
                  : warningThreshold == null
                  ? 'Bugünkü DeepSeek kullanımı (soft uyarı eşiği tanımlı değil)'
                  : warningExceeded
                    ? `Uyarı eşiği aşıldı (${fmtInt(warningThreshold)}) — üretim durmaz`
                    : `Eşik: ${fmtInt(warningThreshold)} (üretim durmaz)`
              }
            />
            <Metric label="Groq token" value={loading ? '…' : fmtInt(groqRow?.total)} hint="Classifier canary" />
            <Metric label="Gemini token" value={loading ? '…' : fmtInt(data?.providers?.find((p) => p.provider === 'gemini')?.total)} />
            <Metric label="OpenRouter token" value={loading ? '…' : fmtInt(data?.providers?.find((p) => p.provider === 'openrouter')?.total)} />
          </div>
        </Panel>
        <Panel kind="measured" title="Yayınlanan haber başına">
          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            <Metric
              label="AI çağrı / haber"
              value={loading ? '…' : data?.perPublished.available ? fmtNum(data.perPublished.calls, 2) : '—'}
              hint={!loading && data && !data.perPublished.available ? 'Yeterli attribution verisi yok' : undefined}
            />
            <Metric
              label="Token / haber"
              value={loading ? '…' : data?.perPublished.available ? fmtInt(data.perPublished.tokens) : '—'}
              hint={!loading && data && !data.perPublished.available ? 'Yeterli attribution verisi yok' : undefined}
            />
          </div>
        </Panel>
      </div>

      {data?.tokenTelemetryBeganAt ? (
        <p className="text-xs text-[rgb(var(--color-muted))]">
          Token telemetry began at:{' '}
          {new Date(data.tokenTelemetryBeganAt).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })}
          {data.truncated
            ? ` · Firestore taraması ${fmtInt(data.scanned)} event ile sınırlandı (istek sayısı count query).`
            : ''}
        </p>
      ) : data && !loading ? (
        <p className="text-xs text-[rgb(var(--color-muted))]">
          Bu aralıkta token alanlı event yok. Eski aiUsageEvents kayıtları uydurulmaz.
        </p>
      ) : null}

      <div className="grid items-start gap-4 lg:grid-cols-2">
      <Section title="Provider Tasarruf Özeti" kind="estimate">
        <p className="mb-3 text-xs text-[rgb(var(--color-muted))]">
          Tahmini — provider faturası ile birebir aynı olduğu iddia edilmez
        </p>
        <ul className="space-y-2 text-sm">
          <li className="flex justify-between">
            <span>Cheap-provider başarılı istek</span>
            <V>{loading ? '…' : fmtInt(data?.savings?.cheapSuccessRequests)}</V>
          </li>
          <li className="flex justify-between">
            <span>Tahmini DeepSeek çağrısı kaçınıldı</span>
            <V>{loading ? '…' : fmtInt(data?.savings?.estimatedDeepSeekCallsAvoided)}</V>
          </li>
          <li className="flex justify-between">
            <span>DeepSeek fallback çağrıları</span>
            <V>{loading ? '…' : fmtInt(data?.savings?.deepseekFallbackRequests)}</V>
          </li>
          <li className="flex justify-between">
            <span>Cheap-provider başarı oranı</span>
            <V>{loading ? '…' : fmtPct(data?.savings?.cheapSuccessRate)}</V>
          </li>
          <li className="flex justify-between">
            <span>Fallback oranı</span>
            <V>{loading ? '…' : fmtPct(data?.savings?.fallbackRate)}</V>
          </li>
          <li className="flex justify-between">
            <span>Tahmini tasarruf (DeepSeek fiyat env varsa)</span>
            <V>{loading ? '…' : fmtUsd(data?.savings?.estimatedSavingsUsd)}</V>
          </li>
        </ul>
      </Section>

      <Section title="DeepSeek Maliyet Sürücüleri" kind="measured">
        {(data?.deepseekDrivers.length ?? 0) === 0 ? (
          <Empty />
        ) : (
          <ul className="space-y-2 text-sm">
            {data!.deepseekDrivers.map((row) => (
              <li key={row.agent} className="flex justify-between gap-3">
                <span className="font-medium">{row.agent}</span>
                <span className="tabular-nums admin-meta text-right">
                  {fmtInt(row.requests)} istek · {fmtInt(row.input)} in · {fmtInt(row.output)} out ·{' '}
                  {fmtInt(row.total)} · {fmtPct(row.pctOfDeepSeek)} · ort {fmtInt(row.avgTokens)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Potansiyel Tasarruf" kind="estimate">
        <p className="mb-3 text-xs text-[rgb(var(--color-muted))]">
          Token azaltma senaryoları — fiyat env yoksa yalnızca token
        </p>
        {(data?.potentialSavings.length ?? 0) === 0 ? (
          <Empty />
        ) : (
          <ul className="space-y-2 text-sm">
            {data!.potentialSavings.map((row) => (
              <li key={row.agent}>
                <div className="flex justify-between">
                  <span className="font-medium">{row.agent}</span>
                  <V>{fmtInt(row.currentTotal)}</V>
                </div>
                <p className="admin-meta tabular-nums">
                  −10% {fmtInt(row.p10)} · −25% {fmtInt(row.p25)} · −50% {fmtInt(row.p50)} · −75%{' '}
                  {fmtInt(row.p75)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="En Fazla Token Kullanan Ajanlar" kind="measured">
        {(data?.topTokenAgents.length ?? 0) === 0 ? (
          <Empty />
        ) : (
          <ul className="space-y-2 text-sm">
            {data!.topTokenAgents.map((row) => (
              <li key={row.agent} className="flex justify-between">
                <span className="font-medium">{row.agent}</span>
                <span className="tabular-nums admin-meta">
                  {fmtInt(row.totalTokens)} token · {fmtInt(row.requests)} istek
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="En Pahalı Operasyonlar" kind="estimate">
        {(data?.topCostOperations.length ?? 0) === 0 ? (
          <Empty />
        ) : (
          <ul className="space-y-2 text-sm">
            {data!.topCostOperations.map((row) => (
              <li key={row.operation} className="flex justify-between">
                <span className="font-medium">{row.operation}</span>
                <span className="tabular-nums admin-meta">
                  {fmtUsd(row.estimatedCostUsd)} · {fmtInt(row.totalTokens)} token
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      </div>

      <Table
        id="tablo-ajanlar"
        kind="measured"
        title="Ajanlar"
        headers={['Agent', 'Requests', 'Input', 'Output', 'Total', 'Retry', 'Error', 'Est. Cost']}
        rows={(data?.agents ?? []).map((r) => [
          r.agent,
          fmtInt(r.requests),
          fmtInt(r.input),
          fmtInt(r.output),
          fmtInt(r.total),
          fmtInt(r.retry),
          fmtInt(r.error),
          fmtUsd(r.estimatedCostUsd),
        ])}
      />

      <Table
        kind="measured"
        title="Sağlayıcılar"
        headers={['Provider', 'Requests', 'Input', 'Output', 'Total', 'Error']}
        rows={(data?.providers ?? []).map((r) => [
          r.provider,
          fmtInt(r.requests),
          fmtInt(r.input),
          fmtInt(r.output),
          fmtInt(r.total),
          fmtInt(r.error),
        ])}
      />

      <Table
        title="Modeller"
        headers={['Provider', 'Model', 'Requests', 'Input', 'Output', 'Cache Hit', 'Cost']}
        rows={(data?.models ?? []).map((r) => [
          r.provider,
          r.model,
          fmtInt(r.requests),
          fmtInt(r.input),
          fmtInt(r.output),
          fmtInt(r.cacheHit),
          fmtUsd(r.estimatedCostUsd),
        ])}
      />

      <Table
        title="Operasyonlar"
        headers={['Operation', 'Requests', 'Avg Input', 'Avg Output', 'Avg Latency', 'Error Rate', 'Cost']}
        rows={(data?.operations ?? []).map((r) => [
          r.operation,
          fmtInt(r.requests),
          fmtNum(r.avgInput, 0),
          fmtNum(r.avgOutput, 0),
          r.avgLatencyMs == null ? '—' : `${fmtNum(r.avgLatencyMs, 0)} ms`,
          fmtPct(r.errorRate),
          fmtUsd(r.estimatedCostUsd),
        ])}
      />

      <Table
        id="tablo-retry"
        kind="failure"
        title="Retry"
        headers={['Agent', 'First Attempts', 'Retries', 'Retry Rate']}
        rows={(data?.retriesByAgent ?? []).map((r) => [
          r.agent,
          fmtInt(r.firstAttempts),
          fmtInt(r.retries),
          fmtPct(r.retryRate),
        ])}
      />

      <Table
        kind="estimate"
        title="Günlük trend (Europe/Istanbul)"
        headers={['Tarih', 'İstek', 'Token', 'Tahmini maliyet']}
        rows={(data?.daily ?? []).map((r) => [r.date, fmtInt(r.requests), fmtInt(r.tokens), fmtUsd(r.estimatedCostUsd)])}
      />

      <details className="group rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
        <summary className="flex cursor-pointer select-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-[rgb(var(--color-text))]">
          <span>Teknik analiz — Stage1 / Stage3, canary, tekrarlanan girdiler</span>
          <span className="shrink-0 text-xs font-medium text-[rgb(var(--color-muted))] group-open:hidden">Göster</span>
          <span className="hidden shrink-0 text-xs font-medium text-[rgb(var(--color-muted))] group-open:inline">Gizle</span>
        </summary>
        <div className="space-y-4 border-t border-[rgb(var(--color-border))] p-4">
      <Section title="Tekrarlanan Stage1 girdileri">
        <p className="mb-3 text-xs text-[rgb(var(--color-muted))]">
          Aynı inputHash = aynı DeepSeek mesajları. Her tekrar kazaî çift işlem değildir.
        </p>
        <ul className="space-y-2 text-sm">
          <li className="flex justify-between">
            <span>Repeated Stage1 Inputs</span>
            <V>
              {loading
                ? '…'
                : `${fmtInt(data?.repeatedStage1Inputs?.groups)} grup / +${fmtInt(data?.repeatedStage1Inputs?.extraCalls)}`}
            </V>
          </li>
          <li className="flex justify-between">
            <span>unchanged quality retry</span>
            <V>
              {loading
                ? '…'
                : `${fmtInt(data?.repeatedStage1Inputs?.byClass?.unchanged_quality_retry?.groups)} grup / +${fmtInt(data?.repeatedStage1Inputs?.byClass?.unchanged_quality_retry?.extraCalls)}`}
            </V>
          </li>
          <li className="flex justify-between">
            <span>continuation repeat</span>
            <V>
              {loading
                ? '…'
                : `${fmtInt(data?.repeatedStage1Inputs?.byClass?.continuation_repeat?.groups)} grup / +${fmtInt(data?.repeatedStage1Inputs?.byClass?.continuation_repeat?.extraCalls)}`}
            </V>
          </li>
          <li className="flex justify-between">
            <span>provider retry</span>
            <V>
              {loading
                ? '…'
                : `${fmtInt(data?.repeatedStage1Inputs?.byClass?.provider_retry?.groups)} grup / +${fmtInt(data?.repeatedStage1Inputs?.byClass?.provider_retry?.extraCalls)}`}
            </V>
          </li>
          <li className="flex justify-between">
            <span>cross-queue duplicate</span>
            <V>
              {loading
                ? '…'
                : `${fmtInt(data?.repeatedStage1Inputs?.byClass?.cross_queue_duplicate?.groups)} grup / +${fmtInt(data?.repeatedStage1Inputs?.byClass?.cross_queue_duplicate?.extraCalls)}`}
            </V>
          </li>
          <li className="flex justify-between">
            <span>lease/reprocess</span>
            <V>
              {loading
                ? '…'
                : `${fmtInt(data?.repeatedStage1Inputs?.byClass?.lease_reprocess?.groups)} grup / +${fmtInt(data?.repeatedStage1Inputs?.byClass?.lease_reprocess?.extraCalls)}`}
            </V>
          </li>
          <li className="flex justify-between">
            <span>independent/manual regeneration</span>
            <V>
              {loading
                ? '…'
                : `${fmtInt(data?.repeatedStage1Inputs?.byClass?.independent_manual?.groups)} grup / +${fmtInt(data?.repeatedStage1Inputs?.byClass?.independent_manual?.extraCalls)}`}
            </V>
          </li>
          <li className="flex justify-between">
            <span>Stage3 + Classifier overlap</span>
            <V>
              {loading
                ? '…'
                : `both ${fmtInt(data?.stage3ClassifierOverlap.both)} · s3 ${fmtInt(data?.stage3ClassifierOverlap.stage3Only)} · clf ${fmtInt(data?.stage3ClassifierOverlap.classifierOnly)}`}
            </V>
          </li>
          <li className="flex justify-between">
            <span>Gemini failure rate</span>
            <V>{loading ? '…' : fmtPct(data?.geminiFailureRate)}</V>
          </li>
          <li className="flex justify-between">
            <span>Groq failure rate</span>
            <V>{loading ? '…' : fmtPct(data?.groqFailureRate)}</V>
          </li>
        </ul>
      </Section>

      <Section title="Unchanged quality retry suppression">
        <p className="mb-3 text-xs text-[rgb(var(--color-muted))]">
          Aynı previousDraft + hints ile ikinci quality-retry DeepSeek çağrısı yapılmadı. Tahmini token — fatura değil.
        </p>
        <ul className="space-y-2 text-sm">
          <li className="flex justify-between">
            <span>Unchanged quality retries suppressed</span>
            <V>
              {loading ? '…' : fmtInt(data?.unchangedQualityRetrySuppression?.events)}
            </V>
          </li>
          <li className="flex justify-between">
            <span>Estimated Stage1 calls avoided</span>
            <V>
              {loading ? '…' : fmtInt(data?.unchangedQualityRetrySuppression?.estimatedCallsAvoided)}
            </V>
          </li>
          <li className="flex justify-between">
            <span>Estimated tokens avoided</span>
            <V>
              {loading
                ? '…'
                : `${fmtInt(data?.unchangedQualityRetrySuppression?.estimatedTokensAvoided)} (${fmtInt(data?.unchangedQualityRetrySuppression?.estimatedInputTokensAvoided)} in / ${fmtInt(data?.unchangedQualityRetrySuppression?.estimatedOutputTokensAvoided)} out)`}
            </V>
          </li>
        </ul>
      </Section>

      <Section title="Stage3 reuse on quality retry">
        <p className="mb-3 text-xs text-[rgb(var(--color-muted))]">
          Quality-retry sonrası ilk başarılı Stage3 classification yeniden kullanıldı. DeepSeek isteği değil;
          tahmini token — fatura değil.
        </p>
        <ul className="space-y-2 text-sm">
          <li className="flex justify-between">
            <span>Stage3 reused</span>
            <V>
              {loading ? '…' : fmtInt(data?.stage3QualityRetryReuse?.reused)}
            </V>
          </li>
          <li className="flex justify-between">
            <span>Avoided Stage3 calls</span>
            <V>
              {loading ? '…' : fmtInt(data?.stage3QualityRetryReuse?.avoidedStage3Calls)}
            </V>
          </li>
          <li className="flex justify-between">
            <span>Estimated avoided Stage3 tokens</span>
            <V>
              {loading ? '…' : fmtInt(data?.stage3QualityRetryReuse?.estimatedAvoidedStage3Tokens)}
            </V>
          </li>
          <li className="flex justify-between">
            <span>Stage3 calls/news</span>
            <V>
              {loading ? '…' : fmtNum(data?.stage3QualityRetryReuse?.stage3CallsPerNews, 2)}
            </V>
          </li>
        </ul>
      </Section>

      <Section title="Stage3 Compact Canary">
        <p className="mb-3 text-xs text-[rgb(var(--color-muted))]">
          Control = mevcut Stage3 prompt. Compact = kısaltılmış input. Classifier referans olarak kalır; skip açılmaz.
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">
              Control
            </p>
            <ul className="space-y-1 text-sm">
              <li className="flex justify-between">
                <span>İstek</span>
                <V>{loading ? '…' : fmtInt(data?.stage3CompactCanary?.control.requests)}</V>
              </li>
              <li className="flex justify-between">
                <span>Ort. input token</span>
                <V>{loading ? '…' : fmtNum(data?.stage3CompactCanary?.control.avgInputTokens, 0)}</V>
              </li>
              <li className="flex justify-between">
                <span>Ort. output token</span>
                <V>{loading ? '…' : fmtNum(data?.stage3CompactCanary?.control.avgOutputTokens, 0)}</V>
              </li>
              <li className="flex justify-between">
                <span>Ort. latency</span>
                <V>
                  {loading
                    ? '…'
                    : data?.stage3CompactCanary?.control.avgLatencyMs == null
                      ? '—'
                      : `${fmtNum(data.stage3CompactCanary.control.avgLatencyMs, 0)} ms`}
                </V>
              </li>
              <li className="flex justify-between">
                <span>Error rate</span>
                <V>{loading ? '…' : fmtPct(data?.stage3CompactCanary?.control.errorRate)}</V>
              </li>
            </ul>
          </div>
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">
              Compact
            </p>
            <ul className="space-y-1 text-sm">
              <li className="flex justify-between">
                <span>İstek</span>
                <V>{loading ? '…' : fmtInt(data?.stage3CompactCanary?.compact.requests)}</V>
              </li>
              <li className="flex justify-between">
                <span>Ort. input token</span>
                <V>{loading ? '…' : fmtNum(data?.stage3CompactCanary?.compact.avgInputTokens, 0)}</V>
              </li>
              <li className="flex justify-between">
                <span>Ort. output token</span>
                <V>{loading ? '…' : fmtNum(data?.stage3CompactCanary?.compact.avgOutputTokens, 0)}</V>
              </li>
              <li className="flex justify-between">
                <span>Ort. latency</span>
                <V>
                  {loading
                    ? '…'
                    : data?.stage3CompactCanary?.compact.avgLatencyMs == null
                      ? '—'
                      : `${fmtNum(data.stage3CompactCanary.compact.avgLatencyMs, 0)} ms`}
                </V>
              </li>
              <li className="flex justify-between">
                <span>Error rate</span>
                <V>{loading ? '…' : fmtPct(data?.stage3CompactCanary?.compact.errorRate)}</V>
              </li>
            </ul>
          </div>
        </div>
        <p className="mt-4 mb-2 text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">
          Token saving
        </p>
        <ul className="space-y-1 text-sm">
          <li className="flex justify-between">
            <span>Control avg input</span>
            <V>{loading ? '…' : fmtNum(data?.stage3CompactCanary?.tokenSaving.controlAvgInput, 0)}</V>
          </li>
          <li className="flex justify-between">
            <span>Compact avg input</span>
            <V>{loading ? '…' : fmtNum(data?.stage3CompactCanary?.tokenSaving.compactAvgInput, 0)}</V>
          </li>
          <li className="flex justify-between">
            <span>Fark</span>
            <V>{loading ? '…' : fmtNum(data?.stage3CompactCanary?.tokenSaving.difference, 0)}</V>
          </li>
          <li className="flex justify-between">
            <span>Azalma</span>
            <V>{loading ? '…' : fmtPct(data?.stage3CompactCanary?.tokenSaving.reductionPct)}</V>
          </li>
          <li className="flex justify-between">
            <span>Control fallback istek</span>
            <V>{loading ? '…' : fmtInt(data?.stage3CompactCanary?.controlFallback.requests)}</V>
          </li>
        </ul>
        <p className="mt-4 mb-2 text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">
          Category quality
        </p>
        <ul className="space-y-1 text-sm">
          <li className="flex justify-between">
            <span>Compact comparable pairs</span>
            <V>{loading ? '…' : fmtInt(data?.stage3CompactCanary?.compactQuality.comparablePairs)}</V>
          </li>
          <li className="flex justify-between">
            <span>Compact Stage3 = classifier</span>
            <V>{loading ? '…' : fmtInt(data?.stage3CompactCanary?.compactQuality.agree)}</V>
          </li>
          <li className="flex justify-between">
            <span>Compact Stage3 ≠ classifier</span>
            <V>{loading ? '…' : fmtInt(data?.stage3CompactCanary?.compactQuality.disagree)}</V>
          </li>
          <li className="flex justify-between">
            <span>Compact agreement rate</span>
            <V>{loading ? '…' : fmtPct(data?.stage3CompactCanary?.compactQuality.agreementRate)}</V>
          </li>
          <li className="flex justify-between">
            <span>Control comparable pairs</span>
            <V>{loading ? '…' : fmtInt(data?.stage3CompactCanary?.controlQuality.comparablePairs)}</V>
          </li>
          <li className="flex justify-between">
            <span>Control agreement rate</span>
            <V>{loading ? '…' : fmtPct(data?.stage3CompactCanary?.controlQuality.agreementRate)}</V>
          </li>
          <li className="flex justify-between">
            <span>Generic category rate (control)</span>
            <V>{loading ? '…' : fmtPct(data?.stage3CompactCanary?.controlQuality.genericRate)}</V>
          </li>
          <li className="flex justify-between">
            <span>Generic category rate (compact)</span>
            <V>{loading ? '…' : fmtPct(data?.stage3CompactCanary?.compactQuality.genericRate)}</V>
          </li>
        </ul>
      </Section>

      <Section title="Stage1 Cost Analysis">
        <p className="mb-3 text-xs text-[rgb(var(--color-muted))]">
          DeepSeek production writer. Shadow ucuz provider karşılaştırması — haber içeriğine bağlanmaz. Flag varsayılan kapalı.
        </p>
        <ul className="space-y-1 text-sm">
          <li className="flex justify-between">
            <span>Haber başına Stage1 çağrısı</span>
            <V>{loading ? '…' : fmtNum(data?.stage1CostAnalysis?.callsPerNews, 2)}</V>
          </li>
          <li className="flex justify-between">
            <span>Haber başına Stage1 token</span>
            <V>{loading ? '…' : fmtNum(data?.stage1CostAnalysis?.tokensPerNews, 0)}</V>
          </li>
          <li className="flex justify-between">
            <span>Haber başına input / output token</span>
            <V>
              {loading
                ? '…'
                : `${fmtNum(data?.stage1CostAnalysis?.inputTokensPerNews, 0)} / ${fmtNum(data?.stage1CostAnalysis?.outputTokensPerNews, 0)}`}
            </V>
          </li>
          <li className="flex justify-between">
            <span>Aynı haber için max Stage1</span>
            <V>{loading ? '…' : fmtInt(data?.stage1CostAnalysis?.maxCallsPerNews)}</V>
          </li>
          <li className="flex justify-between">
            <span>Stage1 istek / haber</span>
            <V>
              {loading
                ? '…'
                : `${fmtInt(data?.stage1CostAnalysis?.stage1Requests)} / ${fmtInt(data?.stage1CostAnalysis?.newsCount)}`}
            </V>
          </li>
        </ul>
        <p className="mt-4 mb-2 text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">
          Generation reason
        </p>
        <ul className="space-y-1 text-sm">
          <li className="flex justify-between">
            <span>initial</span>
            <V>
              {loading
                ? '…'
                : `${fmtInt(data?.stage1CostAnalysis?.reasonCounts.initial)} · ${fmtPct(data?.stage1CostAnalysis?.reasonRates.initial)}`}
            </V>
          </li>
          <li className="flex justify-between">
            <span>continuation</span>
            <V>
              {loading
                ? '…'
                : `${fmtInt(data?.stage1CostAnalysis?.reasonCounts.continuation)} · ${fmtPct(data?.stage1CostAnalysis?.reasonRates.continuation)}`}
            </V>
          </li>
          <li className="flex justify-between">
            <span>quality_retry</span>
            <V>
              {loading
                ? '…'
                : `${fmtInt(data?.stage1CostAnalysis?.reasonCounts.quality_retry)} · ${fmtPct(data?.stage1CostAnalysis?.reasonRates.quality_retry)}`}
            </V>
          </li>
          <li className="flex justify-between">
            <span>provider_retry</span>
            <V>
              {loading
                ? '…'
                : `${fmtInt(data?.stage1CostAnalysis?.reasonCounts.provider_retry)} · ${fmtPct(data?.stage1CostAnalysis?.reasonRates.provider_retry)}`}
            </V>
          </li>
          <li className="flex justify-between">
            <span>pipeline_retry</span>
            <V>
              {loading
                ? '…'
                : `${fmtInt(data?.stage1CostAnalysis?.reasonCounts.pipeline_retry)} · ${fmtPct(data?.stage1CostAnalysis?.reasonRates.pipeline_retry)}`}
            </V>
          </li>
        </ul>
        <p className="mt-4 mb-2 text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">
          Continuation trigger
        </p>
        <ul className="space-y-1 text-sm">
          {(['body_too_short', 'incomplete_segment', 'title_incomplete', 'actual_truncation'] as const).map((key) => (
            <li key={key} className="flex justify-between">
              <span>{key}</span>
              <V>
                {loading ? '…' : fmtInt(data?.stage1CostAnalysis?.retryTriggers?.[key])}
              </V>
            </li>
          ))}
        </ul>
        <p className="mt-4 mb-2 text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">
          Quality retry trigger
        </p>
        <ul className="space-y-1 text-sm">
          {(['draft', 'publish_score_low', 'category_confidence_zero', 'body_short', 'incomplete_content'] as const).map(
            (key) => (
              <li key={key} className="flex justify-between">
                <span>{key}</span>
                <V>
                  {loading ? '…' : fmtInt(data?.stage1CostAnalysis?.retryTriggers?.[key])}
                </V>
              </li>
            )
          )}
        </ul>
        <p className="mt-4 mb-2 text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">
          Duplicate / retry token
        </p>
        <ul className="space-y-1 text-sm">
          <li className="flex justify-between">
            <span>Aynı inputHash extra çağrı (ham gruplama)</span>
            <V>
              {loading
                ? '…'
                : `${fmtInt(data?.stage1CostAnalysis?.duplicate.groups)} grup / +${fmtInt(data?.stage1CostAnalysis?.duplicate.extraCalls)} · ${fmtInt(data?.stage1CostAnalysis?.duplicate.extraTokens)} token`}
            </V>
          </li>
          <li className="flex justify-between">
            <span>Continuation extra token</span>
            <V>{loading ? '…' : fmtInt(data?.stage1CostAnalysis?.extraContinuationTokens)}</V>
          </li>
          <li className="flex justify-between">
            <span>Quality retry extra Stage1 token</span>
            <V>
              {loading ? '…' : fmtInt(data?.stage1CostAnalysis?.extraQualityRetryStage1Tokens)}
            </V>
          </li>
          <li className="flex justify-between">
            <span>Retry kaynaklı token payı</span>
            <V>{loading ? '…' : fmtPct(data?.stage1CostAnalysis?.retryTokenShare)}</V>
          </li>
          <li className="flex justify-between">
            <span>Quality retry extra Stage3 / Fact / Chief</span>
            <V>
              {loading
                ? '…'
                : `${fmtInt(data?.stage1CostAnalysis?.qualityRetryDownstream.extraStage3Calls)} / ${fmtInt(data?.stage1CostAnalysis?.qualityRetryDownstream.extraFactCheckerCalls)} / ${fmtInt(data?.stage1CostAnalysis?.qualityRetryDownstream.extraChiefEditorCalls)}`}
            </V>
          </li>
          <li className="flex justify-between">
            <span>Prompt source share</span>
            <V>{loading ? '…' : fmtPct(data?.stage1CostAnalysis?.promptParts.sourceShare)}</V>
          </li>
          <li className="flex justify-between">
            <span>Prompt instruction share</span>
            <V>{loading ? '…' : fmtPct(data?.stage1CostAnalysis?.promptParts.instructionShare)}</V>
          </li>
          <li className="flex justify-between">
            <span>Ort. system / source / instruction token</span>
            <V>
              {loading
                ? '…'
                : `${fmtNum(data?.stage1CostAnalysis?.promptParts.avgSystemTokens, 0)} / ${fmtNum(data?.stage1CostAnalysis?.promptParts.avgSourceTokens, 0)} / ${fmtNum(data?.stage1CostAnalysis?.promptParts.avgInstructionTokens, 0)}`}
            </V>
          </li>
        </ul>
        <p className="mt-4 mb-2 text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">
          DeepSeek vs shadow
        </p>
        <ul className="space-y-1 text-sm">
          <li className="flex justify-between">
            <span>Shadow istek / success</span>
            <V>
              {loading
                ? '…'
                : `${fmtInt(data?.stage1CostAnalysis?.shadow.requests)} · ${fmtPct(data?.stage1CostAnalysis?.shadow.successRate)}`}
            </V>
          </li>
          <li className="flex justify-between">
            <span>Prod vs shadow avg input</span>
            <V>
              {loading
                ? '…'
                : `${fmtNum(data?.stage1CostAnalysis?.productionVsShadow.productionAvgInput, 0)} / ${fmtNum(data?.stage1CostAnalysis?.productionVsShadow.shadowAvgInput, 0)}`}
            </V>
          </li>
          <li className="flex justify-between">
            <span>Prod vs shadow avg latency</span>
            <V>
              {loading
                ? '…'
                : `${fmtNum(data?.stage1CostAnalysis?.productionVsShadow.productionAvgLatencyMs, 0)} / ${fmtNum(data?.stage1CostAnalysis?.productionVsShadow.shadowAvgLatencyMs, 0)} ms`}
            </V>
          </li>
        </ul>
        <p className="mt-4 mb-2 text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">
          Projected savings (retry + cheaper input)
        </p>
        <ul className="space-y-1 text-sm">
          {(['p10', 'p25', 'p50', 'p100'] as const).map((key) => (
            <li key={key} className="flex justify-between">
              <span>{key === 'p100' ? '100%' : key.slice(1) + '%'}</span>
              <V>
                {loading
                  ? '…'
                  : `${fmtInt(data?.stage1CostAnalysis?.projectedSavings[key].tokens)} token · ${fmtUsd(data?.stage1CostAnalysis?.projectedSavings[key].usd)}`}
              </V>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Stage1 Retry Optimization Canary">
        <p className="mb-3 text-xs text-[rgb(var(--color-muted))]">
          Deterministik %10 cohort. Flag varsayılan kapalı. Optimized: kısa gövde tek başına continuation/quality retry değil; logical Stage1 cap=2. Prompt/metin kaydedilmez.
        </p>
        {!loading && !data ? (
          <Empty />
        ) : !data?.stage1RetryOptimizationCanary?.enabled && !loading ? (
          <p className="text-sm text-[rgb(var(--color-muted))]">Canary kapalı veya bu aralıkta cohort verisi yok.</p>
        ) : (
          <>
            <ul className="mb-4 space-y-1 text-sm">
              <li className="flex justify-between">
                <span>Çağrı / haber düşüş</span>
                <V>{loading ? '…' : fmtPct(data?.stage1RetryOptimizationCanary?.callDropPct)}</V>
              </li>
              <li className="flex justify-between">
                <span>Token / haber düşüş</span>
                <V>{loading ? '…' : fmtPct(data?.stage1RetryOptimizationCanary?.tokenDropPct)}</V>
              </li>
              <li className="flex justify-between">
                <span>Tahmini token tasarrufu</span>
                <V>{loading ? '…' : fmtInt(data?.stage1RetryOptimizationCanary?.estimatedTokensSaved)}</V>
              </li>
            </ul>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {(['control', 'optimized'] as const).map((cohort) => {
                const row = data?.stage1RetryOptimizationCanary?.[cohort]
                return (
                  <div key={cohort}>
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">
                      {cohort === 'control' ? 'Control' : 'Optimized'}
                    </p>
                    <ul className="space-y-1 text-sm">
                      <li className="flex justify-between">
                        <span>Haber</span>
                        <V>{loading ? '…' : fmtInt(row?.newsCount)}</V>
                      </li>
                      <li className="flex justify-between">
                        <span>Stage1 çağrı / haber</span>
                        <V>{loading ? '…' : fmtNum(row?.callsPerNews, 2)}</V>
                      </li>
                      <li className="flex justify-between">
                        <span>Stage1 token / haber</span>
                        <V>{loading ? '…' : fmtNum(row?.tokensPerNews, 0)}</V>
                      </li>
                      <li className="flex justify-between">
                        <span>Ort. kelime</span>
                        <V>{loading ? '…' : fmtNum(row?.avgWordCount, 0)}</V>
                      </li>
                      <li className="flex justify-between">
                        <span>Continuation rate</span>
                        <V>{loading ? '…' : fmtPct(row?.continuationRate)}</V>
                      </li>
                      <li className="flex justify-between">
                        <span>Quality retry rate</span>
                        <V>{loading ? '…' : fmtPct(row?.qualityRetryRate)}</V>
                      </li>
                      <li className="flex justify-between">
                        <span>Max Stage1 / haber</span>
                        <V>{loading ? '…' : fmtInt(row?.maxCallsPerNews)}</V>
                      </li>
                      <li className="flex justify-between">
                        <span>Draft / publish</span>
                        <V>
                          {loading ? '…' : `${fmtPct(row?.draftRate)} / ${fmtPct(row?.publishRate)}`}
                        </V>
                      </li>
                      <li className="flex justify-between">
                        <span>publishScore</span>
                        <V>{loading ? '…' : fmtNum(row?.avgPublishScore, 1)}</V>
                      </li>
                      <li className="flex justify-between">
                        <span>Kategori güveni</span>
                        <V>{loading ? '…' : fmtNum(row?.avgCategoryConfidence, 1)}</V>
                      </li>
                      <li className="flex justify-between">
                        <span>Incomplete / truncation</span>
                        <V>
                          {loading ? '…' : `${fmtPct(row?.incompleteContentRate)} / ${fmtPct(row?.actualTruncationRate)}`}
                        </V>
                      </li>
                      <li className="flex justify-between">
                        <span>Stage3 çağrı / haber</span>
                        <V>{loading ? '…' : fmtNum(row?.stage3CallsPerNews, 2)}</V>
                      </li>
                    </ul>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </Section>

      <Table
        title="Repeated Input Calls"
        headers={['inputHash', 'Operation', 'Calls']}
        rows={(data?.repeatedInputs ?? []).map((r) => [r.inputHash.slice(0, 16) + '…', r.operation, fmtInt(r.calls)])}
      />
        </div>
      </details>
    </AdminOsPageShell>
    </LoadStateContext.Provider>
  )
}

type ValueKind = 'measured' | 'estimate' | 'failure' | 'missing'

const KIND_META: Record<ValueKind, { label: string; badge: string; text: string }> = {
  measured: {
    label: 'Ölçülen',
    badge: 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text))]',
    text: 'Telemetriden gerçek istek ve token sayısı',
  },
  estimate: {
    label: 'Tahmini',
    badge: 'border-dashed border-violet-500/50 bg-violet-500/10 text-violet-700 dark:text-violet-300',
    text: 'Fiyat tablosuyla hesaplanır — fatura değildir (≈)',
  },
  failure: {
    label: 'Başarısız',
    badge: 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300',
    text: 'Hata veren ya da yeniden denenen çağrı',
  },
  missing: {
    label: 'Veri yok',
    badge: 'border-dashed border-[rgb(var(--color-border))] bg-transparent text-[rgb(var(--color-muted))]',
    text: '«—» ölçülmedi demektir, 0 değildir',
  },
}

function KindBadge({ kind }: { kind: ValueKind }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center rounded border px-1.5 py-px text-[10px] font-bold uppercase tracking-wide', KIND_META[kind].badge)}>
      {KIND_META[kind].label}
    </span>
  )
}

function ValueLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-4 py-2.5">
      <span className="text-[11px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">Değer türleri</span>
      {(['measured', 'estimate', 'failure', 'missing'] as const).map((k) => (
        <span key={k} className="flex min-w-0 items-center gap-2 text-[11.5px] text-[rgb(var(--color-muted))]">
          <KindBadge kind={k} />
          <span>{KIND_META[k].text}</span>
        </span>
      ))}
    </div>
  )
}

const isMissing = (v: string) => v === '—' || v === '–'

/** Liste satırı değeri: «—» ölçülmedi olarak sönük gösterilir (0 sanılmasın). */
function V({ children }: { children: React.ReactNode }) {
  const failed = useContext(LoadStateContext) === 'error'
  if (typeof children === 'string' && isMissing(children)) {
    return (
      <span className="tabular-nums text-[rgb(var(--color-muted))]" title={failed ? 'Okunamadı — değer bilinmiyor' : 'Ölçülmedi — veri yok'}>
        — <span className="text-[10px] uppercase tracking-wide">{failed ? 'okunamadı' : 'ölçülmedi'}</span>
      </span>
    )
  }
  return <span className="tabular-nums">{children}</span>
}

function Metric({
  label,
  value,
  hint,
  kind = 'measured',
  big = false,
}: {
  label: string
  value: string
  hint?: string
  kind?: ValueKind
  big?: boolean
}) {
  const failed = useContext(LoadStateContext) === 'error'
  const missing = isMissing(value)
  const shown = missing ? '—' : kind === 'estimate' && value !== '…' ? `≈ ${value}` : value
  return (
    <div className="min-w-0">
      <p className="line-clamp-2 text-[11px] font-semibold uppercase leading-tight tracking-wide text-[rgb(var(--color-muted))]">{label}</p>
      <p
        className={cn(
          'mt-0.5 font-bold tabular-nums leading-tight',
          big ? 'text-2xl' : 'text-base',
          missing
            ? 'text-[rgb(var(--color-muted))]'
            : kind === 'estimate'
              ? 'text-violet-700 dark:text-violet-300'
              : kind === 'failure'
                ? 'text-red-600 dark:text-red-400'
                : 'text-[rgb(var(--color-text))]'
        )}
      >
        {shown}
        {missing ? <span className="ml-1.5 align-middle text-[10px] font-semibold uppercase tracking-wide">{failed ? 'okunamadı' : 'ölçülmedi'}</span> : null}
      </p>
      {hint ? <p className="mt-0.5 text-[11px] leading-snug text-[rgb(var(--color-muted))]">{hint}</p> : null}
    </div>
  )
}

function Panel({
  kind,
  title,
  note,
  className,
  children,
}: {
  kind: ValueKind
  title: string
  note?: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <section
      className={cn(
        'min-w-0 rounded-2xl border bg-[rgb(var(--color-card))] p-4',
        kind === 'estimate' && 'border-dashed border-violet-500/40',
        kind === 'failure' && 'border-red-500/30',
        (kind === 'measured' || kind === 'missing') && 'border-[rgb(var(--color-border))]',
        className
      )}
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-[rgb(var(--color-text))]">{title}</h2>
          {note ? <p className="mt-0.5 text-[11.5px] text-[rgb(var(--color-muted))]">{note}</p> : null}
        </div>
        <KindBadge kind={kind} />
      </div>
      {children}
    </section>
  )
}

function Section({ title, kind, children }: { title: string; kind?: ValueKind; children: React.ReactNode }) {
  return (
    <section
      className={cn(
        'min-w-0 rounded-2xl border bg-[rgb(var(--color-card))] p-4',
        kind === 'estimate' ? 'border-dashed border-violet-500/40' : 'border-[rgb(var(--color-border))]'
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {kind ? <KindBadge kind={kind} /> : null}
      </div>
      {children}
    </section>
  )
}

/** Boş liste: yalnız veri okunduysa «telemetry yok» denir; okunurken ve okunamadığında öyle denmez. */
function Empty() {
  const state = useContext(LoadStateContext)
  if (state === 'loading') {
    return (
      <p role="status" className="rounded-lg border border-dashed border-[rgb(var(--color-border))] px-3 py-2.5 text-sm text-[rgb(var(--color-muted))]">
        Okunuyor…
      </p>
    )
  }
  if (state === 'error') {
    return (
      <p className="rounded-lg border border-dashed border-red-500/40 px-3 py-2.5 text-sm text-red-700 dark:text-red-300">
        Okunamadı — liste boş değil, bilinmiyor. Sayfanın başındaki «Yeniden dene» ile tekrar deneyin.
      </p>
    )
  }
  return (
    <p className="flex items-center gap-2 rounded-lg border border-dashed border-[rgb(var(--color-border))] px-3 py-2.5 text-sm text-[rgb(var(--color-muted))]">
      <KindBadge kind="missing" /> Bu aralıkta henüz telemetry yok.
    </p>
  )
}

function Table({
  id,
  kind,
  title,
  headers,
  rows,
}: {
  id?: string
  kind?: ValueKind
  title: string
  headers: string[]
  rows: string[][]
}) {
  return (
    <section id={id} className="scroll-mt-4 overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
      <div className="flex items-center justify-between gap-3 border-b border-[rgb(var(--color-border))] px-4 py-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {kind ? <KindBadge kind={kind} /> : null}
      </div>
      {rows.length === 0 ? (
        <div className="px-4 py-6">
          <Empty />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] text-[11px] uppercase text-[rgb(var(--color-muted))]">
                {headers.map((h) => (
                  <th key={h} className="whitespace-nowrap px-4 py-2.5">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgb(var(--color-border))]">
              {rows.map((row, i) => (
                <tr key={`${title}-${i}`}>
                  {row.map((cell, j) => (
                    <td
                      key={j}
                      title={isMissing(cell) ? 'Ölçülmedi — veri yok' : undefined}
                      className={cn('px-4 py-2.5', j > 0 && 'tabular-nums', isMissing(cell) && 'text-[rgb(var(--color-muted))]')}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
