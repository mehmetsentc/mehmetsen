'use client'

/**
 * ÜÇ SÜTUNLU ÇALIŞMA YÜZEYİ — seçim · içerik · ayrıntı ve ana işlem (Master Talimat s.8–24 ve s.57–64).
 * 1024 px altında bölümler sırayla alt alta gelir; yatay taşma olmaz.
 */
import type { ReactNode } from 'react'
import { Lock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from './index'

export function Columns({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('grid items-start gap-4 lg:grid-cols-[240px_minmax(0,1fr)_280px] 2xl:grid-cols-[280px_minmax(0,1fr)_340px]', className)}>{children}</div>
}
export function Column({ title, action, children, footer, className, sticky }: { title: ReactNode; action?: ReactNode; children: ReactNode; footer?: ReactNode; className?: string; sticky?: boolean }) {
  return (
    <section className={cn('st-panel flex min-w-0 flex-col', sticky && 'lg:sticky lg:top-0', className)}>
      <div className="flex min-h-12 items-center gap-2 px-4 pt-3">
        <h2 className="st-h2 min-w-0 flex-1 truncate">{title}</h2>
        {action}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-4 pt-2">{children}</div>
      {footer ? <div className="border-t border-[rgb(var(--border-subtle))] p-4">{footer}</div> : null}
    </section>
  )
}
/** Ayrıntı satırı: «Hak: kaydı yok» gibi. Bilinmeyen değer 0 ya da boş yazılmaz, nedeniyle yazılır. */
export function Fact({ label, children, tone }: { label: string; children: ReactNode; tone?: 'warn' | 'err' | 'ok' }) {
  return (
    <div className={cn('st-fact', tone === 'warn' && 'bg-[rgb(var(--st-warn-soft))] text-[rgb(var(--st-warn))]', tone === 'err' && 'bg-[rgb(var(--st-err-soft))] text-[rgb(var(--st-err))]', tone === 'ok' && 'bg-[rgb(var(--st-ok-soft))] text-[rgb(var(--st-ok))]')}>
      <span className="font-semibold">{label}:</span> <span className="break-words">{children}</span>
    </div>
  )
}
/** Kilitli adım notu: ücretli ya da onay isteyen iş kendiliğinden başlamaz. */
export function LockNote({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-3">
      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" />
      <div className="min-w-0"><p className="text-[14px] font-semibold text-[rgb(var(--color-text))]">{title}</p><p className="st-meta">{children}</p></div>
    </div>
  )
}
/** Pasif işlemin nedeni düğmenin altında yazıyla durur (yalnız ipucu yetmez). */
export function ReasonButton({ reason, className, ...rest }: Parameters<typeof Button>[0] & { reason?: string | null }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Button {...rest} disabled={rest.disabled || Boolean(reason)} className="w-full" />
      {reason ? <p role="note" className="st-meta">{reason}</p> : null}
    </div>
  )
}
