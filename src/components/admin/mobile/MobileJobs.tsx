'use client'

/**
 * İşler (telefon): üretim, yayın ve ilgi isteyenler tek listede. Veri Görev Merkezi ile aynıdır, yeni kuyruk yoktur.
 * Yalnız süren iş varken 10 saniyede bir yenilenir. `?is=` ile gelen iş açık karşılar.
 */
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { AlertTriangle, CheckCircle2, ChevronRight, Loader2, XCircle } from 'lucide-react'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { currentStepLabel, accountLabel, shareAccountFromJobId } from '@/lib/jobs/gorevFilter'
import { gorevNewsHref, gorevQuietSince } from '@/lib/jobs/gorevLinks'
import type { GorevTask } from '@/lib/jobs/gorevTypes'
import type { JobStepState } from '@/lib/jobs/jobSteps'
import { cn } from '@/lib/utils'
import { MTabs } from './MTabs'
import { M_CARD, M_SECONDARY, MRow, MSection } from './mobileUi'

type Tab = 'tumu' | 'uretim' | 'yayin' | 'uyarilar'
const TABS: Tab[] = ['tumu', 'uretim', 'yayin', 'uyarilar']
const STEP: Record<JobStepState, string> = { wait: 'bekliyor', run: 'sürüyor', done: 'bitti', fail: 'hata', skip: 'atlandı' }
const clock = (ms: number) => new Date(ms).toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' })
export const isShareTask = (t: Pick<GorevTask, 'label' | 'id'>) => t.label === 'Paylaşım' || shareAccountFromJobId(t.id) !== null

function TaskCard({ t, open, onToggle }: { t: GorevTask; open: boolean; onToggle: () => void }) {
  const Icon = t.status === 'running' ? Loader2 : t.status === 'done' ? CheckCircle2 : XCircle
  const quiet = gorevQuietSince(t, Date.now())
  const news = gorevNewsHref(t.newsId)
  const steps = t.steps.steps.filter((s) => s.state !== 'skip')
  // Yüzde yalnız sunucu bildirdiğinde yazılır
  const pct = t.steps.steps.find((s) => s.state === 'run')?.pct
  return (
    <article id={`is-${t.id}`} className={M_CARD}>
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-16 w-full items-center gap-3 p-3 text-left">
        <Icon aria-hidden className={cn('h-5 w-5 shrink-0', t.status === 'running' ? 'animate-spin text-[rgb(var(--text-link))]' : t.status === 'done' ? 'text-emerald-600 dark:text-[#39B98A]' : 'text-red-600 dark:text-red-400')} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[15px] font-medium leading-snug">{t.title ?? t.label}</span>
          <span className="mt-0.5 block text-[13px] text-[rgb(var(--color-muted))]">{t.label} · {t.status === 'running' ? (quiet ? `Son ilerleme ${clock(quiet)}, yeni bilgi yok` : currentStepLabel(t)) : t.status === 'done' ? `Bitti, ${clock(t.finishedAt ?? t.startedAt)}` : isShareTask(t) ? 'Yayımlandığı doğrulanmadı' : 'Hata verdi'}</span>
        </span>
        <ChevronRight aria-hidden className={cn('h-4 w-4 shrink-0 text-[rgb(var(--color-muted))] transition', open && 'rotate-90')} />
      </button>
      {t.status === 'running' ? (
        <div className="flex items-center gap-2 px-3 pb-3">
          <div role="progressbar" aria-label={t.title ?? t.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct != null ? Math.round(pct * 100) : undefined} className="h-1.5 flex-1 overflow-hidden rounded-full bg-[rgb(var(--color-surface))]">
            <div className={cn('h-full rounded-full bg-[rgb(var(--text-link))]', pct == null && 'w-1/3 animate-pulse')} style={pct == null ? undefined : { width: `${Math.max(3, pct * 100)}%` }} />
          </div>
          {pct != null ? <span className="text-[12px] tabular-nums text-[rgb(var(--color-muted))]">%{Math.round(pct * 100)}</span> : null}
        </div>
      ) : null}
      {open ? (
        <div className="space-y-3 border-t border-[rgb(var(--color-border))] p-3 text-[14px]">
          {t.error ? <p className="break-words text-red-700 dark:text-red-300">{t.error}</p> : null}
          {t.account ? <p>Hesap: {accountLabel(t.account)}</p> : null}
          <ol className="space-y-1.5">
            {steps.map((s) => (
              <li key={s.id} className="flex justify-between gap-3">
                <span className={cn(s.state === 'wait' && 'text-[rgb(var(--color-muted))]')}>{s.label}{s.note ? <span className="block text-[13px] text-[rgb(var(--color-muted))]">{s.note}</span> : null}</span>
                <span className="shrink-0 text-[13px] text-[rgb(var(--color-muted))]">{STEP[s.state]}{s.state === 'run' && s.pct != null ? ` %${Math.round(s.pct * 100)}` : ''}</span>
              </li>
            ))}
          </ol>
          <p className="break-all text-[12px] text-[rgb(var(--color-muted))]">Başladı {clock(t.startedAt)} · son bilgi {clock(t.steps.updatedAt || t.startedAt)} · iş no {t.id}</p>
          <div className="grid gap-2">
            {t.outputUrl ? <a href={t.outputUrl} target="_blank" rel="noreferrer" className={M_SECONDARY}>Çıktıyı aç</a> : null}
            <Link href={t.href} className={M_SECONDARY}>{t.status === 'failed' ? 'İşin ekranında düzelt' : 'İşin ekranını aç'}</Link>
            {news && news !== t.href ? <Link href={news} className={M_SECONDARY}>Haberi aç</Link> : null}
          </div>
        </div>
      ) : null}
    </article>
  )
}

