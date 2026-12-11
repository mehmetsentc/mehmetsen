'use client'

/**
 * MEDYA STÜDYOSU — ortak yerleşim (CapCut gibi): üstte araç sekmeleri (KurguEditor), altında
 * solda dikey KATEGORİ YAN MENÜSÜ, sağda içerik. Bütün araçlar (Medya, Ses, Metin, Çıkartma, Efekt,
 * Şablon, Avatar) aynı yan menüyü kullanır: aynı hiza, aynı genişlik, yatay taşma yok.
 */
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type SideItem<T extends string> = { id: T; label: string; count?: number | null; icon?: ReactNode }

export function StudioSide<T extends string>({
  items,
  value,
  onChange,
  children,
  label = 'Kategoriler',
  footer,
}: {
  items: Array<SideItem<T>>
  value: T
  onChange: (v: T) => void
  children: ReactNode
  label?: string
  footer?: ReactNode
}) {
  return (
    <div className="flex h-full min-h-0">
      <nav aria-label={label} className="flex w-[88px] shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))]/60 p-1 2xl:w-[104px]">
        {items.map((it) => {
          const on = it.id === value
          return (
            <button
              key={it.id}
              type="button"
              aria-current={on ? 'true' : undefined}
              onClick={() => onChange(it.id)}
              title={it.label}
              className={cn(
                'relative flex w-full items-center gap-1 rounded-md px-2 py-1.5 text-left text-[11.5px] font-semibold leading-tight',
                on ? 'bg-[rgb(var(--color-card))] text-[rgb(var(--color-text))] shadow-sm' : 'text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-card))]/70 hover:text-[rgb(var(--color-text))]',
              )}
            >
              {on ? <span className="absolute inset-y-1 left-0 w-[3px] rounded-full bg-cyan-500 dark:bg-cyan-400" aria-hidden="true" /> : null}
              {it.icon ? <span className="shrink-0">{it.icon}</span> : null}
              <span className="min-w-0 flex-1 break-words">{it.label}</span>
              {it.count != null ? <span className="shrink-0 text-[10px] font-medium opacity-60">{it.count}</span> : null}
            </button>
          )
        })}
        {footer ? <div className="mt-auto pt-1">{footer}</div> : null}
      </nav>
      <div className="min-w-0 flex-1 overflow-y-auto">{children}</div>
    </div>
  )
}
