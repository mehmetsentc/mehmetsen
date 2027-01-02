'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { BarChart3, Building2, CalendarDays, ChevronRight, Cpu, ExternalLink, Inbox, LogOut, Settings, Users, type LucideIcon } from 'lucide-react'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/utils'
import { adminNavTree } from '@/lib/admin/adminNav'
import type { WorkspaceId } from '@/lib/admin/workspaces'
import { AdminThemeToggle } from '@/components/admin/AdminThemeToggle'
import { adminNavFlags } from '@/components/admin/shell/navFlags'
import { WORKSPACE_ICONS } from '@/components/admin/shell/workspaceIcons'
import { MobileHub, isHub } from './MobileHub'
import { M_CARD, MRow, MSection } from './mobileUi'

const DAILY: WorkspaceId[] = ['operasyon', 'haber', 'medya', 'sosyal', 'rehber', 'mercek']

/**
 * Profil ve yönetim: masaüstündeki bütün alanlar, aynı menü tanımından ve aynı yetkiyle.
 * Alan tek dokunuşla açılır; alt bölümleri altında listelenir.
 */
export function MobileMenu() {
  const { user, roleLabel, can, isSuperAdmin } = useCmsAuth()
  const { logout } = useAuth()
  const tree = adminNavTree(adminNavFlags(), { can, isSuperAdmin })
  const bolum = useSearchParams()?.get('bolum') ?? null
  const hubOpen = (id: WorkspaceId) => tree.some((e) => e.workspace.id === id)
  const groups = [
    { title: 'Bütün alanlar', items: tree.filter((e) => DAILY.includes(e.workspace.id)) },
    { title: 'Gelişmiş alanlar', items: tree.filter((e) => !DAILY.includes(e.workspace.id)) },
  ].filter((g) => g.items.length)
  const tabs = tree.flatMap((e) => e.tabs)
  // Kısayol yalnız kullanıcının menüsünde gerçekten varsa çıkar; adres menü tanımından okunur
  const short = (hrefs: string[], icon: LucideIcon, title: string, desc: string) => {
    const t = tabs.find((x) => hrefs.includes(x.href.split('?')[0]!))
    return t ? { href: t.href, icon, title, desc } : null
  }
  const daily = [
    short(['/admin/sosyal/hesaplar', '/admin/social/accounts'], Users, 'Hesaplar ve izinler', 'Sosyal hesaplar, yetkiler'),
    short(['/admin/sosyal/gelen-kutusu', '/admin/social/inbox'], Inbox, 'Gelen kutusu', 'Yorumlar ve mesajlar'),
    short(['/admin/sosyal/takvim', '/admin/social/calendar'], CalendarDays, 'Yayın takvimi', 'Planlanan paylaşımlar'),
    short(['/admin/analytics'], BarChart3, 'Analiz', 'Raporlar'),
  ].filter((x) => x !== null)
  const hubs = ([['kaynak', Cpu, 'Kaynaklar ve AI', 'Crawler, ajanlar, API'], ['organizasyon', Building2, 'İl, yayıncı ve ekip', 'Markalar, roller, yetkiler'], ['sistem', Settings, 'Sistem ve ayarlar', 'Sağlık, güvenlik, tema']] as const).filter(([id]) => hubOpen(id))

  if (isHub(bolum)) return <MobileHub id={bolum} hrefs={tabs.map((t) => t.href)} entry={tree.find((e) => e.workspace.id === bolum) ?? null} />

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 p-4">
      <div className={cn(M_CARD, 'flex items-center gap-3 p-4')}>
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[rgb(var(--color-brand))] text-[17px] font-semibold text-white">
          {(user?.displayName ?? user?.email)?.[0]?.toUpperCase() ?? 'N'}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] font-semibold text-[rgb(var(--color-text))]">{user?.displayName || 'Editör'}</p>
          {user?.email ? <p className="truncate text-[13px] text-[rgb(var(--color-muted))]">{user.email}</p> : null}
          <p className="text-[13px] text-[rgb(var(--color-muted))]">Yetki: {roleLabel}</p>
        </div>
      </div>

      {daily.length ? <MSection title="Günlük yönetim"><div className="space-y-2">{daily.map((d) => <MRow key={d.href} {...d} />)}</div></MSection> : null}
      {hubs.length ? <MSection title="Gelişmiş yönetim"><div className="space-y-2">{hubs.map(([id, icon, title, desc]) => <MRow key={id} href={`/admin/menu?bolum=${id}`} icon={icon} title={title} desc={desc} />)}</div></MSection> : null}
      {groups.map((g) => (
        <MSection key={g.title} title={g.title}>
          <div className="space-y-2">
            {g.items.map((e) => {
              const Icon = WORKSPACE_ICONS[e.workspace.id]
              return (
                <details key={e.workspace.id} className={cn(M_CARD, 'group overflow-hidden')}>
                  <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-3 py-2.5 active:bg-[rgb(var(--color-surface))] [&::-webkit-details-marker]:hidden">
                    <Icon aria-hidden className="h-5 w-5 shrink-0 text-[rgb(var(--text-link))]" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-medium text-[rgb(var(--color-text))]">{e.workspace.label}</span>
                      <span className="block text-[13px] leading-snug text-[rgb(var(--color-muted))]">{e.workspace.description}</span>
                    </span>
                    <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-[rgb(var(--color-muted))] transition-transform group-open:rotate-90" />
                  </summary>
                  <div className="border-t border-[rgb(var(--color-border))] py-1">
                    {(e.tabs.length ? e.tabs : [{ id: 'ana', href: e.href, label: e.workspace.label }]).map((t) => (
                      <Link key={t.id} href={t.href} className="flex min-h-11 items-center pl-11 pr-4 text-[15px] text-[rgb(var(--color-text))] active:bg-[rgb(var(--color-surface))]">
                        {t.label}
                      </Link>
                    ))}
                  </div>
                </details>
              )
            })}
          </div>
        </MSection>
      ))}

      <MSection title="Uygulama">
        <div className="space-y-2">
          <div className={cn(M_CARD, 'relative z-10 flex min-h-14 items-center justify-between px-3')}>
            <span className="text-[15px] font-medium text-[rgb(var(--color-text))]">Görünüm</span>
            <span className="mobile-touch"><AdminThemeToggle /></span>
          </div>
          <Link href="/" className={cn(M_CARD, 'flex min-h-14 items-center gap-3 px-3 text-[15px] font-medium text-[rgb(var(--color-text))]')}>
            <ExternalLink aria-hidden className="h-5 w-5 text-[rgb(var(--color-muted))]" /> Siteyi aç
          </Link>
          <button type="button" onClick={() => void logout()} className={cn(M_CARD, 'flex min-h-14 w-full items-center gap-3 px-3 text-left text-[15px] font-medium text-red-700 dark:text-red-300')}>
            <LogOut aria-hidden className="h-5 w-5" /> Çıkış yap
          </button>
        </div>
      </MSection>
    </div>
  )
}
