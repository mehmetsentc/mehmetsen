'use client'

import { cn } from '@/lib/utils'

/** Ekran içi sekmeler; sayı okunamadıysa «—» gösterilir. */
export function MTabs<T extends string>({ label, tabs, value, onChange }: { label: string; tabs: ReadonlyArray<{ id: T; label: string; count?: number | null }>; value: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-2">
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)} className={cn('flex min-h-11 min-w-0 flex-auto items-center justify-center gap-1 rounded-xl px-2 text-[14px]', value === t.id ? 'bg-[rgb(var(--color-brand))] font-semibold text-white' : 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text))]')}>
          <span className="truncate">{t.label}</span>
          {t.count ? <span className="tabular-nums text-[13px]">{t.count}</span> : null}
        </button>
      ))}
    </div>
  )
}
