'use client'

import Link from 'next/link'
import { MaintenanceZone } from '@/components/admin/os/MaintenanceZone'
import { AdminOsErrorState } from '@/components/admin/os/AdminOsPageShell'
import { useEffect, useState, useCallback, useRef } from 'react'
import { CMSHeader } from '@/components/admin/CMSHeader'
import { auth } from '@/lib/firebase/auth'
import { useAuth } from '@/hooks/useAuth'
import {
  Bot, Cpu, Zap, BrainCircuit, CheckCircle2, XCircle,
  Clock, AlertTriangle, RefreshCw, RotateCcw,
  Activity, FileText, Layers, TrendingUp, Loader2,
  ChevronRight, Circle, Square, BarChart2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatDistanceToNow } from 'date-fns'
import { tr } from 'date-fns/locale'
import toast from 'react-hot-toast'

// ── Types ─────────────────────────────────────────────────────────────────────
interface AgentStatus {
  id: string; name: string; role: string
  configured: boolean; ok: boolean; latencyMs: number; error?: string
}
interface QueueStats { pending: number; processing: number; done: number; failed: number; rejected: number }
interface StatusData { timestamp: number; agents: Record<string, AgentStatus>; queue: QueueStats }

interface QueueItem {
  id: string; status: string; priority: number
  originalTitle: string; sourceLabel: string
  createdAt: number; updatedAt: number
  retryCount: number; finalNewsId?: string
  geminiQuality?: number; gptDecision?: string; gptScore?: number
  errorLog?: string[]
}

interface LogEntry {
  id: string; level: string; agent: string
  message: string; timestamp: number; durationMs?: number
}

type TabId = 'overview' | 'queue' | 'logs' | 'pipeline'

// ── Helpers ───────────────────────────────────────────────────────────────────
const AGENT_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  gemini: BrainCircuit,
  deepseek: Cpu,
}

const AGENT_COLORS: Record<string, string> = {
  gemini: 'text-[rgb(var(--color-text))]',
  deepseek: 'text-[rgb(var(--color-text))]',
}

const STATUS_COLORS: Record<string, string> = {
  pending: 'bg-amber-500/20 text-amber-300',
  processing: 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text))]',
  done: 'bg-emerald-500/20 text-emerald-300',
  failed: 'bg-red-500/20 text-red-300',
  rejected: 'bg-slate-500/20 text-slate-400',
  approved: 'bg-emerald-500/20 text-emerald-300',
  needs_revision: 'bg-amber-500/20 text-amber-300',
}

const LOG_COLORS: Record<string, string> = {
  info: 'text-[rgb(var(--color-text))]',
  warn: 'text-amber-400',
  error: 'text-red-400',
  debug: 'text-slate-500',
}

async function getAuthHeader(): Promise<Record<string, string>> {
  const token = (await auth.currentUser?.getIdToken()) ?? ''
  return token ? { Authorization: `Bearer ${token}` } : {}
}

