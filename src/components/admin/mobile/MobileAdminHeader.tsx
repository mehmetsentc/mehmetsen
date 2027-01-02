'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ArrowLeft, Bell, Search } from 'lucide-react'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { isMobileRoot } from '@/lib/mobileAdminRules'
import { useMobileAdmin } from './MobileAdminContext'
import { mobileTitle } from './mobileTitles'
import { cn } from '@/lib/utils'

const NESTED_TITLES: { prefix: string; title: string; backHref: string }[] = [
  { prefix: '/admin/crawler/raw-articles', title: 'Ham Haberler', backHref: '/admin/menu' },
  { prefix: '/admin/crawler/clusters', title: 'Aynı Olay Haberleri', backHref: '/admin/crawler' },
  { prefix: '/admin/crawler/queue', title: 'AI Öncesi Seçim', backHref: '/admin/crawler' },
  { prefix: '/admin/crawler/ai-dispatch', title: 'Otomatik AI Yazımı', backHref: '/admin/crawler' },
  { prefix: '/admin/crawler/health', title: 'Toplama Durumu', backHref: '/admin/crawler' },
  { prefix: '/admin/crawler', title: 'Haber Toplama', backHref: '/admin/menu' },
  { prefix: '/admin/inbox', title: 'Mail Kutusu', backHref: '/admin/menu' },
  { prefix: '/admin/submissions', title: 'Gönderiler', backHref: '/admin/menu' },
  { prefix: '/admin/is-ilanlari', title: 'İş İlanları', backHref: '/admin/menu' },
  { prefix: '/admin/job-classifieds', title: 'İş Kariyer', backHref: '/admin/menu' },
  { prefix: '/admin/archive', title: 'Arşiv', backHref: '/admin/menu' },
  { prefix: '/admin/videos', title: 'Videolar', backHref: '/admin/menu' },
  { prefix: '/admin/media-studio', title: 'Medya Stüdyosu', backHref: '/admin/menu' },
  { prefix: '/admin/newsroom', title: 'AI Newsroom', backHref: '/admin/menu' },
  { prefix: '/admin/ai-editors', title: 'AI Editörler', backHref: '/admin/menu' },
  { prefix: '/admin/ai-usage', title: 'AI Maliyet', backHref: '/admin/menu' },
  { prefix: '/admin/ai', title: 'AI Asistan', backHref: '/admin/menu' },
  { prefix: '/admin/seo', title: 'SEO', backHref: '/admin/menu' },
  { prefix: '/admin/social', title: 'Sosyal Medya', backHref: '/admin/social/shares' },
  { prefix: '/admin/newsletter', title: 'E-posta Bülteni', backHref: '/admin/menu' },
  { prefix: '/admin/ads', title: 'Reklamlar', backHref: '/admin/menu' },
  { prefix: '/admin/analytics', title: 'Analitik', backHref: '/admin/menu' },
  { prefix: '/admin/most-read', title: 'En Çok Okunanlar', backHref: '/admin/menu' },
  { prefix: '/admin/categories', title: 'Kategoriler', backHref: '/admin/menu' },
  { prefix: '/admin/editors', title: 'Editörler', backHref: '/admin/menu' },
  { prefix: '/admin/authors', title: 'Yazarlar', backHref: '/admin/menu' },
  { prefix: '/admin/users', title: 'Kullanıcılar', backHref: '/admin/menu' },
  { prefix: '/admin/api-merkezi', title: 'API Merkezi', backHref: '/admin/menu' },
  { prefix: '/admin/settings', title: 'Global Ayarlar', backHref: '/admin/menu' },
  { prefix: '/admin/cron', title: 'Cron İzleme', backHref: '/admin/menu' },
  { prefix: '/admin/reports', title: 'Raporlar', backHref: '/admin/menu' },
]

function resolveNestedMeta(pathname: string): { title: string; backHref: string } | null {
  for (const entry of NESTED_TITLES) {
    if (pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`)) {
      return { title: entry.title, backHref: entry.backHref }
    }
  }
  // Fallback: any other /admin/* nested screen
  if (pathname.startsWith('/admin/') && pathname !== '/admin') {
    const segment = pathname.split('/').filter(Boolean).pop() ?? 'Sayfa'
    const title = segment
      .split('-')
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
      .join(' ')
    return { title, backHref: '/admin/menu' }
  }
  return null
}

const iconBtn = 'relative flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-[rgb(var(--color-text))]'

/** `page`: kabuğun tek menü tanımından gelen sayfa adı; kök ekranlarda sekmenin adı yazar. */
export function MobileAdminHeader({ page, search = '' }: { page?: string | null; search?: string } = {}) {
  const { user, roleLabel } = useCmsAuth()
  const { hideChrome, pendingBadge, openSearch, openNotif } = useMobileAdmin()
  const pathname = usePathname()
  const router = useRouter()

  if (hideChrome) return null

  const onMenu = pathname === '/admin/menu'
  const inHub = onMenu && search.includes('bolum=')
  const nested = onMenu ? { title: 'Yönetim', backHref: inHub ? '/admin/menu' : '/admin' } : isMobileRoot(pathname) ? null : resolveNestedMeta(pathname)
  const title = mobileTitle(pathname, search) ?? page ?? nested?.title ?? 'NaHaber'
  const initial = user?.displayName?.[0]?.toUpperCase() ?? user?.email?.[0]?.toUpperCase() ?? 'N'

  return (
    <header
      className="sticky top-0 z-30 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] lg:hidden"
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
    >
      <div className="mx-auto flex min-h-14 max-w-2xl items-center gap-0.5 pl-4 pr-2">
        {nested ? (
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? router.back() : router.push(nested.backHref))}
            className={cn(iconBtn, '-ml-3')}
            aria-label="Geri"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
        ) : null}
        <p role="heading" aria-level={1} className={cn('line-clamp-2 min-w-0 flex-1 font-semibold leading-tight text-[rgb(var(--color-text))]', title.length > 22 ? 'text-[17px] max-[374px]:text-[15px]' : 'text-[20px]')}>
          {title}
        </p>
        <button type="button" onClick={openSearch} className={iconBtn} aria-label="Ara">
          <Search className="h-5 w-5" />
        </button>
        <button type="button" onClick={openNotif} className={iconBtn} aria-label={pendingBadge > 0 ? `Bildirimler, ${pendingBadge} onay bekliyor` : 'Bildirimler'}>
          <Bell className="h-5 w-5" />
          {pendingBadge > 0 ? <span aria-hidden className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full border-2 border-[rgb(var(--color-card))] bg-[#EDB64F]" /> : null}
        </button>
        {onMenu ? null : (
          <Link href="/admin/menu" className="flex h-11 w-11 shrink-0 items-center justify-center" title={roleLabel} aria-label="Profil ve yönetim">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[rgb(var(--color-brand))] text-[13px] font-semibold text-white">{initial}</span>
          </Link>
        )}
      </div>
    </header>
  )
}
