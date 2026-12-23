'use client'

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  AdminOsEmptyState,
  AdminOsErrorState,
  AdminOsPageShell,
} from '@/components/admin/os/AdminOsPageShell'
import { auth } from '@/lib/firebase/auth'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { Loader2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { cn } from '@/lib/utils'
import type { AgentTask, AgentTaskStatus } from '@/types/newsroomOs'

async function authHeaders(): Promise<Record<string, string>> {
  const token = (await auth.currentUser?.getIdToken()) ?? ''
  return token ? { Authorization: `Bearer ${token}` } : {}
}

type Counts = { pending: number; processing: number; needsHuman: number; failed: number; completed: number }

/** Sayfanın bildiği durumlar — ?status= yalnız bunlardan biri olabilir. */
const STATUS_LABEL: Record<AgentTaskStatus, string> = {
  PENDING: 'Bekleyen',
  PROCESSING: 'İşleniyor',
  NEEDS_HUMAN: 'İnsan bekliyor',
  FAILED: 'Başarısız',
  COMPLETED: 'Tamamlanan',
  RETRYING: 'Yeniden deneniyor',
}
const parseStatus = (raw: string | null): AgentTaskStatus | null =>
  raw && Object.prototype.hasOwnProperty.call(STATUS_LABEL, raw) ? (raw as AgentTaskStatus) : null

/** Özet kartları: her biri aynı durumdaki görevleri süzer. */
const CARDS: Array<{ status: AgentTaskStatus; key: keyof Counts; tone?: 'ok' | 'warn' }> = [
  { status: 'PENDING', key: 'pending', tone: 'warn' },
  { status: 'PROCESSING', key: 'processing' },
  { status: 'NEEDS_HUMAN', key: 'needsHuman', tone: 'warn' },
  { status: 'FAILED', key: 'failed' },
  { status: 'COMPLETED', key: 'completed', tone: 'ok' },
]

/** Haber kimliği bu kalıba uyuyorsa düzenleme sayfasına bağlanır; uymuyorsa düz metin kalır. */
const NEWS_ID_RE = /^[A-Za-z0-9_-]{6,128}$/

type SampleKind = 'FACT_CHECK' | 'SOCIAL_GENERATE'

export default function AiTasksPage() {
  // useSearchParams için Suspense sınırı gerekir.
  return (
    <Suspense fallback={null}>
      <AiTasksInner />
    </Suspense>
  )
}

function AiTasksInner() {
  const { can, isSuperAdmin } = useCmsAuth()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [tasks, setTasks] = useState<AgentTask[]>([])
  /** null = sayılar okunmadı («0» değil «—» gösterilir) */
  const [counts, setCounts] = useState<Counts | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  /** İki adımlı onay: hangi örnek görev için «emin misiniz» soruluyor */
  const [sampleAsk, setSampleAsk] = useState<SampleKind | null>(null)

  // Örnek görev düğmeleri gerçek kayıt yazar: yalnız süper yönetici ya da sistem ayarı yetkisi olan görür.
  const canDevTools = isSuperAdmin || can('system:settings')

  // Durum filtresi adres çubuğunda tutulur (?status=FAILED); yalnız yüklenen görevleri süzer.
  const urlStatus = parseStatus(searchParams.get('status'))
  const [status, setStatus] = useState<AgentTaskStatus | null>(urlStatus)
  useEffect(() => {
    setStatus(urlStatus)
  }, [urlStatus])
  const applyStatus = (next: AgentTaskStatus | null) => {
    setStatus(next)
    const params = new URLSearchParams(searchParams.toString())
    if (next) params.set('status', next)
    else params.delete('status')
    const qs = params.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const headers = await authHeaders()
      const res = await fetch('/api/admin/agent-tasks', { headers })
      const data = (await res.json()) as {
        tasks?: AgentTask[]
        counts?: Counts
        error?: string
      }
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      setTasks(data.tasks ?? [])
      setCounts(data.counts ?? null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Yüklenemedi')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const createSampleTask = async (kind: SampleKind) => {
    if (!canDevTools) {
      toast.error('Yetkiniz yok')
      return
    }
    if (!can('agents:delegate') && !can('agents:manage') && !can('ai:use')) {
      toast.error('Yetkiniz yok')
      return
    }
    setCreating(true)
    try {
      const headers = await authHeaders()
      const payload =
        kind === 'FACT_CHECK'
          ? {
              type: 'FACT_CHECK' as const,
              assignedAgentId: 'agent-fact-check',
              priority: 'high' as const,
              input: {
                note: 'Manuel test görevi — haber iddiasını doğrula',
                claims: ['Örnek iddia: olay tarihi doğrulanacak'],
              },
            }
          : {
              type: 'SOCIAL_GENERATE' as const,
              assignedAgentId: 'agent-smm-canakkale',
              priority: 'normal' as const,
              input: {
                citySlug: 'canakkale',
                platforms: ['instagram', 'facebook', 'x'],
                note: 'Örnek SOCIAL_GENERATE — caption/hashtag üret (insan onayı sonrası publish)',
                playbook: 'SOCIAL_GENERATE',
              },
            }
      const res = await fetch('/api/admin/agent-tasks', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Oluşturulamadı')
      toast.success(kind === 'FACT_CHECK' ? 'Fact Check görevi oluşturuldu' : 'SMM generate görevi oluşturuldu')
      await load()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Hata')
    } finally {
      setCreating(false)
    }
  }

  const markNeedsHuman = async (taskId: string) => {
    const headers = await authHeaders()
    const res = await fetch('/api/admin/agent-tasks', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update-status', taskId, status: 'NEEDS_HUMAN' }),
    })
    if (!res.ok) {
      toast.error('Güncellenemedi')
      return
    }
    toast.success('İnsana yönlendirildi')
    await load()
  }

  // Sayı yalnız okunmuş veriden gösterilir: yüklenirken ve okunamadığında «—».
  const ready = !loading && !error
  const shown = useMemo(() => (status ? tasks.filter((t) => t.status === status) : tasks), [tasks, status])

  return (
    <AdminOsPageShell title="AI Görevler" subtitle="Ajanlar arası task bus — audit log’lu">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6" role="group" aria-label="Duruma göre filtrele">
        {CARDS.map((card) => {
          const active = status === card.status
          return (
            <button
              key={card.status}
              type="button"
              aria-pressed={active}
              title={active ? 'Filtreyi kaldır' : `Yalnız «${STATUS_LABEL[card.status]}» görevleri göster`}
              onClick={() => applyStatus(active ? null : card.status)}
              className={cn(
                'rounded-2xl border bg-[rgb(var(--color-card))] px-4 py-3 text-left hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-brand))]',
                active ? 'border-[rgb(var(--color-brand))] ring-1 ring-[rgb(var(--color-brand))]' : 'border-[rgb(var(--color-border))]'
              )}
            >
              <p className="text-[11px] font-medium uppercase tracking-wide text-[rgb(var(--color-muted))]">{STATUS_LABEL[card.status]}</p>
              <p
                className={cn(
                  'mt-1 text-xl font-bold tabular-nums text-[rgb(var(--color-text))]',
                  card.tone === 'ok' && 'text-emerald-600',
                  card.tone === 'warn' && 'text-amber-600'
                )}
              >
                {ready && counts ? String(counts[card.key]) : '—'}
              </p>
            </button>
          )
        })}
      </div>

      {status ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-4 py-2.5 text-sm" role="status">
          <span className="flex-1">
            Filtre: <strong>{STATUS_LABEL[status]}</strong>
            {ready ? ` · ${shown.length} görev (yüklenen ${tasks.length} görev içinde)` : ''}
          </span>
          <button
            type="button"
            onClick={() => applyStatus(null)}
            className="rounded-lg border border-[rgb(var(--color-border))] px-3 py-1.5 text-xs font-semibold"
          >
            Filtreyi kaldır
          </button>
        </div>
      ) : null}

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-[rgb(var(--color-muted))]" />
        </div>
      ) : error ? (
        <AdminOsErrorState description={error} onRetry={() => void load()} />
      ) : tasks.length === 0 ? (
        <AdminOsEmptyState
          title="Açık görev yok"
          description="Pipeline aşamaları görev ürettikçe burada listelenir."
        />
      ) : shown.length === 0 ? (
        <p className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-4 py-8 text-center text-sm text-[rgb(var(--color-muted))]">
          Yüklenen görevler içinde bu durumda görev yok.
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[rgb(var(--color-border))]">
          <table className="w-full text-left text-sm">
            <thead className="bg-[rgb(var(--color-surface))] text-[11px] uppercase tracking-wide text-[rgb(var(--color-muted))]">
              <tr>
                <th className="px-4 py-3">Tip</th>
                <th className="px-4 py-3">Atanan</th>
                <th className="px-4 py-3">Öncelik</th>
                <th className="px-4 py-3">Durum</th>
                <th className="px-4 py-3">Haber</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgb(var(--color-border))]">
              {shown.map((t) => (
                <tr key={t.id} className="hover:bg-[rgb(var(--color-surface))]">
                  <td className="px-4 py-3 font-semibold text-[rgb(var(--color-text))]">{t.type}</td>
                  <td className="px-4 py-3 text-[rgb(var(--color-text))]">{t.assignedAgentId ?? t.assignedHumanId ?? '—'}</td>
                  <td className="px-4 py-3 text-[rgb(var(--color-muted))]">{t.priority}</td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase',
                        t.status === 'COMPLETED' && 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
                        t.status === 'FAILED' && 'bg-red-500/15 text-red-700 dark:text-red-300',
                        t.status === 'NEEDS_HUMAN' && 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
                        t.status === 'PENDING' && 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
                        t.status === 'PROCESSING' && 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                      )}
                    >
                      {t.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[rgb(var(--color-muted))]">
                    {t.newsId && NEWS_ID_RE.test(t.newsId) ? (
                      <Link
                        href={`/admin/news/${t.newsId}/edit`}
                        title="Haberi düzenleme sayfasında aç"
                        className="font-medium text-[rgb(var(--color-brand))] hover:underline"
                      >
                        {t.newsId}
                      </Link>
                    ) : (
                      (t.newsId ?? '—')
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {t.status === 'PENDING' || t.status === 'PROCESSING' ? (
                      <button
                        type="button"
                        onClick={() => void markNeedsHuman(t.id)}
                        className="text-xs font-semibold text-[rgb(var(--color-brand))] hover:underline"
                      >
                        İnsana ver
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Örnek görev düğmeleri sayfa başından ayrıldı: yetkiyle sınırlı, iki adımlı, açıkça etiketli. */}
      {canDevTools ? (
        <section aria-labelledby="dev-tools-title" data-danger-zone className="mt-6 rounded-2xl border border-amber-500/40 bg-amber-500/[0.06] p-4">
          <h3 id="dev-tools-title" className="text-sm font-bold">Geliştirici araçları</h3>
          <p className="mt-1 max-w-3xl text-[13px] leading-5 text-[rgb(var(--color-muted))]">
            Sınama için hazır örnek içerikle görev oluşturur. Bu düğmeler gerçek görev kaydı yazar; günlük işte kullanılmaz.
          </p>
          {!sampleAsk ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={creating}
                onClick={() => setSampleAsk('FACT_CHECK')}
                className="rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-2 text-xs font-semibold disabled:opacity-50"
              >
                {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : '+ Fact Check…'}
              </button>
              <button
                type="button"
                disabled={creating}
                onClick={() => setSampleAsk('SOCIAL_GENERATE')}
                className="rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-2 text-xs font-semibold disabled:opacity-50"
              >
                + SMM Generate…
              </button>
            </div>
          ) : (
            <div role="group" aria-label="Örnek görev oluşturma onayı" className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-[13px] font-semibold">
                Emin misiniz? Bu, gerçek bir görev oluşturur ({sampleAsk === 'FACT_CHECK' ? 'Fact Check' : 'SMM Generate'}).
              </span>
              <button
                type="button"
                disabled={creating}
                onClick={() => {
                  const kind = sampleAsk
                  setSampleAsk(null)
                  void createSampleTask(kind)
                }}
                className="rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                Evet, oluştur
              </button>
              <button
                type="button"
                onClick={() => setSampleAsk(null)}
                className="rounded-lg border border-[rgb(var(--color-border))] px-3 py-2 text-xs font-semibold"
              >
                Vazgeç
              </button>
            </div>
          )}
        </section>
      ) : null}
    </AdminOsPageShell>
  )
}
