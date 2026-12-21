'use client'

import Link from 'next/link'
import {
  Newspaper, Clock, Archive, Video, Images, BrainCircuit, Bot, Search, Share2,
  BarChart3, Users, UserCog, UserCheck, Settings, Mail, Inbox, ArrowLeft,
  Megaphone, Tag, LogOut, Flame, Briefcase, Timer, Coins, Radar, Clapperboard, Plus, Monitor, Network,
} from 'lucide-react'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { useAuth } from '@/hooks/useAuth'
import { CMS_ROLE_COLORS } from '@/types/cms'
import { cn } from '@/lib/utils'
import type { CmsPermission } from '@/types/cms'
import { isMediaStudioEnabled } from '@/media-studio/featureFlag'
import { MEDIA_STUDIO_HREF, MEDIA_STUDIO_LABEL, insertMediaStudioNav } from '@/media-studio/nav'
import { isAdminRouteAvailable } from '@/lib/admin/routeAvailability'

interface MenuItem {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  perm?: CmsPermission
}

interface MenuGroup {
  label: string
  items: MenuItem[]
}

/**
 * MOBILE-ADMIN-1 Faz 4 — screens built for phones first; everything else sits under
 * «Masaüstü araçları» (works, but is easier on a big screen).
 */
const MOBILE_READY: MenuItem[] = [
  { href: '/admin/news', label: 'Haberler', icon: Newspaper, perm: 'news:read' },
  { href: '/admin/news?filter=pending', label: 'Onay bekleyenler', icon: Clock, perm: 'news:read' },
  { href: '/admin/news/create', label: 'Hızlı haber', icon: Plus, perm: 'news:create' },
  { href: '/admin/social/shares', label: 'Paylaşım', icon: Share2, perm: 'news:read' },
  { href: '/admin/media-studio/reels', label: 'Reels stüdyosu', icon: Clapperboard, perm: 'video:read' },
  { href: '/admin/crawler/raw-articles', label: 'Ham Haberler', icon: Inbox, perm: 'news:read' },
]
const COVERED_BY_MOBILE = new Set(['/admin/approvals', '/admin/news'])

const GROUPS: MenuGroup[] = [
  {
    label: 'Haber Merkezi',
    items: [
      { href: '/admin/approvals', label: 'Onay Kuyruğu', icon: Clock, perm: 'news:read' },
      { href: '/admin/news', label: 'Tüm Haberler', icon: Newspaper, perm: 'news:read' },
      { href: '/admin/inbox', label: 'Mail Kutusu', icon: Mail, perm: 'news:read' },
      { href: '/admin/submissions', label: 'Okur Haberleri', icon: Inbox, perm: 'news:read' },
      { href: '/admin/job-classifieds', label: 'İş Kariyer', icon: Briefcase, perm: 'news:publish' },
      { href: '/admin/archive', label: 'Arşiv', icon: Archive, perm: 'news:read' },
      { href: '/admin/videos', label: 'Videolar', icon: Video, perm: 'video:read' },
    ],
  },
  {
    label: 'Yapay Zeka',
    items: [
      { href: '/admin/newsroom', label: 'AI Newsroom', icon: BrainCircuit, perm: 'ai:use' },
      { href: '/admin/ai-editors', label: 'AI Editörler', icon: Bot, perm: 'ai:use' },
      { href: '/admin/ai-usage', label: 'AI Maliyet', icon: Coins, perm: 'ai:use' },
      { href: '/admin/ai/news', label: 'AI Asistan', icon: Bot, perm: 'ai:use' },
      { href: '/admin/crawler', label: 'Haber Toplama', icon: Radar, perm: 'news:read' },
    ],
  },
  {
    label: 'Dağıtım',
    items: [
      { href: '/admin/seo', label: 'SEO', icon: Search, perm: 'seo:read' },
      { href: '/admin/social', label: 'Sosyal Medya', icon: Share2, perm: 'news:read' },
      { href: '/admin/newsletter', label: 'E-posta Bülteni', icon: Mail, perm: 'users:read' },
      { href: '/admin/ads', label: 'Reklamlar', icon: Megaphone, perm: 'seo:edit' },
      { href: '/admin/analytics', label: 'Analitik', icon: BarChart3, perm: 'analytics:read' },
      { href: '/admin/most-read', label: 'En Çok Okunanlar', icon: Flame, perm: 'analytics:read' },
    ],
  },
  {
    label: 'Yönetim',
    items: [
      { href: '/admin/categories', label: 'Kategoriler', icon: Tag, perm: 'news:read' },
      { href: '/admin/editors', label: 'Editörler', icon: UserCog, perm: 'editors:read' },
      { href: '/admin/authors', label: 'Yazarlar', icon: UserCheck, perm: 'authors:read' },
      { href: '/admin/users', label: 'Kullanıcılar', icon: Users, perm: 'users:read' },
      { href: '/admin/cron', label: 'Cron İzleme', icon: Timer, perm: 'cron:read' },
      { href: '/admin/settings', label: 'Global Ayarlar', icon: Settings, perm: 'system:settings' },
      ...(process.env.NEXT_PUBLIC_API_CENTER_ADMIN_ENABLED === 'true' ? [{ href: '/admin/api-merkezi', label: 'API Merkezi', icon: Network, perm: 'system:api_keys' as CmsPermission }] : []),
    ],
  },
]

