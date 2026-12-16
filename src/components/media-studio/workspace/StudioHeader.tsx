'use client'

/** Stüdyonun beyaz üst çubuğu: konum · arama · tema · bildirim · hesap. Telefonda menü düğmesi ve marka. */
import { useCallback, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Activity, Bell, Check, ChevronDown, ChevronRight, ExternalLink, LogOut, Menu, Monitor, Moon, Plus, Search, Sun } from 'lucide-react'
import toast from 'react-hot-toast'
import { AdminCommandPalette, useAdminCommandHotkey } from '@/components/admin/AdminCommandPalette'
import { NotificationDropdown, useHeaderNotifications } from '@/components/admin/CMSHeader'
import { ROUTES } from '@/constants/routes'
import { useAuth } from '@/hooks/useAuth'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { useTheme } from '@/store/themeContext'
import { getSiteUrl } from '@/lib/seo'
import { cn } from '@/lib/utils'
import { STUDIO_ROOT_LABEL, STUDIO_SECTIONS, studioCreateGroup, visibleCreateGroups } from '@/media-studio/studioNav'
import { Popover } from '../ui'
import { useStudioShell } from '../shell/StudioShellContext'

const THEMES = [
  { id: 'light', label: 'Açık', icon: Sun },
  { id: 'dark', label: 'Koyu', icon: Moon },
  { id: 'system', label: 'Sistem', icon: Monitor },
] as const

function Crumbs() {
  const { location, navigated, openCreate } = useStudioShell()
  const section = STUDIO_SECTIONS.find((s) => s.id === location?.section)
  const title = location?.title ?? section?.label ?? ''
  const sep = <ChevronRight className="h-4 w-4 shrink-0 text-[rgb(var(--border-strong))]" aria-hidden="true" />
  const cls = 'truncate rounded text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]'
  return (
    <nav aria-label="Konum" className="min-w-0 max-lg:hidden">
      <ol className="flex min-w-0 items-center gap-2 text-[14px]">
        <li className="shrink-0"><Link href="/admin/video" onClick={() => navigated('/admin/video')} className={cls}>{STUDIO_ROOT_LABEL}</Link></li>
        {location?.create ? (
          <li className="flex min-w-0 items-center gap-2">{sep}<button type="button" onClick={openCreate} aria-haspopup="dialog" className={cls}>{studioCreateGroup(location.create)}</button></li>
        ) : null}
        {section && section.label !== title ? (
          <li className="flex min-w-0 items-center gap-2">{sep}<Link href={section.href} onClick={() => navigated(section.href)} className={cls}>{section.label}</Link></li>
        ) : null}
        <li className="flex min-w-0 items-center gap-2" aria-current="page">{sep}<span className="truncate font-semibold text-[rgb(var(--color-text))]">{title}</span></li>
      </ol>
    </nav>
  )
}

