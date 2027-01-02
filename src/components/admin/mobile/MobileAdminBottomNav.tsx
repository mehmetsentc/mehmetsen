'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Clapperboard, Home, Newspaper, Plus, Send } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { useMobileAdmin } from './MobileAdminContext'
import { isMobileTask, isTabActive } from '@/lib/mobileAdminRules'

/** Beş sabit sekme; her ekranda aynı yerde. Yalnız tam ekran akışlarda (düzenleyici, inceleme, paylaşım) gizlenir. */
const TABS = [
  { id: 'home', href: '/admin', label: 'Bugün', icon: Home, exact: true, also: [] as string[] },
  { id: 'news', href: '/admin/news', label: 'Haberler', icon: Newspaper, also: ['/admin/approvals', '/admin/crawler/raw-articles', '/admin/planlananlar', '/admin/archive'] },
  { id: 'create', href: '/admin/olustur', label: 'Oluştur', icon: Plus, also: [] as string[] },
  { id: 'studio', href: '/admin/video', label: 'Stüdyo', icon: Clapperboard, also: ['/admin/videos', '/admin/media-studio', '/admin/kaydedilen-reels', '/admin/kart-studyosu', '/admin/ai-studyo', '/admin/karakter-studyosu', '/admin/liste-studyosu', '/admin/reklam-studyosu', '/admin/teknoloji-studyosu', '/admin/etkinlik-studyosu'] },
  { id: 'shares', href: '/admin/social/shares', label: 'Paylaşım', icon: Send, also: ['/admin/sosyal', '/admin/social'] },
] as const

export function MobileAdminBottomNav() {
  const pathname = usePathname()
  const { can } = useCmsAuth()
  const { pendingBadge, hideChrome } = useMobileAdmin()
  if (hideChrome || isMobileTask(pathname ?? '')) return null
  const tabs = TABS.filter((t) => (t.id === 'studio' ? can('social:view') || can('video:read') : t.id === 'create' ? can('news:create') || can('social:view') : true))

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] lg:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      aria-label="Ana bölümler"
    >
      <div className="mx-auto flex h-16 max-w-lg items-stretch px-1">
        {tabs.map((tab) => {
          const active = isTabActive(pathname, tab)
          const Icon = tab.icon
          const badge = tab.id === 'news' ? pendingBadge : 0
          return (
            <Link
              key={tab.id}
              href={tab.href}
              // Stüdyo paketi büyük: her ekranda önceden inmesin, dokununca insin.
              prefetch={tab.id === 'studio' ? false : undefined}
              aria-current={active ? 'page' : undefined}
              aria-label={badge > 0 ? `${tab.label}, ${badge} onay bekliyor` : undefined}
              className={cn(
                'relative flex min-w-0 flex-1 flex-col items-center justify-end gap-1 pb-2 text-[12px]',
                active ? 'font-semibold text-[rgb(var(--color-text))]' : 'font-medium text-[rgb(var(--color-muted))]'
              )}
            >
              {tab.id === 'create' ? (
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[rgb(var(--color-brand))] text-white">
                  <Icon className="h-5 w-5" strokeWidth={2.5} aria-hidden />
                </span>
              ) : (
                <span className="flex h-7 w-12 items-center justify-center">
                  {/* PDF: zemin yok, etkin simge kırmızı. Simge 3:1 kontrast için markanın bir ton açığıdır. */}
                  <Icon className="h-6 w-6" strokeWidth={active ? 2.2 : 1.8} stroke={active ? 'rgb(var(--m-nav-active))' : 'currentColor'} aria-hidden />
                </span>
              )}
              <span className="max-w-full truncate leading-none">{tab.label}</span>
              {badge > 0 ? (
                <span aria-hidden className="absolute left-1/2 top-1.5 ml-2 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-[rgb(var(--color-card))] bg-[#EDB64F] px-1 text-[12px] font-bold leading-none text-black">
                  {badge > 99 ? '99+' : badge}
                </span>
              ) : null}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