export function MobileMenu() {
  const { user, role, roleLabel, can } = useCmsAuth()
  const { logout } = useAuth()

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-4">
      <div className="mb-5 flex items-center gap-3 rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[rgb(var(--color-brand))] text-base font-bold text-white">
          {user?.displayName?.[0]?.toUpperCase() ?? 'N'}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-[rgb(var(--color-text))]">
            {user?.displayName || user?.email || 'Editör'}
          </p>
          <span className={cn('mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-bold uppercase', CMS_ROLE_COLORS[role])}>
            {roleLabel}
          </span>
        </div>
      </div>

      <section className="mb-5">
        <h2 className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">Telefonda</h2>
        <div className="overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
          {MOBILE_READY.filter((i) => (!i.perm || can(i.perm)) && isAdminRouteAvailable(i.href)).map((item, idx) => {
            const Icon = item.icon
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn('flex min-h-12 items-center gap-3 px-4 py-3 active:bg-[rgb(var(--color-surface))]', idx > 0 && 'border-t border-[rgb(var(--color-border))]')}
              >
                <Icon className="h-4 w-4 text-[rgb(var(--color-brand))]" />
                <span className="flex-1 text-sm font-semibold text-[rgb(var(--color-text))]">{item.label}</span>
                <span className="text-[rgb(var(--color-muted))]">›</span>
              </Link>
            )
          })}
        </div>
      </section>

      <details className="group mb-5">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-4 py-3">
          <Monitor className="h-4 w-4 text-[rgb(var(--color-muted))]" />
          <span className="flex-1">
            <span className="block text-sm font-semibold text-[rgb(var(--color-text))]">Masaüstü araçları</span>
            <span className="block text-[11px] text-[rgb(var(--color-muted))]">Çalışır, ama büyük ekranda daha rahat</span>
          </span>
          <span className="text-[rgb(var(--color-muted))] transition-transform group-open:rotate-90">›</span>
        </summary>
        <div className="mt-4">
      {GROUPS.map((group) => {
        const permitted = group.items.filter((i) => (!i.perm || can(i.perm)) && !COVERED_BY_MOBILE.has(i.href) && isAdminRouteAvailable(i.href))
        const items = insertMediaStudioNav(
          permitted,
          group.label === 'Haber Merkezi' && isMediaStudioEnabled() && can('video:read')
            ? { href: MEDIA_STUDIO_HREF, label: MEDIA_STUDIO_LABEL, icon: Images, perm: 'video:read' }
            : null
        )
        if (items.length === 0) return null
        return (
          <section key={group.label} className="mb-5">
            <h2 className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">
              {group.label}
            </h2>
            <div className="overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
              {items.map((item, idx) => {
                const Icon = item.icon
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'flex min-h-12 items-center gap-3 px-4 py-3 active:bg-[rgb(var(--color-surface))]',
                      idx > 0 && 'border-t border-[rgb(var(--color-border))]'
                    )}
                  >
                    <Icon className="h-4 w-4 text-[rgb(var(--color-muted))]" />
                    <span className="flex-1 text-sm font-semibold text-[rgb(var(--color-text))]">{item.label}</span>
                    <span className="text-[rgb(var(--color-muted))]">›</span>
                  </Link>
                )
              })}
            </div>
          </section>
        )
      })}
        </div>
      </details>

      <div className="space-y-2 pb-4">
        <Link
          href="/"
          className="flex min-h-12 items-center gap-3 rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-4 text-sm font-semibold text-[rgb(var(--color-text))]"
        >
          <ArrowLeft className="h-4 w-4" />
          Uygulamaya Dön
        </Link>
        <button
          type="button"
          onClick={() => void logout()}
          className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-red-500/20 bg-red-500/5 px-4 text-sm font-semibold text-red-600"
        >
          <LogOut className="h-4 w-4" />
          Çıkış
        </button>
      </div>
    </div>
  )
}