export function StudioHeader() {
  const shell = useStudioShell()
  const { user, roleLabel, can } = useCmsAuth()
  const { logout } = useAuth()
  const { theme, setTheme } = useTheme()
  const router = useRouter()
  const [cmd, setCmd] = useState(false)
  const openCmd = useCallback(() => setCmd(true), [])
  useAdminCommandHotkey(openCmd)
  const n = useHeaderNotifications()
  const name = user?.displayName || user?.email || 'Editör'
  const ThemeIcon = THEMES.find((t) => t.id === theme)?.icon ?? Moon
  const signOut = async () => {
    await logout()
    toast.success('Çıkış yapıldı')
    router.push(ROUTES.LOGIN)
  }
  return (
    <header className="relative z-40 flex h-16 shrink-0 items-center gap-2 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 sm:px-6">
      <button type="button" onClick={() => shell.setMenuOpen(true)} aria-label="Menüyü aç" aria-expanded={shell.menuOpen} className="st-icon-btn lg:hidden"><Menu aria-hidden="true" /></button>
      <Link href="/admin/video" className="flex min-w-0 items-center gap-2 lg:hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/nahaber-tile-96.png" alt="" width={32} height={32} className="h-8 w-8 rounded-lg" />
        <span className="truncate text-[15px] font-bold text-[rgb(var(--color-text))] max-[400px]:sr-only">{STUDIO_ROOT_LABEL}</span>
      </Link>
      <Crumbs />
      <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
        {visibleCreateGroups(can).length ? <button type="button" onClick={shell.openCreate} aria-label="Yeni içerik" className="st-btn st-btn-sm st-btn-primary w-9 px-0 lg:hidden"><Plus aria-hidden="true" /></button> : null}
        <button type="button" onClick={openCmd} className="flex h-10 w-64 items-center gap-2.5 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--bg-subtle))] px-3 text-left text-[14px] text-[rgb(var(--color-muted))] hover:border-[rgb(var(--border-strong))] max-md:hidden 2xl:w-80">
          <Search className="h-[18px] w-[18px]" aria-hidden="true" />
          <span className="flex-1">Ara</span>
          <kbd className="font-sans text-[12px]">⌘K</kbd>
        </button>
        <button type="button" onClick={openCmd} aria-label="Ara" className="st-icon-btn md:hidden"><Search aria-hidden="true" /></button>
        <Popover
          label="Tema"
          className="min-w-[160px]"
          trigger={({ open, toggle, ref }) => (
            <button ref={ref} type="button" onClick={toggle} aria-label="Tema seç" title="Tema" aria-expanded={open} className="st-icon-btn max-sm:hidden"><ThemeIcon aria-hidden="true" /></button>
          )}
        >
          {(close) => THEMES.map((t) => (
            <button key={t.id} type="button" aria-pressed={theme === t.id} onClick={() => (setTheme(t.id), close())} className="st-menu-item">
              <t.icon aria-hidden="true" /><span className="flex-1">{t.label}</span>{theme === t.id ? <Check aria-hidden="true" /> : null}
            </button>
          ))}
        </Popover>
        <div data-studio-jobs="" className="flex empty:hidden" />
        <div className="relative">
          <button type="button" onClick={n.openNotifications} aria-label="Bildirimler" title="Bildirimler" className="st-icon-btn relative">
            <Bell aria-hidden="true" />
            {n.badge > 0 ? <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[rgb(var(--color-brand))] px-1 text-[10px] font-bold text-white">{n.badge > 9 ? '9+' : n.badge}</span> : null}
          </button>
          {n.notifOpen ? <NotificationDropdown onClose={() => n.setNotifOpen(false)} feed={n.feed} /> : null}
        </div>
        {user ? (
          <Popover
            label="Hesap"
            className="w-60"
            trigger={({ open, toggle, ref }) => (
              <button ref={ref} type="button" onClick={toggle} aria-label={`Hesap: ${name}`} aria-expanded={open} className="flex h-10 items-center gap-2.5 rounded-lg pl-1 pr-1.5 hover:bg-[rgb(var(--color-surface))] sm:ml-1">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[rgb(var(--st-navy))] text-[13px] font-bold text-white ring-1 ring-[rgb(var(--color-border))]">
                  {user.photoURL ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={user.photoURL} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                  ) : name[0]!.toLocaleUpperCase('tr-TR')}
                </span>
                <span className="max-w-[160px] truncate text-[14px] font-semibold text-[rgb(var(--color-text))] max-xl:hidden">{name}</span>
                <ChevronDown className="h-4 w-4 text-[rgb(var(--color-muted))] max-sm:hidden" aria-hidden="true" />
              </button>
            )}
          >
            {(close) => (
              <>
                <div className="px-2.5 pb-2 pt-1.5">
                  <p className="truncate text-[14px] font-semibold text-[rgb(var(--color-text))]">{name}</p>
                  <p className="st-meta">{roleLabel}</p>
                </div>
                <div className="border-t border-[rgb(var(--border-subtle))] pt-1.5">
                  <div className="flex gap-1 px-1 pb-1.5 sm:hidden">
                    {THEMES.map((t) => <button key={t.id} type="button" aria-label={`Tema: ${t.label}`} aria-pressed={theme === t.id} onClick={() => setTheme(t.id)} className="st-icon-btn flex-1"><t.icon aria-hidden="true" /></button>)}
                  </div>
                  <a href={getSiteUrl()} target="_blank" rel="noopener noreferrer" onClick={close} className="st-menu-item"><ExternalLink aria-hidden="true" /> Siteyi aç</a>
                  <Link href="/admin/system-health" onClick={close} className="st-menu-item"><Activity aria-hidden="true" /> Sistem durumu</Link>
                  <button type="button" onClick={() => void signOut()} className={cn('st-menu-item')}><LogOut aria-hidden="true" /> Çıkış yap</button>
                </div>
              </>
            )}
          </Popover>
        ) : null}
      </div>
      <AdminCommandPalette open={cmd} onOpenChange={setCmd} />
    </header>
  )
}
