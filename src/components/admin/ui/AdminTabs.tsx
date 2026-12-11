'use client'

/**
 * YÖNETİM SEKMELERİ (Aralık 2026) — tüm liste sayfalarında aynı iki katlı düzen:
 *   AdminTabs    : ana sekmeler, alt çizgili, sakin (seçili = metin rengi + ince kırmızı çizgi)
 *   AdminSubTabs : seçili ana sekmenin alt sekmeleri, küçük ve gri zeminli bölmeli grup
 * Renkli dolu hap yok; sayılar nötr, yalnız «dikkat» sayısı (ör. onay bekleyen) amber.
 */
import { cn } from '@/lib/utils'

export type AdminTabItem<K extends string> = {
  id: K
  label: string
  count?: number | null
  /** sayı dikkat istiyorsa (onay bekleyen vb.) amber gösterilir */
  attention?: boolean
  title?: string
}

function Count({ n, attention, active }: { n: number; attention?: boolean; active?: boolean }) {
  return (
    <span
      className={cn(
        'rounded-full px-1.5 py-px text-[10px] font-semibold tabular-nums',
        attention ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300' : active ? 'bg-slate-500/15 text-[rgb(var(--color-text))]' : 'bg-slate-500/10 text-[rgb(var(--color-muted))]',
      )}
    >
      {n.toLocaleString('tr-TR')}
    </span>
  )
}

export function AdminTabs<K extends string>({ items, value, onChange, right, className }: { items: AdminTabItem<K>[]; value: K; onChange: (id: K) => void; right?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-end gap-4 border-b border-[rgb(var(--color-border))]', className)}>
      <div role="tablist" className="-mb-px flex min-w-0 flex-1 gap-1 overflow-x-auto scrollbar-hide">
        {items.map((t) => {
          const on = t.id === value
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={on}
              aria-label={t.label}
              title={t.title}
              onClick={() => onChange(t.id)}
              className={cn(
                'flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 pb-2.5 pt-1 text-sm transition-colors',
                on ? 'border-red-500 font-semibold text-[rgb(var(--color-text))]' : 'border-transparent font-medium text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]',
              )}
            >
              {t.label}
              {t.count ? <Count n={t.count} attention={t.attention} active={on} /> : null}
            </button>
          )
        })}
      </div>
      {right ? <div className="flex shrink-0 items-center gap-2 pb-2">{right}</div> : null}
    </div>
  )
}

export function AdminSubTabs<K extends string>({ items, value, onChange, className }: { items: AdminTabItem<K>[]; value: K; onChange: (id: K) => void; className?: string }) {
  return (
    <div role="tablist" className={cn('inline-flex max-w-full gap-0.5 overflow-x-auto rounded-lg bg-slate-500/[0.07] p-0.5 scrollbar-hide', className)}>
      {items.map((t) => {
        const on = t.id === value
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={on}
            aria-label={t.label}
            title={t.title}
            onClick={() => onChange(t.id)}
            className={cn(
              'flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1 text-xs transition-colors',
              on ? 'bg-[rgb(var(--color-card))] font-semibold text-[rgb(var(--color-text))] shadow-sm dark:bg-white/10' : 'font-medium text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]',
            )}
          >
            {t.label}
            {t.count != null && t.count > 0 ? <Count n={t.count} attention={t.attention} active={on} /> : null}
          </button>
        )
      })}
    </div>
  )
}

/** Sayfa araç çubuğundaki giriş / seçim kutuları için ortak, sakin stil. */
export const ADMIN_FIELD =
  'h-9 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 text-sm text-[rgb(var(--color-text))] placeholder:text-[rgb(var(--color-muted))] focus:outline-none focus:ring-2 focus:ring-slate-400/40'
