'use client'

/** KURGU V2 — özellik panelinin küçük denetimleri. */
import { useEffect, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

const MUTED = 'text-[rgb(var(--color-muted))]'

/** Sürgü + sayı kutusu. `k`: ekranda gösterilen çarpan (0,5 → %50 için 100). */
export function Range({ label, value, min, max, step, onChange, k = 1, digits = 0, unit = '', disabled }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; k?: number; digits?: number; unit?: string; disabled?: boolean }) {
  const show = (v: number) => (v * k).toFixed(digits).replace('.', ',')
  const [text, setText] = useState<string | null>(null)
  useEffect(() => setText(null), [value])
  const commit = () => {
    if (text === null) return
    const n = Number(text.replace(',', '.'))
    setText(null)
    if (text.trim() && Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n / k)))
  }
  return (
    <div className={cn('min-w-0', disabled && 'opacity-50')}>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[13px] text-[rgb(var(--color-body))]">{label}</span>
        <span className="flex shrink-0 items-center gap-1">
          <input
            type="text"
            inputMode="decimal"
            aria-label={`${label}, sayı`}
            disabled={disabled}
            value={text ?? show(value)}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setText(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            className="st-input h-8 w-16 px-2 text-right text-[13px] tabular-nums"
          />
          {unit ? <span className={cn('w-5 text-[12px]', MUTED)}>{unit}</span> : null}
        </span>
      </div>
      <input type="range" aria-label={label} aria-valuetext={`${show(value)}${unit}`} disabled={disabled} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="st-range mt-1.5 block" />
    </div>
  )
}

/** Açık / kapalı durumu seçim değişince korunur. */
const memory = new Map<string, boolean>()
export function Group({ id, title, open = false, action, children }: { id: string; title: string; open?: boolean; action?: ReactNode; children: ReactNode }) {
  const [on, setOn] = useState(memory.get(id) ?? open)
  return (
    <section className="border-b border-[rgb(var(--border-subtle))] last:border-0">
      <div className="flex min-h-11 items-center gap-2 pr-3">
        <button type="button" aria-expanded={on} onClick={() => (memory.set(id, !on), setOn(!on))} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 pl-4 text-left text-[14px] font-semibold text-[rgb(var(--color-text))]">
          <ChevronDown aria-hidden="true" className={cn('h-4 w-4 shrink-0 transition-transform', MUTED, !on && '-rotate-90')} />
          <span className="truncate">{title}</span>
        </button>
        {on ? action : null}
      </div>
      {on ? <div className="flex flex-col gap-4 px-4 pb-4">{children}</div> : null}
    </section>
  )
}
export function TextButton({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="h-8 shrink-0 whitespace-nowrap rounded-md px-2 text-[13px] font-semibold text-[rgb(var(--st-brand-ink))] hover:underline disabled:opacity-45 disabled:no-underline">
      {children}
    </button>
  )
}
/** Eşit genişlikte seçenekler (dar panelde taşmaz). */
export function Choice<T extends string | number>({ options, value, onChange, label, cols }: { options: ReadonlyArray<readonly [T, string]>; value: T | null; onChange: (v: T) => void; label: string; cols: number }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-1 rounded-lg bg-[rgb(var(--color-surface))] p-1" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {options.map(([v, l]) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)} className={cn('h-8 whitespace-nowrap rounded-md px-1 text-[13px] font-semibold', v === value ? 'bg-[rgb(var(--color-card))] text-[rgb(var(--color-text))] shadow-sm dark:bg-[rgb(var(--border-default))]' : 'text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--color-text))]')}>
          {l}
        </button>
      ))}
    </div>
  )
}
