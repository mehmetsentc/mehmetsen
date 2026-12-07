'use client'

/**
 * GÖREV MERKEZİ — verilen her işin (haber videosu, paylaşım, AI yazım, stüdyolar, AI Stüdyo GPU işleri)
 * adım adım ilerleyişi, animasyonla. Süren iş varken 3 sn'de bir, yoksa 20 sn'de bir yenilenir;
 * sekme gizliyken sormaz.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, Check, Clapperboard, Cpu, ExternalLink, Loader2, Minus, RefreshCw, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { overallProgress, type JobStep } from '@/lib/jobs/jobSteps'
import type { GorevTask } from '@/lib/jobs/gorevTypes'

type Filter = 'tumu' | 'suren' | 'biten' | 'hata'
const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'tumu', label: 'Tümü' },
  { id: 'suren', label: 'Sürenler' },
  { id: 'biten', label: 'Bitenler' },
  { id: 'hata', label: 'Hatalı' },
]

const mmss = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`
}
const clock = (t: number) => new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })

const CSS = `
@keyframes gmPulse { 0% { box-shadow: 0 0 0 0 rgba(255,77,61,.55) } 70% { box-shadow: 0 0 0 12px rgba(255,77,61,0) } 100% { box-shadow: 0 0 0 0 rgba(255,77,61,0) } }
@keyframes gmPop { 0% { transform: scale(.4); opacity: 0 } 60% { transform: scale(1.18); opacity: 1 } 100% { transform: scale(1) } }
@keyframes gmStripes { from { background-position: 0 0 } to { background-position: 28px 0 } }
@keyframes gmFlow { from { transform: translateX(-100%) } to { transform: translateX(100%) } }
@keyframes gmIn { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
.gm-run { animation: gmPulse 1.6s ease-out infinite }
.gm-pop { animation: gmPop .45s cubic-bezier(.2,.9,.3,1.3) both }
.gm-bar-run { background-image: linear-gradient(135deg, rgba(255,255,255,.22) 25%, transparent 25%, transparent 50%, rgba(255,255,255,.22) 50%, rgba(255,255,255,.22) 75%, transparent 75%); background-size: 28px 28px; animation: gmStripes .8s linear infinite }
.gm-flow::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, rgba(255,77,61,.9), transparent); animation: gmFlow 1.2s linear infinite }
.gm-in { animation: gmIn .3s ease-out both }
@media (prefers-reduced-motion: reduce) { .gm-run, .gm-pop, .gm-bar-run, .gm-flow::after, .gm-in { animation: none } }
`

function StepDot({ s }: { s: JobStep }) {
  const base = 'relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-bold'
  if (s.state === 'done') return <span key={`${s.id}-d`} className={cn(base, 'gm-pop border-emerald-500 bg-emerald-500 text-white')}><Check className="h-4 w-4" /></span>
  if (s.state === 'fail') return <span key={`${s.id}-f`} className={cn(base, 'gm-pop border-red-500 bg-red-500 text-white')}><X className="h-4 w-4" /></span>
  if (s.state === 'run')
    return (
      <span className={cn(base, 'gm-run border-[#ff4d3d] bg-[rgb(var(--color-surface))] text-[#ff4d3d]')}>
        {s.pct != null && s.pct > 0 ? `${Math.round(s.pct * 100)}` : <Loader2 className="h-4 w-4 animate-spin" />}
      </span>
    )
  if (s.state === 'skip') return <span className={cn(base, 'border-dashed border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))] opacity-60')}><Minus className="h-3.5 w-3.5" /></span>
  return <span className={cn(base, 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))]')} />
}

function Timeline({ steps }: { steps: JobStep[] }) {
  return (
    <ol className="flex w-full items-start overflow-x-auto pb-1">
      {steps.map((s, i) => {
        const next = steps[i + 1]
        const lineDone = s.state === 'done' || s.state === 'skip'
        const lineFlow = lineDone && next?.state === 'run'
        return (
          <li key={s.id} className="flex min-w-[92px] flex-1 flex-col items-center text-center">
            <div className="relative flex w-full items-center justify-center">
              <StepDot s={s} />
              {next && (
                <span className={cn('absolute left-1/2 top-1/2 h-0.5 w-full -translate-y-1/2 overflow-hidden', lineDone ? 'bg-emerald-500/70' : 'bg-[rgb(var(--color-border))]', lineFlow && 'gm-flow')} />
              )}
            </div>
            <span className={cn('mt-1.5 px-1 text-[11px] font-semibold leading-tight', s.state === 'run' ? 'text-[#ff4d3d]' : s.state === 'fail' ? 'text-red-500' : s.state === 'wait' || s.state === 'skip' ? 'text-[rgb(var(--color-muted))]' : '')}>
              {s.label}
            </span>
            {s.note && <span className="mt-0.5 line-clamp-3 px-1 text-[10px] leading-snug text-[rgb(var(--color-muted))]">{s.note}</span>}
          </li>
        )
      })}
    </ol>
  )
}

function TaskCard({ t, now }: { t: GorevTask; now: number }) {
  const pct = t.status === 'done' ? 1 : overallProgress(t.steps)
  const running = t.status === 'running'
  const director = t.steps.steps.find((s) => s.id === 'yonetmen' && s.note)
  const Icon = t.source === 'gpu' ? Cpu : Clapperboard
  return (
    <article className="gm-in rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4 shadow-sm">
      <header className="flex items-start gap-3">
        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', running ? 'bg-[#ff4d3d]/15 text-[#ff4d3d]' : t.status === 'failed' ? 'bg-red-500/15 text-red-500' : 'bg-emerald-500/15 text-emerald-600')}>
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold">{t.label}</span>
            <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold', running ? 'bg-[#ff4d3d] text-white' : t.status === 'failed' ? 'bg-red-500 text-white' : 'bg-emerald-500 text-white')}>
              {running ? 'Sürüyor' : t.status === 'failed' ? 'Hata' : 'Tamamlandı'}
            </span>
          </div>
          {t.title && <p className="mt-0.5 line-clamp-2 text-xs text-[rgb(var(--color-muted))]">{t.title}</p>}
        </div>
        <div className="shrink-0 text-right text-[11px] text-[rgb(var(--color-muted))]">
          <div className="font-mono text-sm font-bold text-[rgb(var(--color-text))]">{mmss((t.finishedAt ?? now) - t.startedAt)}</div>
          <div>{clock(t.startedAt)}</div>
        </div>
      </header>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[rgb(var(--color-border))]">
        <div
          className={cn('h-full rounded-full transition-[width] duration-700 ease-out', running ? 'gm-bar-run bg-[#ff4d3d]' : t.status === 'failed' ? 'bg-red-500' : 'bg-emerald-500')}
          style={{ width: `${Math.max(running ? 6 : 0, Math.round(pct * 100))}%` }}
        />
      </div>

      <div className="mt-4">
        <Timeline steps={t.steps.steps} />
      </div>

      {(director || t.error || t.outputUrl) && (
        <footer className="mt-3 flex flex-wrap items-center gap-2 border-t border-[rgb(var(--color-border))] pt-3 text-xs">
          {director && <span className="rounded-lg bg-[#0a1a33] px-2 py-1 font-semibold text-white">🎬 {director.note}</span>}
          {t.error && (
            <span className="flex items-center gap-1 text-red-500">
              <AlertTriangle className="h-3.5 w-3.5" /> {t.error}
            </span>
          )}
          <span className="flex-1" />
          {t.outputUrl && (
            <a href={t.outputUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-bold text-white">
              Videoyu aç <ExternalLink className="h-3 w-3" />
            </a>
          )}
          <Link href={t.href} className="rounded-lg border border-[rgb(var(--color-border))] px-2.5 py-1 font-semibold">
            Stüdyoya git
          </Link>
        </footer>
      )}
    </article>
  )
}

export function GorevMerkezi() {
  const [tasks, setTasks] = useState<GorevTask[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('tumu')
  const [now, setNow] = useState(() => Date.now())
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const load = useCallback(async () => {
    const r = await reelsCall<{ tasks: GorevTask[] }>('GET', '/api/admin/gorev-merkezi')
    if (!r.ok) {
      setErr(r.error)
      return [] as GorevTask[]
    }
    setErr(null)
    setTasks(r.data.tasks)
    return r.data.tasks
  }, [])

  useEffect(() => {
    let alive = true
    const tick = async () => {
      const list = document.hidden ? (tasks ?? []) : await load()
      if (!alive) return
      timer.current = setTimeout(tick, list.some((t) => t.status === 'running') ? 3000 : 20_000)
    }
    void tick()
    return () => {
      alive = false
      if (timer.current) clearTimeout(timer.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load])

  // süren işlerin sayacı her saniye
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const counts = useMemo(() => {
    const l = tasks ?? []
    return { suren: l.filter((t) => t.status === 'running').length, biten: l.filter((t) => t.status === 'done').length, hata: l.filter((t) => t.status === 'failed').length }
  }, [tasks])
  const shown = (tasks ?? []).filter((t) => filter === 'tumu' || (filter === 'suren' ? t.status === 'running' : filter === 'biten' ? t.status === 'done' : t.status === 'failed'))

  return (
    <div className="space-y-4">
      <style>{CSS}</style>
      <div className="grid grid-cols-3 gap-3">
        {[
          { k: 'Süren', v: counts.suren, c: 'text-[#ff4d3d]' },
          { k: 'Biten (24 saat)', v: counts.biten, c: 'text-emerald-600' },
          { k: 'Hatalı', v: counts.hata, c: 'text-red-500' },
        ].map((m) => (
          <div key={m.k} className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-3">
            <div className={cn('text-2xl font-black', m.c)}>{m.v}</div>
            <div className="text-xs text-[rgb(var(--color-muted))]">{m.k}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={cn('rounded-full px-3 py-1 text-xs font-bold', filter === f.id ? 'bg-[#0a1a33] text-white' : 'border border-[rgb(var(--color-border))]')}
          >
            {f.label}
          </button>
        ))}
        <span className="flex-1" />
        <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1 rounded-full border border-[rgb(var(--color-border))] px-3 py-1 text-xs font-semibold">
          <RefreshCw className="h-3.5 w-3.5" /> Yenile
        </button>
      </div>

      {err && <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-600">{err}</p>}
      {tasks === null && !err && (
        <p className="flex items-center gap-2 text-sm text-[rgb(var(--color-muted))]">
          <Loader2 className="h-4 w-4 animate-spin" /> Görevler yükleniyor…
        </p>
      )}
      {tasks !== null && !shown.length && (
        <p className="rounded-2xl border border-dashed border-[rgb(var(--color-border))] p-8 text-center text-sm text-[rgb(var(--color-muted))]">
          {filter === 'tumu' ? 'Son 24 saatte görev yok. Bir video ya da AI işi başlattığınızda burada adım adım görünür.' : 'Bu filtrede görev yok.'}
        </p>
      )}
      <div className="grid gap-3 xl:grid-cols-2">
        {shown.map((t) => (
          <TaskCard key={t.id} t={t} now={now} />
        ))}
      </div>
    </div>
  )
}
