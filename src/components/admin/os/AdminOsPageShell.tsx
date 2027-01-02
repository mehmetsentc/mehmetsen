'use client'

import Link from 'next/link'
import type { LucideIcon } from 'lucide-react'
import { AlertTriangle, Inbox } from 'lucide-react'
import { CMSHeader } from '@/components/admin/CMSHeader'
import { cn } from '@/lib/utils'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { STUDIO_CONTENT, STUDIO_WORK } from '@/components/media-studio/shell/layout'

export function AdminOsPageShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string
  subtitle?: string
  actions?: React.ReactNode
  children: React.ReactNode
}) {
  const { active, work } = useStudioShell()
  return (
    <div className={active && work ? 'mobile-touch lg:h-full' : 'mobile-touch'}>
      <CMSHeader title={title} subtitle={subtitle} actions={actions} />
      <div className={cn(active && work ? STUDIO_WORK : cn('space-y-4', active ? STUDIO_CONTENT : 'p-4 md:p-6'))}>{children}</div>
    </div>
  )
}

export function AdminOsEmptyState({
  title,
  description,
  icon: Icon = Inbox,
  href,
  hrefLabel,
}: {
  title: string
  description: string
  icon?: LucideIcon
  href?: string
  hrefLabel?: string
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-6 py-16 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))]">
        <Icon className="h-6 w-6" />
      </div>
      <h2 className="text-base font-semibold text-[rgb(var(--color-text))]">{title}</h2>
      <p className="mt-2 max-w-md text-sm text-[rgb(var(--color-muted))]">{description}</p>
      {href && hrefLabel ? (
        <Link
          href={href}
          className="mt-5 rounded-lg bg-[rgb(var(--color-brand))] px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
        >
          {hrefLabel}
        </Link>
      ) : null}
    </div>
  )
}

export function AdminOsErrorState({
  title = 'Modül yüklenemedi',
  description,
  onRetry,
}: {
  title?: string
  description: string
  onRetry?: () => void
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-red-500/30 bg-red-500/5 px-6 py-12 text-center">
      <AlertTriangle className="mb-3 h-7 w-7 text-red-500" />
      <h2 className="text-base font-semibold text-[rgb(var(--color-text))]">{title}</h2>
      <p className="mt-2 max-w-md text-sm text-[rgb(var(--color-muted))]">{description}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-lg border border-[rgb(var(--color-border))] px-4 py-2 text-sm text-[rgb(var(--color-text))] hover:bg-slate-50"
        >
          Yeniden dene
        </button>
      ) : null}
    </div>
  )
}

export function AdminOsMetricGrid({
  items,
}: {
  /** `href` isteğe bağlıdır: verilirse kart, aynı görünümle ilgili ekrana giden bağlantı olur. */
  items: Array<{ label: string; value: string; hint?: string; tone?: 'default' | 'ok' | 'warn' | 'ai'; href?: string }>
}) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
      {items.map((item) => {
        const body = (
          <>
            <p className="text-[11px] font-medium uppercase tracking-wide text-[rgb(var(--color-muted))]">{item.label}</p>
            <p
              className={cn(
                'mt-1 font-bold tabular-nums text-[rgb(var(--color-text))] [overflow-wrap:anywhere]',
                // Sayı değil de uzun bir metinse karttan taşmasın
                item.value.length > 12 ? 'text-sm leading-7' : 'text-xl',
                item.tone === 'ok' && 'text-emerald-600',
                item.tone === 'warn' && 'text-amber-600',
                item.tone === 'ai' && 'text-violet-600'
              )}
            >
              {item.value}
            </p>
            {item.hint ? <p className="mt-1 text-[11px] text-[rgb(var(--color-muted))]">{item.hint}</p> : null}
          </>
        )
        return item.href ? (
          <Link
            key={item.label}
            href={item.href}
            className="block rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-4 py-3 hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-brand))]"
          >
            {body}
          </Link>
        ) : (
          <div
            key={item.label}
            className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-4 py-3"
          >
            {body}
          </div>
        )
      })}
    </div>
  )
}
