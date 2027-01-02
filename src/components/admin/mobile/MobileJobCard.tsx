'use client'

import Link from 'next/link'
import type { TrackedJob } from '@/lib/reels/jobTracker'
import { cn } from '@/lib/utils'
import { M_CARD } from './mobileUi'

/** Bir işin gerçek ilerlemesi. Sunucu sayı vermiyorsa yüzde uydurulmaz; belirsiz gösterge döner. */
export function MobileJobCard({ job }: { job: TrackedJob }) {
  const p = job.progress
  const ok = p ? p.items.filter((i) => i.ok).length : 0
  const bad = p ? p.items.length - ok : 0
  const pct = p && p.total > 0 ? Math.round((p.items.length / p.total) * 100) : null
  const state = job.status === 'failed' ? job.error || 'Hata verdi' : p ? `${ok}/${p.total} hazır${bad ? ` · ${bad} yapılamadı` : ''}` : job.status === 'running' ? 'Sürüyor' : 'Bitti'
  return (
    <article className={cn(M_CARD, 'p-3')}>
      <Link href={job.href} className="block min-h-11">
        <p className="line-clamp-2 text-[15px] font-semibold leading-snug text-[rgb(var(--color-text))]">{job.subtitle ?? job.label}</p>
        <p className={cn('mt-0.5 text-[13px]', job.status === 'failed' ? 'text-red-700 dark:text-red-300' : 'text-[rgb(var(--color-muted))]')}>{job.subtitle ? `${job.label} · ${state}` : state}</p>
      </Link>
      {job.status === 'running' ? (
        <div role="progressbar" aria-label={job.subtitle ?? job.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? undefined} className="mt-2 h-1.5 overflow-hidden rounded-full bg-[rgb(var(--color-surface))]">
          <div className={cn('h-full rounded-full bg-[rgb(var(--text-link))]', pct === null && 'w-1/3 animate-pulse')} style={pct === null ? undefined : { width: `${Math.max(pct, 3)}%` }} />
        </div>
      ) : null}
      {p?.items.length ? (
        <ul className="mt-2 divide-y divide-[rgb(var(--color-border))] border-t border-[rgb(var(--color-border))]">
          {p.items.map((i) => (
            <li key={i.id}>
              <Link href={i.href ?? job.href} className="flex min-h-11 items-center justify-between gap-3 text-[13px]">
                <span className="line-clamp-2 text-[rgb(var(--color-text))]">{i.title ?? 'Başlıksız haber'}</span>
                <span className={cn('shrink-0', i.ok ? 'text-emerald-700 dark:text-[#39B98A]' : 'text-red-700 dark:text-red-300')}>{i.note ?? (i.ok ? 'hazır' : 'yapılamadı')}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  )
}