// ── Page ───────────────────────────────────────────────────────────────────────
export default function NewsroomPage() {
  const { user } = useAuth()
  const [tab, setTab] = useState<TabId>('overview')
  const [status, setStatus] = useState<StatusData | null>(null)
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [queueFilter, setQueueFilter] = useState<string>('all')
  const [logFilter, setLogFilter] = useState<string>('all')
  const [loading, setLoading] = useState({ status: true, queue: false, logs: false })
  const [running, setRunning] = useState(false)
  const [failed, setFailed] = useState({ status: false, queue: false, logs: false })
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // ── Fetch status ────────────────────────────────────────────────────────────
  const fetchStatus = useCallback(async () => {
    try {
      const headers = await getAuthHeader()
      const res = await fetch('/api/ai/status', { headers })
      if (!res.ok) throw new Error('status')
      setStatus(await res.json() as StatusData)
      setFailed(p => ({ ...p, status: false }))
    } catch { setFailed(p => ({ ...p, status: true })) }
    finally { setLoading(p => ({ ...p, status: false })) }
  }, [])

  // ── Fetch queue ─────────────────────────────────────────────────────────────
  const fetchQueue = useCallback(async (statusFilter?: string) => {
    setLoading(p => ({ ...p, queue: true }))
    try {
      const headers = await getAuthHeader()
      const qs = statusFilter && statusFilter !== 'all' ? `?status=${statusFilter}` : ''
      const res = await fetch(`/api/ai/queue${qs}`, { headers })
      if (!res.ok) throw new Error('queue')
      const data = await res.json() as { items: QueueItem[] }
      setQueue(data.items)
      setFailed(p => ({ ...p, queue: false }))
    } catch { setFailed(p => ({ ...p, queue: true })) }
    finally { setLoading(p => ({ ...p, queue: false })) }
  }, [])

  // ── Fetch logs ──────────────────────────────────────────────────────────────
  const fetchLogs = useCallback(async (level?: string) => {
    setLoading(p => ({ ...p, logs: true }))
    try {
      const headers = await getAuthHeader()
      const qs = level && level !== 'all' ? `?level=${level}` : ''
      const res = await fetch(`/api/ai/logs${qs}`, { headers })
      if (!res.ok) throw new Error('logs')
      const data = await res.json() as { logs: LogEntry[] }
      setLogs(data.logs)
      setFailed(p => ({ ...p, logs: false }))
    } catch { setFailed(p => ({ ...p, logs: true })) }
    finally { setLoading(p => ({ ...p, logs: false })) }
  }, [])

  // ── Auto-refresh status every 30s ───────────────────────────────────────────
  useEffect(() => {
        if (typeof document !== 'undefined' && document.hidden) return
        void fetchStatus()
        intervalRef.current = setInterval(() => { if (!document.hidden) void fetchStatus() }, 300_000)
    return () => { if (intervalRef.current) clearInterval(intervalRef.current) }
  }, [fetchStatus])

  // ── Fetch on tab change ─────────────────────────────────────────────────────
  useEffect(() => {
    if (tab === 'queue') void fetchQueue(queueFilter)
    if (tab === 'logs') void fetchLogs(logFilter)
  }, [tab, fetchQueue, fetchLogs, queueFilter, logFilter])

  // ── Run pipeline ────────────────────────────────────────────────────────────
  const runPipeline = async () => {
    if (running) return
    setRunning(true)
    try {
      const headers = await getAuthHeader()
      const res = await fetch('/api/ai/pipeline', { method: 'POST', headers })
      const data = await res.json() as { processed?: number; published?: number; rejected?: number; failed?: number }
      if (res.ok) {
        toast.success(`Pipeline tamamlandı — ${data.processed ?? 0} işlendi, ${data.published ?? 0} yayınlandı`)
        await fetchStatus()
        if (tab === 'queue') await fetchQueue(queueFilter)
      } else {
        toast.error('Pipeline hatası')
      }
    } catch { toast.error('Pipeline çalıştırılamadı') }
    finally { setRunning(false) }
  }

  // ── Retry queue item ────────────────────────────────────────────────────────
  const retryItem = async (id: string) => {
    try {
      const headers = await getAuthHeader()
      await fetch('/api/ai/queue', {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action: 'retry' }),
      })
      toast.success('Tekrar kuyruğa eklendi')
      await fetchQueue(queueFilter)
    } catch { toast.error('Hata') }
  }

  // ── Computed stats ──────────────────────────────────────────────────────────
  const agents = status ? Object.values(status.agents) : []
  const onlineCount = agents.filter(a => a.ok).length
  // Okunamadıysa sayı yerine «—» (0 yanlış bilgi olur).
  const q = status?.queue ?? { pending: '—', processing: '—', done: '—', failed: '—', rejected: '—' }

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <div>
      <CMSHeader title="AI Haber Hattı" />

      <div className="mx-auto max-w-7xl space-y-5 px-4 py-5 lg:px-8">

        {/* ── Top stats ──────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {[
            { label: 'AI Agent', value: status ? `${onlineCount}/${Math.max(agents.length, 1)}` : '—', icon: Bot, color: 'text-blue-400' },
            { label: 'Kuyrukta', value: q.pending, icon: Clock, color: 'text-amber-400' },
            { label: 'İşleniyor', value: q.processing, icon: Activity, color: 'text-blue-400' },
            { label: 'Yayınlandı', value: q.done, icon: CheckCircle2, color: 'text-emerald-400' },
            { label: 'Başarısız', value: q.failed, icon: XCircle, color: 'text-red-400' },
            { label: 'Reddedildi', value: q.rejected, icon: AlertTriangle, color: 'text-slate-400' },
          ].map(s => {
            const Icon = s.icon
            return (
              <div key={s.label} className="rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-[rgb(var(--color-muted))]">{s.label}</p>
                  <Icon className={cn('h-3.5 w-3.5', s.color)} />
                </div>
                <p className={cn('mt-1 text-2xl font-bold', s.color)}>{s.value}</p>
              </div>
            )
          })}
        </div>

        {/* ── Tabs ───────────────────────────────────────────────────────── */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(['overview', 'queue', 'logs', 'pipeline'] as TabId[]).map(t => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={cn(
                  'whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold capitalize transition-colors',
                  tab === t
                    ? 'bg-[rgb(var(--color-brand))] text-white'
                    : 'bg-white/10 text-[rgb(var(--color-muted))] hover:bg-white/15 hover:text-white'
                )}
              >
                {t === 'overview' ? 'Genel Bakış' : t === 'queue' ? 'Kuyruk' : t === 'logs' ? 'Kayıtlar' : 'Pipeline'}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => { void fetchStatus(); if (tab === 'queue') void fetchQueue(queueFilter); if (tab === 'logs') void fetchLogs(logFilter) }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/15"
            >
              <RefreshCw className="h-3 w-3" />
              Yenile
            </button>
          </div>
        </div>

        {/* ── Overview Tab ─────────────────────────────────────────────── */}
        {failed.status && tab === 'overview' ? <AdminOsErrorState title="AI durumu okunamadı" description="Kayıtlar silinmedi; bağlantı ya da yetki sorunu olabilir." onRetry={() => void fetchStatus()} /> : null}
        {tab === 'overview' && !failed.status && (
          <div className="space-y-4">
            {/* Agent cards */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(loading.status ? [
                { id: 'deepseek', name: 'DeepSeek', role: 'Birincil editör (topla + yaz + QA)', configured: false, ok: false, latencyMs: 0 },
              ] : agents.filter(a => a.id === 'deepseek')).map(agent => {
                const Icon = AGENT_ICONS[agent.id] ?? Bot
                return (
                  <div key={agent.id} className={cn(
                    'rounded-xl border p-4 transition-all',
                    agent.ok ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-white/10 bg-white/5'
                  )}>
                    <div className="flex items-start justify-between">
                      <div className={cn('flex h-9 w-9 items-center justify-center rounded-lg bg-white/10', AGENT_COLORS[agent.id])}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className={cn('flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold',
                        agent.ok ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'
                      )}>
                        <Circle className={cn('h-1.5 w-1.5 fill-current', agent.ok ? 'text-emerald-400' : 'text-red-400')} />
                        {agent.ok ? 'Online' : 'Offline'}
                      </span>
                    </div>
                    <div className="mt-3">
                      <p className="text-sm font-bold text-[rgb(var(--color-text))]">{agent.name}</p>
                      <p className="text-[11px] text-[rgb(var(--color-muted))]">{agent.role || 'Birincil haber motoru'}</p>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-[10px] text-[rgb(var(--color-muted))]">
                      <span>{agent.configured ? '✓ Yapılandırıldı' : '✗ API Key eksik'}</span>
                      {agent.latencyMs > 0 && <span>{agent.latencyMs}ms</span>}
                    </div>
                    {agent.error && (
                      <p className="mt-1 truncate text-[10px] text-red-400">{agent.error}</p>
                    )}
                  </div>
                )
              })}
              <div className="rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4 opacity-80">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-[rgb(var(--color-text))]">
                  <Bot className="h-5 w-5" />
                </div>
                <div className="mt-3">
                  <p className="text-sm font-bold text-[rgb(var(--color-text))]">Gemini</p>
                  <p className="text-[11px] text-[rgb(var(--color-muted))]">
                    Opsiyonel — varsayılan kapalı (maliyet). Yalnızca LIVE_RESEARCH / vision bayrakları açıkken.
                  </p>
                </div>
                <p className="mt-3 text-[10px] text-amber-400/90">Yedek / araştırma · birincil değil</p>
              </div>
            </div>

            {/* Pipeline flow diagram — matches live DeepSeek-first architecture */}
            <div className="rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-5">
              <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-[rgb(var(--color-muted))]">Pipeline Akışı</p>
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { label: 'Kaynak RSS', sub: 'Ingest', color: 'bg-slate-700' },
                  { label: 'DeepSeek', sub: 'Topla + Yaz', color: 'bg-purple-900/50 border-purple-500/40' },
                  { label: 'DeepSeek QA', sub: 'Kalite / kategori', color: 'bg-violet-900/50 border-violet-500/40' },
                  { label: 'Firestore', sub: 'Taslak / Yayın', color: 'bg-orange-900/50 border-orange-500/40' },
                  { label: 'Sosyal Medya', sub: 'FB / IG', color: 'bg-pink-900/50 border-pink-500/40' },
                ].map((step, i, arr) => (
                  <div key={step.label} className="flex items-center gap-2">
                    <div className={cn('rounded-lg border border-white/10 px-3 py-2 text-center text-xs', step.color)}>
                      <p className="font-bold text-[rgb(var(--color-text))]">{step.label}</p>
                      {step.sub && <p className="text-[10px] text-[rgb(var(--color-muted))]">{step.sub}</p>}
                    </div>
                    {i < arr.length - 1 && <ChevronRight className="h-3 w-3 text-[rgb(var(--color-muted))]" />}
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[11px] text-[rgb(var(--color-muted))]">
                Eski dizilim (Gemini birincil → DeepSeek yedek) artık geçerli değil. Gemini yalnızca bayrakla açılan
                araştırma/görsel yollarında kullanılır.
              </p>
            </div>

            {/* Queue chart */}
            <div className="rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-5">
              <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-[rgb(var(--color-muted))]">Kuyruk Durumu</p>
              <div className="grid grid-cols-5 gap-3 text-center">
                {[
                  { label: 'Bekliyor', value: q.pending, color: 'text-amber-400' },
                  { label: 'İşleniyor', value: q.processing, color: 'text-blue-400' },
                  { label: 'Tamamlandı', value: q.done, color: 'text-emerald-400' },
                  { label: 'Başarısız', value: q.failed, color: 'text-red-400' },
                  { label: 'Reddedildi', value: q.rejected, color: 'text-slate-400' },
                ].map(s => (
                  <div key={s.label}>
                    <p className={cn('text-3xl font-bold', s.color)}>{s.value}</p>
                    <p className="mt-0.5 text-[10px] text-[rgb(var(--color-muted))]">{s.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── Queue Tab ─────────────────────────────────────────────────── */}
        {tab === 'queue' && (
          <div className="space-y-3">
            {/* Filter */}
            <div className="flex gap-2">
              {['all', 'pending', 'processing', 'done', 'failed', 'rejected'].map(f => (
                <button key={f} onClick={() => { setQueueFilter(f); void fetchQueue(f) }}
                  className={cn('rounded-full px-3 py-1 text-xs font-semibold',
                    queueFilter === f ? 'bg-[rgb(var(--color-brand))] text-white' : 'bg-white/10 text-[rgb(var(--color-muted))] hover:bg-white/15'
                  )}>
                  {f === 'all' ? 'Tümü' : f === 'pending' ? 'Bekliyor' : f === 'processing' ? 'İşleniyor' :
                    f === 'done' ? 'Tamamlandı' : f === 'failed' ? 'Başarısız' : 'Reddedildi'}
                </button>
              ))}
            </div>

            {loading.queue ? (
              <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-[rgb(var(--color-muted))]" /></div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-[rgb(var(--color-border))]">
                <table className="w-full text-sm">
                  <thead className="border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))]">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-[rgb(var(--color-muted))]">Haber</th>
                      <th className="hidden px-4 py-3 text-left text-xs font-semibold text-[rgb(var(--color-muted))] sm:table-cell">Kaynak</th>
                      <th className="px-4 py-3 text-center text-xs font-semibold text-[rgb(var(--color-muted))]">Durum</th>
                      <th className="hidden px-4 py-3 text-center text-xs font-semibold text-[rgb(var(--color-muted))] md:table-cell">Kalite</th>
                      <th className="hidden px-4 py-3 text-center text-xs font-semibold text-[rgb(var(--color-muted))] md:table-cell">Karar</th>
                      <th className="px-4 py-3 text-center text-xs font-semibold text-[rgb(var(--color-muted))]">İşlem</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[rgb(var(--color-border))]">
                    {failed.queue ? (
                      <tr><td colSpan={6} className="p-4"><AdminOsErrorState title="Kuyruk okunamadı" description="Kayıtlar silinmedi; bağlantı ya da yetki sorunu olabilir." onRetry={() => void fetchQueue(queueFilter)} /></td></tr>
                    ) : queue.length === 0 ? (
                      <tr><td colSpan={6} className="py-10 text-center text-[rgb(var(--color-muted))]">Kuyruk boş</td></tr>
                    ) : queue.map(item => (
                      <tr key={item.id} className="hover:bg-[rgb(var(--color-surface))]">
                        <td className="px-4 py-3">
                          <p className="line-clamp-2 text-xs font-medium text-[rgb(var(--color-text))]">{item.originalTitle}</p>
                          <p className="mt-0.5 text-[10px] text-[rgb(var(--color-muted))]">
                            {formatDistanceToNow(new Date(item.createdAt), { addSuffix: true, locale: tr })}
                          </p>
                        </td>
                        <td className="hidden px-4 py-3 text-xs text-[rgb(var(--color-muted))] sm:table-cell">{item.sourceLabel}</td>
                        <td className="px-4 py-3 text-center">
                          <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold', STATUS_COLORS[item.status] ?? 'bg-white/10 text-white')}>
                            {item.status}
                          </span>
                        </td>
                        <td className="hidden px-4 py-3 text-center md:table-cell">
                          {item.geminiQuality != null ? (
                            <span className={cn('text-xs font-bold', item.geminiQuality >= 70 ? 'text-emerald-400' : 'text-amber-400')}>
                              {item.geminiQuality}
                            </span>
                          ) : <span className="text-[rgb(var(--color-muted))]">—</span>}
                        </td>
                        <td className="hidden px-4 py-3 text-center md:table-cell">
                          {item.gptDecision ? (
                            <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold', STATUS_COLORS[item.gptDecision] ?? '')}>
                              {item.gptDecision}
                            </span>
                          ) : <span className="text-[rgb(var(--color-muted))]">—</span>}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {(item.status === 'failed' || item.status === 'rejected') && (
                            <button onClick={() => void retryItem(item.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[10px] hover:bg-white/15">
                              <RotateCcw className="h-2.5 w-2.5" />
                              Tekrar
                            </button>
                          )}
                          {item.finalNewsId && (
                            <Link href={`/admin/news/${item.finalNewsId}/edit`}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2 py-1 text-[10px] text-emerald-300 hover:bg-emerald-500/30">
                              <FileText className="h-2.5 w-2.5" />
                              Habere git
                            </Link>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ── Logs Tab ──────────────────────────────────────────────────── */}
        {tab === 'logs' && (
          <div className="space-y-3">
            <div className="flex gap-2">
              {['all', 'info', 'warn', 'error'].map(l => (
                <button key={l} onClick={() => { setLogFilter(l); void fetchLogs(l) }}
                  className={cn('rounded-full px-3 py-1 text-xs font-semibold',
                    logFilter === l ? 'bg-[rgb(var(--color-brand))] text-white' : 'bg-white/10 text-[rgb(var(--color-muted))] hover:bg-white/15'
                  )}>
                  {l === 'all' ? 'Tümü' : l === 'info' ? 'Bilgi' : l === 'warn' ? 'Uyarı' : 'Hata'}
                </button>
              ))}
            </div>

            {loading.logs ? (
              <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-[rgb(var(--color-muted))]" /></div>
            ) : (
              <div className="rounded-xl border border-[rgb(var(--color-border))] bg-black/30 font-mono text-xs">
                {failed.logs ? (
                  <div className="p-4 font-sans"><AdminOsErrorState title="Kayıtlar okunamadı" description="Kayıtlar silinmedi; bağlantı ya da yetki sorunu olabilir." onRetry={() => void fetchLogs(logFilter)} /></div>
                ) : logs.length === 0 ? (
                  <p className="py-10 text-center text-[rgb(var(--color-muted))]">Kayıt yok</p>
                ) : logs.map(log => (
                  <div key={log.id} className="flex items-start gap-3 border-b border-[rgb(var(--color-border))] px-4 py-2 hover:bg-[rgb(var(--color-surface))]">
                    <span className={cn('mt-0.5 shrink-0 font-bold uppercase', LOG_COLORS[log.level] ?? 'text-white')}>
                      [{log.level.toUpperCase()}]
                    </span>
                    <span className={cn('shrink-0', AGENT_COLORS[log.agent] ?? 'text-slate-400')}>
                      {log.agent}
                    </span>
                    <span className="flex-1 text-white/80">{log.message}</span>
                    <span className="shrink-0 text-[rgb(var(--color-muted))]">
                      {formatDistanceToNow(new Date(log.timestamp), { addSuffix: true, locale: tr })}
                    </span>
                    {log.durationMs && (
                      <span className="shrink-0 text-[rgb(var(--color-muted))]">{log.durationMs}ms</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Pipeline Tab ─────────────────────────────────────────────── */}
        {tab === 'pipeline' && (
          <div className="space-y-4">
            <MaintenanceZone
              title="Bekleyen haberleri şimdi işle"
              busy={running}
              actions={[{
                id: 'pipeline',
                label: 'AI hattını elle çalıştır',
                description: 'Kuyrukta bekleyen en çok 5 haberi yapay zekâyla işler. Ücretli yapay zekâ çağrısı yapar ve haberi yayınlayabilir.',
                question: 'Ücretli yapay zekâ çağrısı yapılsın mı?',
                run: runPipeline,
              }]}
            />

            {/* Cron schedule info */}
            <div className="rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-5">
              <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-[rgb(var(--color-muted))]">Otomatik Cron</p>
              <div className="space-y-2">
                {[
                  { path: '/api/cron/newsroom/ai-pipeline', schedule: 'Her 5 dakika', desc: 'Ana AI pipeline (DeepSeek birincil; Gemini varsayılan kapalı)' },
                  { path: '/api/cron/social', schedule: 'Her 5 dakika', desc: 'Facebook + Instagram paylaşımı' },
                  { path: '/api/cron/newsroom/ingest', schedule: 'Her 10 dakika', desc: 'RSS kaynak toplama' },
                ].map(cron => (
                  <div key={cron.path} className="flex items-start gap-3 rounded-lg bg-[rgb(var(--color-surface))] px-3 py-2">
                    <Activity className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <div className="min-w-0 flex-1">
                      <code className="text-[11px] text-emerald-300">{cron.path}</code>
                      <p className="text-[10px] text-[rgb(var(--color-muted))]">{cron.desc}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-[rgb(var(--color-muted))]">
                      {cron.schedule}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  )
}
