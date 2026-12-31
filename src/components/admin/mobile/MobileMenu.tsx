'use client'

import Link from 'next/link'
import { Newspaper, Clock, Share2, Inbox, ArrowLeft, LogOut, Clapperboard, Plus } from 'lucide-react'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { useAuth } from '@/hooks/useAuth'
import { CMS_ROLE_COLORS } from '@/types/cms'
import { cn } from '@/lib/utils'
import type { CmsPermission } from '@/types/cms'
import { WORKSPACE_SHORT, adminNavTree } from '@/lib/admin/adminNav'
import { adminNavFlags } from '@/components/admin/shell/navFlags'
import { WORKSPACE_ICONS } from '@/components/admin/shell/workspaceIcons'
import { isAdminRouteAvailable } from '@/lib/admin/routeAvailability'

interface MenuItem {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  perm?: CmsPermission
}

/**
 * MOBILE-ADMIN-1 Faz 4 — telefonda en sık kullanılan ekranlar; diğer her şey «Çalışma alanları» altında.
 */
const MOBILE_READY: MenuItem[] = [
  { href: '/admin/news', label: 'Haberler', icon: Newspaper, perm: 'news:read' },
  { href: '/admin/news?filter=pending', label: 'Onay bekleyenler', icon: Clock, perm: 'news:read' },
  { href: '/admin/news/create', label: 'Hızlı haber', icon: Plus, perm: 'news:create' },
  { href: '/admin/social/shares', label: 'Paylaşım', icon: Share2, perm: 'news:read' },
  { href: '/admin/media-studio/reels', label: 'Reels stüdyosu', icon: Clapperboard, perm: 'video:read' },
  { href: '/admin/crawler/raw-articles', label: 'Ham Haberler', icon: Inbox, perm: 'news:read' },
]
export function MobileMenu() {
  const { user, role, roleLabel, can, isSuperAdmin } = useCmsAuth()
  const { logout } = useAuth()
  const tree = adminNavTree(adminNavFlags(), { can, isSuperAdmin })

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

      {/* ADMIN-SHELL: masaüstündeki çalışma alanlarının aynısı; alt bölümler tek seviyede açılır (aynı menü tanımı). */}
      <section className="mb-5">
        <h2 className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">Çalışma alanları</h2>
        <div className="overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
          {tree.map((e, idx) => {
            const Icon = WORKSPACE_ICONS[e.workspace.id]
            return (
              <details key={e.workspace.id} className={cn('group', idx > 0 && 'border-t border-[rgb(var(--color-border))]')}>
                <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-3 active:bg-[rgb(var(--color-surface))]">
                  <Icon className="h-4 w-4 text-[rgb(var(--color-muted))]" />
                  <span className="flex-1 text-sm font-semibold text-[rgb(var(--color-text))]">{WORKSPACE_SHORT[e.workspace.id]}</span>
                  <span className="text-[rgb(var(--color-muted))] transition-transform group-open:rotate-90">›</span>
                </summary>
                <div className="border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] py-1">
                  {e.tabs.map((t) => (
                    <Link key={t.id} href={t.href} className="flex min-h-11 items-center px-4 pl-11 text-sm text-[rgb(var(--color-text))] active:bg-[rgb(var(--color-card))]">
                      {t.label}
                    </Link>
                  ))}
                </div>
              </details>
            )
          })}
        </div>
      </section>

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
