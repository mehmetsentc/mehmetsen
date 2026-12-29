'use client'

/** Seslendirme Stüdyosu bölümlerinin ortak parçaları: bölüm başlığı, kaydet çubuğu, ses listesi, dinle düğmesi, kategori grubu. */
import { useEffect, useState, type ReactNode } from 'react'
import { ChevronDown, Loader2, Play, Square } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button, Note } from '../../ui'

export type Msg = { ok: boolean; text: string } | null

export function SectionHead({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <header className="flex items-start justify-between gap-3 max-sm:flex-wrap">
      <div className="min-w-0 max-w-2xl">
        <h2 className="st-h2">{title}</h2>
        <p className="st-meta mt-1">{text}</p>
      </div>
      {children ? <div className="flex shrink-0 items-center gap-2">{children}</div> : null}
    </header>
  )
}

/** Değişiklik varken ekranın altında kalır; yoksa yalnız son sonucu gösterir. `inline`: sağ sütunun altında hep durur. */
export function SaveBar({ dirty, text, saving, msg, action, inline, onSave, onReset }: { dirty: boolean; text?: string; saving: boolean; msg: Msg; action?: ReactNode; inline?: boolean; onSave: () => void; onReset?: () => void }) {
  if (!inline && !dirty && !msg) return null
  const note = <p className={cn('text-[13px]', inline ? '' : 'min-w-[180px] flex-1', msg ? (msg.ok ? 'text-[rgb(var(--st-ok))]' : 'text-[rgb(var(--st-err))]') : 'text-[rgb(var(--color-body))]')}>{msg?.text ?? (dirty ? text ?? 'Kaydedilmemiş değişiklik var.' : 'Kaydedilecek değişiklik yok.')}</p>
  if (inline)
    return (
      <div role="status" className="space-y-2">
        {note}
        {action}
        <Button variant="primary" busy={saving} disabled={!dirty} onClick={onSave} className="w-full">Ses planını kaydet</Button>
        {dirty && onReset ? <Button onClick={onReset} disabled={saving} className="w-full">Vazgeç</Button> : null}
      </div>
    )
  return (
    <div className="sticky bottom-3 z-20 max-md:bottom-20" role="status">
      <div className="st-panel flex flex-wrap items-center gap-3 px-4 py-3">
        {note}
        {action}
        {dirty ? (
          <>
            {onReset ? <Button onClick={onReset} disabled={saving}>Vazgeç</Button> : null}
            <Button variant="primary" busy={saving} onClick={onSave}>Kaydet</Button>
          </>
        ) : null}
      </div>
    </div>
  )
}

export function ListenButton({ state, label, disabled, onClick }: { state: 'idle' | 'loading' | 'playing'; label: string; disabled?: boolean; onClick: () => void }) {
  const Icon = state === 'loading' ? Loader2 : state === 'playing' ? Square : Play
  return (
    <button type="button" aria-label={state === 'idle' ? `${label}: dinle` : `${label}: durdur`} title={state === 'idle' ? 'Dinle' : 'Durdur'} disabled={disabled} onClick={onClick} className={cn('st-icon-btn h-10 w-10 shrink-0 border border-[rgb(var(--color-border))]', state !== 'idle' && 'border-[rgb(var(--color-brand))] text-[rgb(var(--st-brand-ink))]')}>
      <Icon className={cn(state === 'loading' && 'animate-spin')} aria-hidden="true" />
    </button>
  )
}

/** Açılır kategori grubu. Arama sırasında `force` ile hep açık. */
export function Group({ title, note, action, force, first, children }: { title: string; note?: string; action?: ReactNode; force?: boolean; first?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(!!first)
  const on = force || open
  useEffect(() => { if (first) setOpen(true) }, [first])
  return (
    <section className="border-b border-[rgb(var(--border-subtle))] last:border-b-0">
      <div className="flex min-h-14 items-center gap-2 px-4">
        <button type="button" aria-expanded={on} onClick={() => setOpen(!open)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 text-left">
          <ChevronDown className={cn('h-[18px] w-[18px] shrink-0 text-[rgb(var(--color-muted))] transition-transform', !on && '-rotate-90')} aria-hidden="true" />
          <span className="st-h3 truncate">{title}</span>
          {note ? <span className="st-meta shrink-0">{note}</span> : null}
        </button>
        {action}
      </div>
      {on ? <div className="divide-y divide-[rgb(var(--border-subtle))] border-t border-[rgb(var(--border-subtle))]">{children}</div> : null}
    </section>
  )
}

export const ErrNote = ({ text }: { text: string | null }) => (text ? <Note tone="err">{text}</Note> : null)
