'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { AdminNavTab } from '@/lib/admin/adminNav'
import { MSheet } from './mobileUi'

/** Telefonda alanın alt bölümleri: yatay sekme zinciri yerine tek düğme ve liste. */
export function MobileSectionPicker({ label, tabs, active }: { label: string; tabs: AdminNavTab[]; active: AdminNavTab | null }) {
  const [open, setOpen] = useState(false)
  if (tabs.length < 2) return null
  return (
    <div className="border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] lg:hidden">
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open} className="mx-auto flex h-11 w-full max-w-2xl items-center gap-2 px-4 text-left text-[14px]">
        <span className="text-[rgb(var(--color-muted))]">{label}</span>
        <span className="min-w-0 flex-1 truncate font-semibold text-[rgb(var(--color-text))]">{active?.label ?? 'Bölüm seç'}</span>
        <ChevronDown aria-hidden className="h-4 w-4 text-[rgb(var(--color-muted))]" />
      </button>
      {open ? (
        <MSheet title={label} onClose={() => setOpen(false)}>
          <nav aria-label={label} className="divide-y divide-[rgb(var(--color-border))]">
            {tabs.map((t) => (
              <Link key={t.id} href={t.href} onClick={() => setOpen(false)} aria-current={active?.id === t.id ? 'page' : undefined} className={cn('flex min-h-12 items-center justify-between text-[15px]', active?.id === t.id && 'font-semibold')}>
                {t.label}
                {active?.id === t.id ? <Check aria-hidden className="h-4 w-4" /> : null}
              </Link>
            ))}
          </nav>
        </MSheet>
      ) : null}
    </div>
  )
}
