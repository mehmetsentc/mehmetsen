'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { cn } from '@/lib/utils'
import { isScopedEditorSession } from '@/lib/cms/staffScopeClient'
import { newsDeskTab, type NewsDeskTab } from '@/lib/mobileAdminRules'
import { useMobileAdmin } from './MobileAdminContext'

const fmt = (n: number) => (n > 999 ? '999+' : String(n))

/** Haber masasının tek sekme satırı. Sayı yalnız okunduysa yazar. */
export function MobileNewsTabs({ active, aiCount }: { active?: NewsDeskTab; aiCount?: number }) {
  const params = useSearchParams()
  const { pendingBadge, rawCount } = useMobileAdmin()
  const current = active ?? newsDeskTab(params.get('filter'), params.get('queue'))
  const scoped = isScopedEditorSession()
  const tabs: Array<{ id: NewsDeskTab; label: string; href: string; count?: number | null }> = [
    ...(scoped ? [] : [
      { id: 'raw' as const, label: 'Ham', href: '/admin/news?filter=raw', count: rawCount },
      { id: 'ai' as const, label: 'AI', href: '/admin/news?filter=raw&queue=ai_queue', count: aiCount },
    ]),
    { id: 'pending', label: 'Onay', href: '/admin/news?filter=pending', count: pendingBadge || null },
    { id: 'published', label: 'Yayında', href: '/admin/news?filter=published' },
    { id: 'other', label: 'Diğer', href: '/admin/news?filter=draft' },
  ]
  return (
    <nav aria-label="Haber masası" className="flex gap-1.5">
      {tabs.map((t) => {
        const on = current === t.id
        return (
          <Link key={t.id} href={t.href} aria-current={on ? 'page' : undefined} className={cn('flex min-h-11 min-w-0 flex-auto items-center justify-center gap-1 rounded-[10px] px-1.5 text-[13px]', on ? 'bg-[rgb(var(--color-brand))] font-semibold text-white' : 'bg-[rgb(var(--color-surface))] font-medium text-[rgb(var(--color-text))]')}>
            <span>{t.label}</span>
            {t.count != null ? <span className={cn('tabular-nums', on ? 'text-white/85' : 'text-[rgb(var(--color-muted))]')}>{fmt(t.count)}</span> : null}
          </Link>
        )
      })}
    </nav>
  )
}
