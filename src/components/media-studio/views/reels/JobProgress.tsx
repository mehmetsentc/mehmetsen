'use client'

/** Süren üretimin gerçek adımları: iş kimliği, iş başladığında yayılan olaydan; adımlar Üretim Merkezi ucundan okunur. */
import { useEffect, useState } from 'react'
import { Check, Circle, Loader2, Minus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { overallProgress, type JobStepState } from '@/lib/jobs/jobSteps'
import { Progress } from '../../ui'
import { useGorevTasks } from '../useGorevTasks'

const ICON: Record<JobStepState, typeof Check> = { wait: Circle, run: Loader2, done: Check, fail: X, skip: Minus }
const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`

/** `busy` sürerken başlayan ilk işin kimliği. */
export function useRunningJob(busy: boolean) {
  const [id, setId] = useState<string | null>(null)
  useEffect(() => {
    if (!busy) return
    setId(null)
    const on = (e: Event) => setId((x) => x ?? (e as CustomEvent<{ jobId?: string }>).detail?.jobId ?? null)
    window.addEventListener('nahaber:job-started', on)
    return () => window.removeEventListener('nahaber:job-started', on)
  }, [busy])
  return id
}

export function JobProgress({ jobId, title, hint }: { jobId: string | null; title: string; hint: string }) {
  const { tasks } = useGorevTasks(true)
  const [t0] = useState(() => Date.now())
  const [now, setNow] = useState(t0)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const steps = (jobId && tasks?.find((t) => t.id === jobId)?.steps) || null
  return (
    <div role="status" aria-live="polite" className="mx-auto flex w-full max-w-md flex-col justify-center gap-4 p-6">
      <div className="flex items-center gap-3">
        <Loader2 className="h-6 w-6 shrink-0 animate-spin text-[rgb(var(--color-brand))]" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="st-h2">{title}</p>
          <p className="st-meta">{hint}</p>
        </div>
        <span aria-hidden="true" className="text-[15px] font-semibold tabular-nums">{mmss(now - t0)}</span>
      </div>
      {steps?.steps.length ? (
        <>
          <Progress value={overallProgress(steps) * 100} label="Üretim ilerlemesi" />
          <ol className="space-y-2.5">
            {steps.steps.map((s) => {
              const Icon = ICON[s.state]
              return (
                <li key={s.id} className={cn('flex items-start gap-2.5 text-[14px]', s.state === 'wait' || s.state === 'skip' ? 'text-[rgb(var(--color-muted))]' : 'text-[rgb(var(--color-text))]', s.state === 'run' && 'font-semibold')}>
                  <Icon aria-hidden="true" className={cn('mt-0.5 h-4 w-4 shrink-0', s.state === 'run' && 'animate-spin text-[rgb(var(--color-brand))]', s.state === 'done' && 'text-[rgb(var(--st-ok))]', s.state === 'fail' && 'text-[rgb(var(--st-err))]')} />
                  <span className="min-w-0 flex-1">{s.label}{s.state === 'skip' ? ' · atlandı' : ''}{s.note ? <span className="st-meta block font-normal">{s.note}</span> : null}</span>
                  {s.state === 'run' && s.pct != null ? <span className="tabular-nums">%{Math.round(s.pct * 100)}</span> : null}
                </li>
              )
            })}
          </ol>
        </>
      ) : null}
      <p className="st-meta">Sayfadan ayrılabilirsiniz; üretim sunucuda sürer ve Üretim Merkezi’nde izlenir.</p>
    </div>
  )
}