export function MobileJobs() {
  const router = useRouter()
  const params = useSearchParams()
  const { can } = useCmsAuth()
  const manager = can('system:settings')
  const raw = params.get('sekme')
  const tab: Tab = TABS.find((t) => t === raw) ?? (params.get('durum') === 'hata' ? 'uyarilar' : 'tumu')
  const [open, setOpen] = useState<string | null>(params.get('is'))
  const [tasks, setTasks] = useState<GorevTask[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [uncertain, setUncertain] = useState<number | null>(null)
  const load = useCallback(async () => {
    const r = await reelsCall<{ tasks: GorevTask[] }>('GET', '/api/admin/gorev-merkezi')
    setError(r.ok ? null : r.error)
    if (r.ok) setTasks(r.data.tasks ?? [])
  }, [])
  useEffect(() => {
    void load()
  }, [load])
  useEffect(() => {
    if (manager) void reelsCall<{ total: number }>('GET', '/api/admin/social/publish-records').then((r) => r.ok && setUncertain(r.data.total))
  }, [manager])
  const busy = Boolean(tasks?.some((t) => t.status === 'running'))
  useEffect(() => {
    if (!busy) return
    const id = window.setInterval(() => { if (!document.hidden) void load() }, 10_000)
    return () => window.clearInterval(id)
  }, [busy, load])

  const shown = (tasks ?? []).filter((t) => (tab === 'uretim' ? !isShareTask(t) : tab === 'yayin' ? isShareTask(t) : tab === 'uyarilar' ? t.status === 'failed' : true))
  const part = (status: GorevTask['status']) => shown.filter((t) => t.status === status).sort((a, b) => (b.finishedAt ?? b.startedAt) - (a.finishedAt ?? a.startedAt))
  const failed = tasks?.filter((t) => t.status === 'failed').length ?? 0
  const sections = [['Devam edenler', part('running')], ['İşlem gerekli', part('failed')], ['Tamamlanan', part('done')]] as const
  const needsUncertain = Boolean(uncertain) && (tab === 'tumu' || tab === 'uyarilar')
  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 p-4">
      <MTabs label="İşler" value={tab} onChange={(t) => router.replace(`/admin/gorev-merkezi?sekme=${t}`, { scroll: false })} tabs={[{ id: 'tumu', label: 'Tümü' }, { id: 'uretim', label: 'Üretim' }, { id: 'yayin', label: 'Yayın' }, { id: 'uyarilar', label: 'Uyarılar', count: failed + (uncertain ?? 0) }]} />
      {needsUncertain ? <MRow href="/admin/social/shares?sekme=uyarilar" icon={AlertTriangle} tone="warn" title={`${uncertain} paylaşımın sonucu belirsiz`} desc="Yeniden gönderilmedi; kontrol et" /> : null}
      {error ? <div role="alert" className={cn(M_CARD, 'p-4 text-[15px]')}><p>İşler okunamadı: {error}</p><button type="button" onClick={() => void load()} className={cn(M_SECONDARY, 'mt-3')}>Yeniden dene</button></div> : null}
      {!tasks && !error ? <p role="status" className="py-8 text-center text-[15px] text-[rgb(var(--color-muted))]">İşler yükleniyor</p> : null}
      {tasks && open && !tasks.some((t) => t.id === open) ? <p role="status" className="text-[14px] text-[rgb(var(--color-muted))]">Aradığın iş son 24 saatin listesinde yok.</p> : null}
      {sections.map(([title, list]) => list.length ? <MSection key={title} title={title}><div className="space-y-2">{list.map((t) => <TaskCard key={t.id} t={t} open={open === t.id} onToggle={() => setOpen(open === t.id ? null : t.id)} />)}</div></MSection> : null)}
      {tasks && !shown.length && !needsUncertain ? <p className="text-[15px] text-[rgb(var(--color-muted))]">{tab === 'uyarilar' ? 'İlgilenmen gereken iş yok.' : 'Son 24 saatte iş yok.'}</p> : null}
    </div>
  )
}
