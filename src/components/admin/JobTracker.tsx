'use client'

/**
 * ÜRETİM TAKİBİ — bütün yönetim sayfalarında sağ altta: süren video üretimleri (animasyonlu), biten
 * ve hata veren işler. Studyodan çıkılsa da iş sunucuda sürer; bitince bildirim (sayfa içi + izin
 * verildiyse tarayıcı bildirimi) ve «İzle / Aç» bağlantısı. Yalnız süren iş varken 15 sn'de bir sorar.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import toast from 'react-hot-toast'
import { Check, ChevronDown, Clapperboard, Loader2, X, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { reelsCall } from '@/components/admin/social/reelsApi'
import type { TrackedJob } from '@/lib/reels/jobTracker'

const SEEN_KEY = 'nahaber:jobs-seen'
const POLL_MS = 15_000

const readSeen = (): Set<string> => {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}
const writeSeen = (s: Set<string>) => {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...s].slice(-60)))
  } catch {
    /* tarayıcı depolaması kapalı olabilir */
  }
}
const mmss = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function JobTracker() {
  const [jobs, setJobs] = useState<TrackedJob[]>([])
  const [open, setOpen] = useState(false)
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [now, setNow] = useState(() => Date.now())
  const prev = useRef<Map<string, TrackedJob['status']>>(new Map())
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const load = useCallback(async () => {
    const r = await reelsCall<{ jobs: TrackedJob[] }>('GET', '/api/admin/jobs/mine')
    if (!r.ok) return null
    const seen = readSeen()
    for (const j of r.data.jobs) {
      const was = prev.current.get(j.jobId)
      // biten iş: bir kez haber ver (sayfa yenilense de tekrar etmez)
      if (j.status !== 'running' && (was === 'running' || (was === undefined && !seen.has(j.jobId) && Date.now() - (j.finishedAt ?? 0) < 120_000))) {
        if (!seen.has(j.jobId)) {
          seen.add(j.jobId)
          if (j.status === 'done') {
            toast.success(`${j.label} hazır`, { duration: 8000 })
            try {
              if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.hidden) new Notification(`${j.label} hazır`, { body: 'NaHaber — üretim tamamlandı' })
            } catch {
              /* bildirim desteklenmiyor */
            }
          } else toast.error(`${j.label}: ${j.error ?? 'başarısız'}`, { duration: 9000 })
        }
      }
      prev.current.set(j.jobId, j.status)
    }
    writeSeen(seen)
    setJobs(r.data.jobs)
    return r.data.jobs
  }, [])

  const schedule = useCallback(
    (list: TrackedJob[] | null) => {
      if (timer.current) clearTimeout(timer.current)
      if (list?.some((j) => j.status === 'running')) timer.current = setTimeout(() => void load().then(schedule), POLL_MS)
    },
    [load],
  )

  useEffect(() => {
    void load().then(schedule)
    const onStart = () => {
      setOpen(true)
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

  const running = jobs.filter((j) => j.status === 'running')
  useEffect(() => {
    if (!running.length) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [running.length])

  const shown = jobs.filter((j) => !hidden.has(j.jobId)).slice(0, 8)
  if (!shown.length) return null
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[340px] max-w-[calc(100vw-2rem)] flex-col items-end gap-2 max-lg:bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))]">
      {open ? (
        <section aria-label="Üretimler" className="pointer-events-auto w-full overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] shadow-2xl">
          <header className="flex items-center gap-2 border-b border-[rgb(var(--color-border))] px-3 py-2">
            <Clapperboard className="h-4 w-4 text-fuchsia-600" />
            <b className="text-sm">Üretimler</b>
            <span className="text-[11px] text-[rgb(var(--color-muted))]">sayfadan ayrılabilirsiniz</span>
            <button type="button" onClick={() => setOpen(false)} aria-label="Küçült" className="ml-auto rounded p-1 hover:bg-[rgb(var(--color-surface))]">
              <ChevronDown className="h-4 w-4" />
            </button>
          </header>
          <ul className="max-h-[50vh] divide-y divide-[rgb(var(--color-border))] overflow-y-auto">
            {shown.map((j) => (
              <li key={j.jobId} className="px-3 py-2.5">
                <div className="flex items-center gap-2">
                  {j.status === 'running' ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-fuchsia-600" /> : j.status === 'done' ? <Check className="h-4 w-4 shrink-0 text-emerald-600" /> : <XCircle className="h-4 w-4 shrink-0 text-red-600" />}
                  <span className="min-w-0 flex-1 truncate text-[13px] font-bold">{j.label}</span>
                  <span className="text-[11px] tabular-nums text-[rgb(var(--color-muted))]">{j.status === 'running' ? mmss(now - j.startedAt) : j.finishedAt ? new Date(j.finishedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : ''}</span>
                  {j.status !== 'running' ? (
                    <button type="button" onClick={() => setHidden((h) => new Set(h).add(j.jobId))} aria-label="Listeden kaldır" className="rounded p-0.5 text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))]">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
                {j.status === 'running' ? (
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-fuchsia-100 dark:bg-fuchsia-950/40">
                    <div className="h-full w-1/3 animate-[jobslide_1.4s_ease-in-out_infinite] rounded-full bg-fuchsia-600" />
                  </div>
                ) : null}
                {j.status === 'failed' && j.error ? <p className="mt-1 text-[11px] text-red-600">{j.error}</p> : null}
                <div className="mt-1.5 flex gap-3 text-[12px] font-semibold">
                  {j.outputUrl ? (
                    <a href={j.outputUrl} target="_blank" rel="noreferrer" className="text-fuchsia-700 hover:underline dark:text-fuchsia-300">
                      İzle
                    </a>
                  ) : null}
                  <Link href={j.href} className="text-[rgb(var(--color-muted))] hover:underline">
                    Stüdyoya git
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn('pointer-events-auto inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-bold text-white shadow-xl', running.length ? 'bg-fuchsia-600' : 'bg-zinc-800')}
      >
        {running.length ? <Loader2 className="h-4 w-4 animate-spin" /> : <Clapperboard className="h-4 w-4" />}
        {running.length ? `${running.length} üretim sürüyor` : 'Üretimler'}
      </button>
      <style>{'@keyframes jobslide{0%{transform:translateX(-110%)}100%{transform:translateX(320%)}}'}</style>
    </div>
  )
}
