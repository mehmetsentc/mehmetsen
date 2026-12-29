'use client'

import { useEffect, useRef } from 'react'
import { AlertTriangle, CheckCircle2, Clock, HelpCircle, Loader2, MinusCircle, X, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { PROVIDERS, type ProviderId } from '@/lib/social/providers/registry'
import { CONNECTION_LABEL, TOKEN_LABEL, type ConnectionState, type TokenHealth } from '@/lib/social/providers/health'

export const card = 'rounded-[14px] border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]'
export const input =
  'h-10 w-full rounded-[10px] border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 text-sm text-[rgb(var(--color-text))] placeholder:text-[rgb(var(--color-muted))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[rgb(var(--color-brand))]'
const btnBase =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-[10px] px-4 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--color-brand))] disabled:cursor-not-allowed disabled:opacity-50'
export const btn = `${btnBase} border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]`
export const btnPrimary = `${btnBase} bg-[rgb(var(--color-brand))] text-white hover:bg-[rgb(var(--brand-600))]`
export const btnDanger = `${btnBase} border border-red-300 text-red-700 hover:bg-red-50`

const MARK: Record<ProviderId, { letter: string; cls: string }> = {
  instagram: { letter: 'IG', cls: 'bg-gradient-to-br from-amber-400 via-pink-500 to-purple-600 text-white' },
  facebook: { letter: 'f', cls: 'bg-[#1877F2] text-white' },
  threads: { letter: '@', cls: 'bg-neutral-900 text-white' },
  whatsapp: { letter: 'W', cls: 'bg-[#128C7E] text-white' },
  tiktok: { letter: '♪', cls: 'bg-neutral-900 text-white' },
  x: { letter: 'X', cls: 'bg-neutral-900 text-white' },
  youtube: { letter: '▶', cls: 'bg-[#FF0000] text-white' },
}

export function ProviderMark({ id, size = 'md' }: { id: ProviderId; size?: 'md' | 'lg' }) {
  const m = MARK[id]
  return (
    <span aria-hidden className={cn('inline-flex shrink-0 items-center justify-center rounded-lg font-black leading-none', size === 'lg' ? 'h-11 w-11 text-base' : 'h-6 w-6 text-[10px]', m.cls)}>
      {m.letter}
    </span>
  )
}
export const providerName = (id: ProviderId) => PROVIDERS[id].name

export type Tone = 'ok' | 'warn' | 'bad' | 'off' | 'unknown'
const TONE: Record<Tone, { cls: string; Icon: LucideIcon }> = {
  ok: { cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300', Icon: CheckCircle2 },
  warn: { cls: 'bg-amber-50 text-amber-900 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300', Icon: AlertTriangle },
  bad: { cls: 'bg-red-50 text-red-800 ring-red-200 dark:bg-red-500/15 dark:text-red-300', Icon: AlertTriangle },
  off: { cls: 'bg-slate-100 text-slate-700 ring-slate-200', Icon: MinusCircle },
  unknown: { cls: 'bg-slate-100 text-slate-700 ring-slate-200', Icon: HelpCircle },
}

/** Durum yalnız renkle anlatılmaz: simge ve metin birlikte. */
export function Pill({ tone, children, title }: { tone: Tone; children: React.ReactNode; title?: string }) {
  const { cls, Icon } = TONE[tone]
  return (
    <span title={title} className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset', cls)}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {children}
    </span>
  )
}

const CONN_TONE: Record<ConnectionState, Tone> = { connected: 'ok', paused: 'off', reauth_required: 'bad', disconnected: 'off' }
const TOKEN_TONE: Record<TokenHealth, Tone> = { valid: 'ok', no_expiry: 'ok', expiring: 'warn', expired: 'bad', rejected: 'bad', unknown: 'unknown', removed: 'off' }
export const ConnectionPill = ({ state }: { state: ConnectionState }) => <Pill tone={CONN_TONE[state]}>{CONNECTION_LABEL[state]}</Pill>
export const TokenPill = ({ state }: { state: TokenHealth }) => <Pill tone={TOKEN_TONE[state]}>{TOKEN_LABEL[state]}</Pill>

export const fmtDate = (ms: number | null, timeZone = 'Europe/Istanbul') => (ms ? new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone }).format(ms) : '—')

export function PageHead({ title, children, actions }: { title: string; children?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-bold tracking-tight text-[rgb(var(--color-text))] sm:text-2xl">{title}</h1>
        {children ? <p className="mt-1 max-w-[65ch] text-sm text-[rgb(var(--text-secondary))]">{children}</p> : null}
      </div>
      {actions}
    </header>
  )
}

export function Loading({ label = 'Yükleniyor' }: { label?: string }) {
  return (
    <p role="status" className="flex items-center gap-2 py-8 text-sm text-[rgb(var(--text-secondary))]">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> {label}
    </p>
  )
}

export function Notice({ tone, children, onClose }: { tone: 'ok' | 'bad' | 'info'; children: React.ReactNode; onClose?: () => void }) {
  const cls = tone === 'ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/40' : tone === 'bad' ? 'border-red-200 bg-red-50 text-red-900 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/40' : 'border-slate-200 bg-slate-50 text-slate-800'
  return (
    <div role={tone === 'bad' ? 'alert' : 'status'} className={cn('mb-4 flex items-start gap-3 rounded-[10px] border px-4 py-3 text-sm', cls)}>
      <div className="min-w-0 flex-1">{children}</div>
      {onClose ? (
        <button type="button" onClick={onClose} aria-label="Bildirimi kapat" className="-m-1 rounded p-1 hover:bg-black/5">
          <X className="h-4 w-4" aria-hidden />
        </button>
      ) : null}
    </div>
  )
}

export function Empty({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className={cn(card, 'flex flex-col items-center px-6 py-12 text-center')}>
      <Icon className="h-8 w-8 text-[rgb(var(--color-muted))]" aria-hidden />
      <h2 className="mt-3 text-base font-semibold">{title}</h2>
      {children ? <p className="mt-1 max-w-[50ch] text-sm text-[rgb(var(--text-secondary))]">{children}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

/** Yerel <dialog>: odak tuzağı, Esc ve arka plan kilidi tarayıcıdan gelir. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    return () => d?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      className="m-auto max-h-[min(88dvh,760px)] w-[min(94vw,640px)] overflow-y-auto rounded-[14px] border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-0 text-[rgb(var(--color-text))] shadow-xl backdrop:bg-slate-900/50"
    >
      <div className="sticky top-0 flex items-center justify-between gap-3 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-5 py-3">
        <h2 className="text-base font-bold">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Kapat" className="inline-flex h-10 w-10 items-center justify-center rounded-lg hover:bg-[rgb(var(--color-surface))]">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  )
}

/** Tarayıcı onay penceresi yerine iki adımlı düğme. */
export function TwoStep({ label, confirm, note, busy, armed, onArm, onConfirm, onCancel }: { label: string; confirm: string; note: string; busy: boolean; armed: boolean; onArm(): void; onConfirm(): void; onCancel(): void }) {
  if (!armed)
    return (
      <button type="button" className={btnDanger} onClick={onArm}>
        {label}
      </button>
    )
  return (
    <div className="rounded-[10px] border border-red-200 bg-red-50 p-3 text-sm text-red-900 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/40">
      <p>{note}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="inline-flex min-h-10 items-center rounded-[10px] bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50" disabled={busy} onClick={onConfirm}>
          {confirm}
        </button>
        <button type="button" className={btn} disabled={busy} onClick={onCancel}>
          Vazgeç
        </button>
      </div>
    </div>
  )
}
