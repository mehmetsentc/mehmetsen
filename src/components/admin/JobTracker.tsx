'use client'

/**
 * ÜRETİM TAKİBİ — bütün yönetim sayfalarında sağ altta: süren üretimler (video, arka plan AI haber
 * yazımı), biten ve hata veren işler. Sayfadan çıkılsa da iş sunucuda sürer.
 *
 * - Biten iş bir kez bildirilir (sağdan kayan tost + izin verildiyse tarayıcı bildirimi).
 * - AI haber yazımında haber başına tost yok; her haber zil menüsündeki geçmişe yazılır.
 * - Panel varsayılan kapalı; süren iş yoksa düğme gri (boşta) görünür.
 * - Biten işler bir süre sonra listeden kendiliğinden kalkar; X ile kaldırılan ya da
 *   «Tümünü temizle» ile silinenler tarayıcıda hatırlanır, sayfa yenilenince geri gelmez.
 * - Yalnız süren iş varken sorar (AI yazımında 6 sn, videoda 15 sn).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import toast from 'react-hot-toast'
import { pushFeed } from '@/lib/admin/notificationFeed'
import { Check, ChevronDown, Clapperboard, Loader2, Trash2, X, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import type { TrackedJob } from '@/lib/reels/jobTracker'
import { trackApproveJobsForNewsCounts } from '@/lib/admin/newsCountsEvents'

const SEEN_KEY = 'nahaber:jobs-seen'
const DISMISSED_KEY = 'nahaber:jobs-dismissed'
const POLL_MS = 15_000
const POLL_AI_MS = 6_000
/** Biten iş listede bu kadar kalır, sonra kendiliğinden kalkar. */
const DONE_TTL_MS = 90_000
const FAILED_TTL_MS = 5 * 60_000

