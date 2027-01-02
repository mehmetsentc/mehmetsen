'use client'

/** Mobil yönetimin ortak parçaları: bölüm başlığı, gezinme satırı, alt pencere. */
import { useEffect, type ReactNode } from 'react'
import Link from 'next/link'
import { ChevronRight, X, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export const M_PRIMARY = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-[10px] bg-[rgb(var(--color-brand))] px-4 text-[15px] font-semibold text-white active:opacity-85 disabled:opacity-50'
export const M_SECONDARY = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-[10px] bg-[rgb(var(--color-surface))] px-4 text-[15px] font-semibold text-[rgb(var(--color-text))] active:opacity-80 disabled:opacity-50'
export const M_CARD = 'rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]'

export function MSection({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex min-h-6 items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold text-[rgb(var(--color-text))]">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function MRow({ href, icon: Icon, title, desc, tone = 'info', trailing }: { href: string; icon: LucideIcon; title: string; desc?: string; tone?: 'info' | 'warn' | 'ok' | 'err'; trailing?: ReactNode }) {
  return (
    <Link href={href} className={cn(M_CARD, 'flex min-h-[60px] items-center gap-3 px-3 py-2.5 active:bg-[rgb(var(--color-surface))]')}>
      <Icon aria-hidden className={cn('h-5 w-5 shrink-0', tone === 'warn' ? 'text-amber-600 dark:text-[#EDB64F]' : tone === 'ok' ? 'text-emerald-600 dark:text-[#39B98A]' : tone === 'err' ? 'text-red-600 dark:text-red-400' : 'text-[rgb(var(--text-link))]')} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium leading-snug text-[rgb(var(--color-text))]">{title}</span>
        {desc ? <span className="block text-[13px] leading-snug text-[rgb(var(--color-muted))]">{desc}</span> : null}
      </span>
      {trailing}
      <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-[rgb(var(--color-muted))]" />
    </Link>
  )
}

/** Alt pencere: Esc ve karartma kapatır, arka plan kaymaz. */
export function MSheet({ title, onClose, children, footer, full }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; /** Tam ekran form (filtre) */ full?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-[70] lg:hidden" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Kapat" className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className={cn('absolute inset-x-0 bottom-0 mx-auto flex max-w-2xl flex-col text-[rgb(var(--color-text))]', full ? 'top-0 bg-[rgb(var(--color-bg))] pt-[env(safe-area-inset-top)]' : 'max-h-[88dvh] rounded-t-2xl bg-[rgb(var(--color-card))]')}>
        <div className={cn('flex items-center justify-between gap-3 pl-4 pr-2', full ? 'h-14 shrink-0 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]' : 'pt-2')}>
          <h3 className="line-clamp-2 text-[17px] font-semibold">{title}</h3>
          <button type="button" onClick={onClose} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px]" aria-label="Kapat">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
        <div className="border-[rgb(var(--color-border))] px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] [&:not(:empty)]:border-t [&:not(:empty)]:pt-3">{footer}</div>
      </div>
    </div>
  )
}

/** Açıklama kutusu: bilgi renginde başlık, altında tek cümle. */
export function MInfo({ title, children, tone = 'info' }: { title: string; children?: ReactNode; tone?: 'info' | 'warn' | 'ok' }) {
  return (
    <div className="rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 py-2.5">
      <p className={cn('text-[15px] font-semibold', tone === 'warn' ? 'text-amber-800 dark:text-[#EDB64F]' : tone === 'ok' ? 'text-emerald-700 dark:text-[#39B98A]' : 'text-[rgb(var(--text-link))]')}>{title}</p>
      {children ? <div className="mt-0.5 text-[14px] leading-snug text-[rgb(var(--color-muted))]">{children}</div> : null}
    </div>
  )
}

/** Paylaşım adımı: «2 / 4 · Post şablonu» ve kırmızı ilerleme çizgisi. */
export function MSteps({ at, of = 4, label }: { at: number; of?: number; label: string }) {
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-semibold text-[rgb(var(--color-muted))]">{at} / {of} · <span>{label}</span></p>
      <div role="progressbar" aria-label={`${of} adımın ${at}. adımı`} aria-valuemin={1} aria-valuemax={of} aria-valuenow={at} className="h-1 overflow-hidden rounded-full bg-[rgb(var(--color-surface))]">
        <div className="h-full bg-[rgb(var(--color-brand))]" style={{ width: `${(at / of) * 100}%` }} />
      </div>
    </div>
  )
}

export function MSwitch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={cn(M_CARD, 'flex min-h-14 w-full items-center justify-between gap-3 px-3 text-left text-[15px]')}>
      {label}
      <span aria-hidden className={cn('flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors', checked ? 'justify-end bg-[rgb(var(--color-brand))]' : 'bg-[rgb(var(--color-border))]')}>
        <span className="h-6 w-6 rounded-full bg-white" />
      </span>
    </button>
  )
}

/** Ekranın ana eylemi: altta sabit; taşıyan kutu `pb-28` bırakır. */
export const M_BAR = 'fixed inset-x-0 bottom-0 z-30 border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-[max(1rem,calc((100vw-42rem)/2+1rem))] pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]'
export const M_CHIP = 'inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl px-4 text-[14px]'
export const mChip = (on: boolean) => cn(M_CHIP, on ? 'bg-[rgb(var(--color-brand))] font-semibold text-white' : 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text))]')