const readSet = (key: string): Set<string> => {
  try {
    return new Set(JSON.parse(localStorage.getItem(key) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}
const writeSet = (key: string, s: Set<string>, keep: number) => {
  try {
    localStorage.setItem(key, JSON.stringify([...s].slice(-keep)))
  } catch {
    /* tarayıcı depolaması kapalı olabilir */
  }
}
const mmss = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
const isAiWrite = (j: TrackedJob) => j.jobId.startsWith('aiwrite_')
const isApprove = (j: TrackedJob) => j.jobId.startsWith('approve_')

function systemNotify(title: string, body: string) {
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.hidden) new Notification(title, { body })
  } catch {
    /* bildirim desteklenmiyor */
  }
}

/** Biten iş listede hâlâ görünsün mü (kendiliğinden kalkma süresi). */
function stillFresh(j: TrackedJob, now: number): boolean {
  if (j.status === 'running') return true
  const end = j.finishedAt ?? j.startedAt
  return now - end < (j.status === 'failed' ? FAILED_TTL_MS : DONE_TTL_MS)
}

export function JobTracker() {
  // ADMIN-SHELL: masaüstünde (lg+) süren iş sayısı tek üst çubuktaki yuvada görünür; telefonda yüzen düğme kalır.
  const [studio, setDesktop] = useState(false)
  useEffect(() => {
    const m = window.matchMedia('(min-width: 1024px)')
    const sync = () => setDesktop(m.matches)
    sync()
    m.addEventListener('change', sync)
    return () => m.removeEventListener('change', sync)
  }, [])
  const [jobs, setJobs] = useState<TrackedJob[]>([])
  const [open, setOpen] = useState(false)
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set())
  const [now, setNow] = useState(() => Date.now())
  const prev = useRef<Map<string, TrackedJob['status']>>(new Map())
  // UI-OS-1: toplu onay bittiğinde sayaç önbellekleri (Dashboard kapalı olsa da) eskimiş sayılır.
  useEffect(() => trackApproveJobsForNewsCounts(), [])
  // UI-OS-1: CMS'te panel sağ altta açılır; bildirimler (Toast.tsx) bu işarete bakıp sola kayar.
  useEffect(() => {
    const root = document.documentElement
    if (open && !studio) root.setAttribute('data-job-panel', 'open')
    else root.removeAttribute('data-job-panel')
    return () => root.removeAttribute('data-job-panel')
  }, [open, studio])
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => setDismissed(readSet(DISMISSED_KEY)), [])

  const dismiss = useCallback((ids: string[]) => {
    if (!ids.length) return
    setDismissed((d) => {
      const next = new Set(d)
      for (const id of ids) next.add(id)
      writeSet(DISMISSED_KEY, next, 300)
      return next
    })
  }, [])

  const load = useCallback(async () => {
    const r = await reelsCall<{ jobs: TrackedJob[] }>('GET', '/api/admin/jobs/mine')
    if (!r.ok) return null
    const seen = readSet(SEEN_KEY)
    const t = Date.now()
    for (const j of r.data.jobs) {
      const was = prev.current.get(j.jobId)

      // AI yazımı: biten her haber için bir kez «hazır» bildirimi
      if (j.progress?.items.length) {
        const fresh = j.progress.items.filter((it) => !seen.has(`${j.jobId}#${it.id}`))
        // sayfa açılırken çok eskiden bitmiş bir iş: sessizce görüldü say
        const quiet = was === undefined && j.status !== 'running' && t - (j.finishedAt ?? 0) > 120_000
        if (!quiet) {
          // haber başına tost yok (göz yoruyordu): her sonuç zil menüsündeki geçmişe yazılır,
          // tost yalnız iş bütünüyle bitince çıkar (aşağıda)
          for (const it of fresh) {
            pushFeed({
              id: `${j.jobId}#${it.id}`,
              kind: it.ok ? 'success' : 'error',
              title: it.ok ? (isApprove(j) ? 'Onaylandı' : 'Haber hazır') : isApprove(j) ? 'Onaylanamadı' : 'Yazılamadı',
              message: [it.title, !it.ok || !isApprove(j) ? it.note : null].filter(Boolean).join(' · ') || undefined,
              href: it.href ?? undefined,
            })
          }
        }
        for (const it of fresh) seen.add(`${j.jobId}#${it.id}`)
      }

      // biten iş: bir kez haber ver (sayfa yenilense de tekrar etmez)
      if (j.status !== 'running' && (was === 'running' || (was === undefined && !seen.has(j.jobId) && t - (j.finishedAt ?? 0) < 120_000))) {
        if (!seen.has(j.jobId)) {
          seen.add(j.jobId)
          if (j.status === 'done') {
            const p = j.progress
            const okN = p ? p.items.filter((i) => i.ok).length : 0
            const msg = p ? `${j.label} bitti: ${okN}/${p.total} ${isApprove(j) ? 'onaylandı' : 'hazır'}` : `${j.label} hazır`
            toast.success(j.subtitle ? `${msg} — ${j.subtitle}` : msg, { duration: 5000 })
            pushFeed({ id: j.jobId, kind: p && okN < p.total ? 'info' : 'success', title: msg, message: j.subtitle ?? undefined, href: j.outputUrl ?? j.href ?? undefined })
            systemNotify(msg, 'NaHaber — üretim tamamlandı')
          } else {
            toast.error(`${j.label}${j.subtitle ? ` (${j.subtitle})` : ''}: ${j.error ?? 'başarısız'}`, { duration: 7000 })
            pushFeed({ id: j.jobId, kind: 'error', title: `${j.label} başarısız`, message: [j.subtitle, j.error].filter(Boolean).join(' — ') || undefined, href: j.href })
          }
          if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('nahaber:job-finished', { detail: { jobId: j.jobId } }))
        }
      }
      prev.current.set(j.jobId, j.status)
    }
    writeSet(SEEN_KEY, seen, 500)
    setJobs(r.data.jobs)
    setNow(Date.now())
    return r.data.jobs
  }, [])

  const schedule = useCallback(
    (list: TrackedJob[] | null) => {
      if (timer.current) clearTimeout(timer.current)
      const run = list?.filter((j) => j.status === 'running') ?? []
      if (run.length) timer.current = setTimeout(() => void load().then(schedule), run.some((j) => isAiWrite(j) || isApprove(j)) ? POLL_AI_MS : POLL_MS)
    },
    [load],
  )

  useEffect(() => {
    void load().then(schedule)
    // panel kendiliğinden açılmaz (varsayılan kapalı); sağ alttaki düğme işin sürdüğünü gösterir
    const onStart = () => {
      try {
        if (typeof Notification !== 'undefined' && Notification.permission === 'default') void Notification.requestPermission()
      } catch {
        /* yok */
      }
      setTimeout(() => void load().then(schedule), 1500)
    }
    const onFocus = () => void load().then(schedule)
    window.addEventListener('nahaber:job-started', onStart)
    window.addEventListener('focus', onFocus)
    return () => {
      window.removeEventListener('nahaber:job-started', onStart)
      window.removeEventListener('focus', onFocus)
      if (timer.current) clearTimeout(timer.current)
    }
  }, [load, schedule])

  const visible = jobs.filter((j) => !dismissed.has(j.jobId) && stillFresh(j, now))
  const running = visible.filter((j) => j.status === 'running')
  const finished = visible.filter((j) => j.status !== 'running')

  // saat: süren işin süresi ve biten işlerin kendiliğinden kalkması için
  useEffect(() => {
    if (!running.length && !finished.length) return
    const t = setInterval(() => setNow(Date.now()), running.length ? 1000 : 10_000)
    return () => clearInterval(t)
  }, [running.length, finished.length])

  const clearAll = () => {
    dismiss(finished.map((j) => j.jobId))
    toast.dismiss()
  }

  // süren işler üstte, sonra en yeni biten
  const shown = [...running, ...finished].slice(0, 8)
  // Medya Stüdyosu: içeriğin üstünde yüzen düğme yok; süren iş sayısı üst çubukta görünür.
  const slot = studio && typeof document !== 'undefined' ? document.querySelector('[data-studio-jobs]') : null
  const studioButton = slot && (visible.length || open)
    ? createPortal(
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={running.length ? `${running.length} üretim sürüyor` : `${finished.length} üretim bitti`} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2.5 text-[13px] font-semibold text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))] [&>svg]:h-4 [&>svg]:w-4">
          {running.length ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Check aria-hidden="true" />}
          <span className="tabular-nums">{running.length || finished.length}</span>
          <span className="max-xl:hidden">{running.length ? 'üretim sürüyor' : 'üretim bitti'}</span>
        </button>,
        slot,
      )
    : null
  if (studio && !open) return studioButton
  return (
    <div data-job-tracker="" className={cn('pointer-events-none fixed right-4 z-[90] flex w-[340px] max-w-[calc(100vw-2rem)] flex-col items-end gap-2', studio ? 'top-[64px]' : 'bottom-4 max-lg:bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))]')}>
      {studioButton}
      {open ? (
        <section aria-label="Üretimler" className="pointer-events-auto w-full overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] shadow-2xl">
          <header className="flex items-center gap-2 border-b border-[rgb(var(--color-border))] px-3 py-2">
            <Clapperboard className="h-4 w-4 text-fuchsia-600" />
            <b className="text-sm">Üretimler</b>
            <Link href="/admin/gorev-merkezi" className="text-[11px] font-semibold text-[rgb(var(--text-link))] hover:underline">Görev Merkezi →</Link>
            {finished.length ? (
              <button type="button" onClick={clearAll} className="ml-auto inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-semibold text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))]">
                <Trash2 className="h-3.5 w-3.5" />
                Tümünü temizle
              </button>
            ) : null}
            <button type="button" onClick={() => setOpen(false)} aria-label="Küçült" className={cn('rounded p-1 hover:bg-[rgb(var(--color-surface))]', finished.length ? '' : 'ml-auto')}>
              <ChevronDown className="h-4 w-4" />
            </button>
          </header>
          {!shown.length ? <p className="px-3 py-5 text-center text-[12px] text-[rgb(var(--color-muted))]">Süren üretim yok. Biten işler zil menüsünde.</p> : null}
          <ul className="max-h-[50vh] divide-y divide-[rgb(var(--color-border))] overflow-y-auto">
            {shown.map((j) => {
              const p = j.progress
              const okCount = p ? p.items.filter((i) => i.ok).length : 0
              const badCount = p ? p.items.length - okCount : 0
              return (
                <li key={j.jobId} className="px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    {j.status === 'running' ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-fuchsia-600" /> : j.status === 'done' ? <Check className="h-4 w-4 shrink-0 text-emerald-600" /> : <XCircle className="h-4 w-4 shrink-0 text-red-600" />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-bold" title={j.subtitle ?? j.label}>{j.subtitle ?? j.label}</span>
                      <span className="block truncate text-[11px] text-[rgb(var(--color-muted))]">
                        {j.subtitle ? `${j.label} · ` : ''}
                        <span className={j.status === 'running' ? 'text-fuchsia-600 dark:text-fuchsia-300' : j.status === 'done' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600'}>
                          {j.status === 'running' ? 'sürüyor' : j.status === 'done' ? 'bitti' : 'hata'}
                        </span>
                      </span>
                    </span>
                    <span className="text-[11px] tabular-nums text-[rgb(var(--color-muted))]">{j.status === 'running' ? mmss(now - j.startedAt) : j.finishedAt ? new Date(j.finishedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : ''}</span>
                    {j.status !== 'running' ? (
                      <button type="button" onClick={() => dismiss([j.jobId])} aria-label="Listeden kaldır" className="rounded p-0.5 text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))]">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                  {p ? (
                    <>
                      <p className="mt-1 text-[12px] text-[rgb(var(--color-muted))]">
                        <b className="text-emerald-700 dark:text-emerald-400">{okCount}</b>/{p.total} {isApprove(j) ? 'onaylandı' : 'hazır'}
                        {badCount ? <span className="text-red-600"> · {badCount} {isApprove(j) ? 'onaylanamadı' : 'yazılamadı'}</span> : null}
                      </p>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-fuchsia-100 dark:bg-fuchsia-950/40">
                        <div className="h-full rounded-full bg-fuchsia-600 transition-[width] duration-500" style={{ width: `${Math.max(4, Math.round((p.items.length / Math.max(1, p.total)) * 100))}%` }} />
                      </div>
                    </>
                  ) : j.status === 'running' ? (
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-fuchsia-100 dark:bg-fuchsia-950/40">
                      <div className="h-full w-1/3 animate-[jobslide_1.4s_ease-in-out_infinite] rounded-full bg-fuchsia-600" />
                    </div>
                  ) : null}
                  {j.status === 'failed' && j.error ? <p className="mt-1 text-[11px] text-red-600">{j.error}</p> : null}
                  <div className="mt-1.5 flex gap-3 text-[12px] font-semibold">
                    {j.outputUrl ? (
                      <a href={j.outputUrl} target="_blank" rel="noreferrer" className="text-[rgb(var(--text-link))] hover:underline">
                        İzle
                      </a>
                    ) : null}
                    <Link href={j.href} className="text-[rgb(var(--color-muted))] hover:underline">
                      {isAiWrite(j) ? 'Onay bekleyenlere git' : isApprove(j) ? 'Yayındakilere git' : 'Stüdyoya git'}
                    </Link>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}
      {studio ? null : <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={running.length ? `${running.length} üretim sürüyor` : 'Süren üretim yok'}
        title={running.length ? undefined : 'Süren üretim yok'}
        className={cn(
          'pointer-events-auto inline-flex items-center gap-2 rounded-full font-semibold shadow-lg transition-colors',
          running.length
            ? 'h-11 bg-[rgb(var(--color-brand))] px-4 text-sm text-white'
            : 'h-9 max-lg:h-11 border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 text-xs text-[rgb(var(--color-muted))] opacity-80 hover:opacity-100',
          // UI-OS-1 final görsel kabul: boşta «Üretim yok» düğmesi hiçbir genişlikte içeriğin (son satır
          // eylemleri) üstüne binmesin — yalnız süren ya da biten üretim varken görünür
          !running.length && !finished.length && !open && 'hidden',
        )}
      >
        {running.length ? <Loader2 className="h-4 w-4 animate-spin" /> : <span className="h-2 w-2 rounded-full bg-zinc-400" aria-hidden />}
        {running.length ? `${running.length} üretim sürüyor` : finished.length ? `Üretimler · ${finished.length}` : 'Üretim yok'}
      </button>}
      <style>{'@keyframes jobslide{0%{transform:translateX(-110%)}100%{transform:translateX(320%)}}'}</style>
    </div>
  )
}
