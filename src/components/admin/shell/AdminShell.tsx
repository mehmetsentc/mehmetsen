'use client'

/**
 * ADMIN-SHELL — yönetim panelinin TEK kabuğu.
 *
 *   ┌──────────┬──────────────────────────────────────────────────────────────┐
 *   │          │ Üst çubuk: alan › sayfa · ana işlem · ara · işler · bildirim │
 *   │ 7 alan   ├──────────────────────────────────────────────────────────────┤
 *   │ (ikon +  │ Alanın sekmeleri (alt bölümler) · «Diğer»                    │
 *   │  kısa ad)├──────────────────────────────────────────────────────────────┤
 *   │          │ Sayfa başlığı + sayfanın kendi işlemleri · içerik (kayar)    │
 *   └──────────┴──────────────────────────────────────────────────────────────┘
 *
 * CMS, Medya Stüdyosu ve Sosyal Medya sayfaları aynı kabukta açılır; alan değişince kabuk yeniden
 * kurulmaz, yalnız içerik değişir. Menü tanımı tek kaynaktır: src/lib/admin/adminNav.ts.
 * Yalnız sunumdur: rota, yetki, bayrak ve API değişmez.
 */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Activity, Bell, ChevronDown, ChevronRight, ExternalLink, LogOut, Newspaper, PanelLeftClose, PanelLeftOpen, Plus, Search } from 'lucide-react'
import toast from 'react-hot-toast'
import { AdminCommandPalette, useAdminCommandHotkey } from '@/components/admin/AdminCommandPalette'
import { AdminThemeToggle } from '@/components/admin/AdminThemeToggle'
import { NotificationDropdown, useHeaderNotifications } from '@/components/admin/CMSHeader'
import { MobileAdminBottomNav } from '@/components/admin/mobile/MobileAdminBottomNav'
import { useMobileAdmin } from '@/components/admin/mobile/MobileAdminContext'
import { MobileAdminHeader } from '@/components/admin/mobile/MobileAdminHeader'
import { MobileNotificationsSheet } from '@/components/admin/mobile/MobileNotificationsSheet'
import { MobileSectionPicker } from '@/components/admin/mobile/MobileSectionPicker'
import { MobileSearchSheet } from '@/components/admin/mobile/MobileSearchSheet'
import { ConfirmHost } from '@/components/admin/ui/confirm'
import { RailTooltips } from '@/components/media-studio/shell/RailTooltips'
import { StudioCreateMenu } from '@/components/media-studio/shell/StudioCreateMenu'
import { StudioHandoffBar } from '@/components/media-studio/shell/StudioShell'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { ROUTES } from '@/constants/routes'
import { useAuth } from '@/hooks/useAuth'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { onNewsCountsChanged } from '@/lib/admin/newsCountsEvents'
import {
  WORKSPACE_SHORT,
  activeScopedTab,
  adminLocation,
  adminNavTree,
  primaryAction,
  scopedTabs,
  type AdminNavCountKey,
  type AdminNavTab, carryAccountContext } from '@/lib/admin/adminNav'
import type { WorkspaceId } from '@/lib/admin/workspaces'
import { getCachedStaffScope, scopeHasRight, subscribeStaffScope, type MyStaffScope } from '@/lib/cms/staffScopeClient'
import { auth } from '@/lib/firebase/auth'
import { isMobileRoot, isMobileTask } from '@/lib/mobileAdminRules'
import { mobileTitle } from '@/components/admin/mobile/mobileTitles'
import { getSiteUrl } from '@/lib/seo'
import { cn } from '@/lib/utils'
import { visibleCreateGroups } from '@/media-studio/studioNav'
import { adminNewsService } from '@/services/adminNewsService'
import { adminNavFlags } from './navFlags'
import { WORKSPACE_ICONS } from './workspaceIcons'

const RAIL_KEY = 'nh_admin_rail'
const focusRing = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--st-focus))]'
const iconBtn = cn('relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[rgb(var(--color-muted))] transition-colors hover:bg-[rgb(var(--color-surface))] hover:text-[rgb(var(--color-text))]', focusRing)

export const useAdminNavFlags = adminNavFlags

/**
 * Sayfanın kabuğa bildirdikleri: içerik ekran yüksekliğini dolduruyor mu (gelen kutusu, takvim gibi çok
 * bölmeli tezgâhlar) ve sayfanın zaten yüklediği veriden gelen sekme rozetleri (kabuk ikinci kez okumaz).
 */
type PageCounts = Partial<Record<AdminNavCountKey, number>> | null
const PageCtx = createContext<{ setWork: (v: boolean) => void; setCounts: (c: PageCounts) => void }>({ setWork: () => undefined, setCounts: () => undefined })
export function useAdminShellWork(work: boolean) {
  const { setWork } = useContext(PageCtx)
  useLayoutEffect(() => {
    setWork(work)
    return () => setWork(false)
  }, [work, setWork])
}
export function useAdminShellCounts(counts: PageCounts) {
  const { setCounts } = useContext(PageCtx)
  const key = counts ? JSON.stringify(counts) : ''
  useEffect(() => {
    setCounts(key ? (JSON.parse(key) as PageCounts) : null)
    return () => setCounts(null)
  }, [key, setCounts])
}

function useStaffScope(): MyStaffScope | null {
  const [scope, setScope] = useState<MyStaffScope | null>(() => getCachedStaffScope())
  useEffect(() => subscribeStaffScope(setScope), [])
  return scope
}

/** Sekme rozetleri: bekleyen onay, taslak, okunmamış mail, kuyruk. Okuma hatasında rozet gösterilmez (0 uydurulmaz). */
function useNavCounts(pathname: string): Partial<Record<AdminNavCountKey, number>> {
  const { user, loading } = useCmsAuth()
  const [counts, setCounts] = useState<Partial<Record<AdminNavCountKey, number>>>({})
  const [tick, setTick] = useState(0)
  const last = useRef(0)
  useEffect(() => onNewsCountsChanged(() => setTick((n) => n + 1)), [])
  useEffect(() => {
    if (loading || !user) return
    // Sayfa değişiminde en çok 30 sn'de bir okunur; onay / red sonrası (tick) hemen tazelenir.
    if (tick === 0 && Date.now() - last.current < 30_000) return
    last.current = Date.now()
    let cancelled = false
    void (async () => {
      const [badges, inbox] = await Promise.all([
        adminNewsService.countNavBadges().catch(() => null),
        (async () => {
          try {
            const token = await auth.currentUser?.getIdToken()
            if (!token) return null
            const res = await fetch('/api/admin/gmail/status', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
            if (!res.ok) return null
            const data = (await res.json()) as { messagesUnread?: number }
            return Number(data.messagesUnread ?? 0) || 0
          } catch {
            return null
          }
        })(),
      ])
      if (cancelled) return
      const next: Partial<Record<AdminNavCountKey, number>> = {}
      if (badges) {
        next.pending = badges.pending ?? 0
        if (badges.draft !== null) next.draft = badges.draft
      }
      if (inbox !== null) next.inbox = inbox
      setCounts(next)
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, user, pathname, tick])
  return counts
}

interface SideItem {
  id: string
  href: string
  label: string
  description?: string
  icon: typeof Newspaper
  active: boolean
}

function Sidebar({ items, rail, onToggle }: { items: SideItem[]; rail: boolean; onToggle: () => void }) {
  return (
    <aside data-admin-nav="" aria-label="Çalışma alanları" className={cn('flex h-full shrink-0 flex-col bg-[rgb(var(--admin-sidebar))] text-[rgb(var(--admin-sidebar-text))]', rail ? 'w-[68px]' : 'w-[232px]')}>
      <Link href="/admin" aria-label="NaHaber yönetim paneli" className={cn('flex h-14 shrink-0 items-center gap-3 border-b border-white/[0.07]', rail ? 'justify-center' : 'px-4', focusRing)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/nahaber-tile-96.png" alt="" width={32} height={32} className="h-8 w-8 shrink-0 rounded-lg ring-1 ring-white/15" />
        {rail ? null : (
          <span className="min-w-0 leading-none">
            <span className="block text-[17px] font-extrabold tracking-[-0.02em] text-white">NaHaber</span>
            <span className="mt-1 block text-[10px] font-semibold tracking-[0.12em] text-white/60">YÖNETİM PANELİ</span>
          </span>
        )}
      </Link>
      <nav aria-label="Çalışma alanları" className="min-h-0 flex-1 overflow-y-auto px-2.5 py-3 [scrollbar-width:none]">
        <ul className="space-y-1">
          {items.map((i) => (
            <li key={i.id}>
              <Link
                href={i.href}
                data-tip={i.label}
                title={rail ? undefined : i.description}
                aria-label={rail ? i.label : undefined}
                aria-current={i.active ? 'true' : undefined}
                className={cn(
                  'relative flex h-11 items-center gap-3 rounded-lg text-[14px] font-medium transition-colors',
                  rail ? 'justify-center' : 'px-3',
                  i.active ? 'bg-white/[0.12] font-semibold text-white before:absolute before:inset-y-2.5 before:left-0 before:w-[3px] before:rounded-r before:bg-[rgb(var(--color-brand))]' : 'text-white/75 hover:bg-white/[0.07] hover:text-white',
                  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white',
                )}
              >
                <i.icon className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                {rail ? null : <span className="truncate">{i.label}</span>}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="shrink-0 border-t border-white/[0.07] px-2.5 py-2.5">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!rail}
          data-tip="Menüyü genişlet"
          aria-label={rail ? 'Menüyü genişlet' : 'Menüyü daralt'}
          className={cn('flex h-10 w-full items-center gap-3 rounded-lg text-[13px] text-white/60 hover:bg-white/[0.07] hover:text-white', rail ? 'justify-center' : 'px-3', 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white')}
        >
          {rail ? <PanelLeftOpen className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" /> : <PanelLeftClose className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />}
          {rail ? null : 'Menüyü daralt'}
        </button>
      </div>
      <RailTooltips />
    </aside>
  )
}

/** Düğme + altında açılan küçük pencere; dışarı tıklayınca ve Esc ile kapanır. Tek seviye: içinde ikinci menü açılmaz. */
function Dropdown({ trigger, children, align = 'right', className }: { trigger: (p: { open: boolean; toggle: () => void }) => ReactNode; children: (close: () => void) => ReactNode; align?: 'left' | 'right'; className?: string }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', down)
      document.removeEventListener('keydown', key)
    }
  }, [open])
  return (
    <div ref={box} className="relative shrink-0">
      {trigger({ open, toggle: () => setOpen((v) => !v) })}
      {open ? (
        <div role="menu" className={cn('absolute top-full z-50 mt-1.5 min-w-[208px] overflow-hidden rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-1.5 shadow-xl', align === 'right' ? 'right-0' : 'left-0', className)}>
          {children(() => setOpen(false))}
        </div>
      ) : null}
    </div>
  )
}
const menuItem = cn('flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13.5px] text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]', focusRing)

/** Kendi marka başlığı olan alanlar: başlık, bölümler ve ana işlem tek çubukta durur (Master Talimat s.4 ve s.52). */
const BRANDED: Partial<Record<WorkspaceId, string>> = { medya: 'NaHaber Studio', mercek: 'NaHaber MERCEK' }

function Topbar({ area, areaHref, page, action, onSearch, brand, tabs }: { area: string | null; areaHref: string; page: string | null; action: ReactNode; onSearch: () => void; brand?: string; tabs?: ReactNode }) {
  const { user, roleLabel } = useCmsAuth()
  const { logout } = useAuth()
  const router = useRouter()
  const n = useHeaderNotifications()
  const name = user?.displayName || user?.email || 'Editör'
  const signOut = async () => {
    await logout()
    toast.success('Çıkış yapıldı')
    router.push(ROUTES.LOGIN)
  }
  return (
    <header data-admin-topbar="" className={cn('relative z-40 hidden h-14 shrink-0 items-center gap-3 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-5 lg:flex', brand && 'border-t-[3px] border-t-[rgb(var(--color-brand))]')}>
      {brand ? (
        <>
          <Link href={areaHref} aria-label={`${brand}: ilk ekran`} className={cn('flex shrink-0 items-center gap-2.5 rounded-lg pr-2', focusRing)}>
            <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-lg bg-[rgb(var(--color-brand))] text-[17px] font-extrabold leading-none text-white">N</span>
            <span className="whitespace-nowrap text-[16px] font-bold tracking-[-0.01em] text-[rgb(var(--color-text))]">{brand}</span>
          </Link>
          <div className="flex h-full min-w-0 flex-1 items-stretch">{tabs}</div>
        </>
      ) : (
      <nav aria-label="Konum" className="min-w-0 flex-1">
        <ol className="flex min-w-0 items-center gap-2 text-[15px]">
          {area ? (
            <li className="shrink-0">
              <Link href={areaHref} className={cn('rounded font-semibold text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]', page ? '' : 'text-[rgb(var(--color-text))]', focusRing)}>{area}</Link>
            </li>
          ) : null}
          {page ? (
            <li className="flex min-w-0 items-center gap-2" aria-current="page">
              <ChevronRight className="h-4 w-4 shrink-0 text-[rgb(var(--color-border))]" aria-hidden="true" />
              <span className="truncate font-bold text-[rgb(var(--color-text))]">{page}</span>
            </li>
          ) : null}
        </ol>
      </nav>
      )}
      <div className="flex shrink-0 items-center gap-1.5">
        <button type="button" onClick={onSearch} className={cn('flex h-9 w-60 items-center gap-2.5 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-3 text-left text-[13.5px] text-[rgb(var(--color-muted))] hover:border-[rgb(var(--color-muted))]/50 2xl:w-72', brand ? 'max-[1700px]:w-9 max-[1700px]:justify-center max-[1700px]:px-0' : 'max-xl:w-9 max-xl:justify-center max-xl:px-0', focusRing)} aria-label="Ara (Ctrl/⌘ K)">
          <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className={cn('min-w-0 flex-1 truncate', brand ? 'max-[1700px]:hidden' : 'max-xl:hidden')}>Sayfa, haber, komut ara</span>
          <kbd className={cn('font-sans text-[12px]', brand ? 'max-[1700px]:hidden' : 'max-xl:hidden')}>⌘K</kbd>
        </button>
        {action}
        <div data-studio-jobs="" className="flex empty:hidden" />
        <div className="relative">
          <button type="button" onClick={n.openNotifications} aria-label="Bildirimler" title="Bildirimler" className={iconBtn}>
            <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
            {n.badge > 0 ? <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[rgb(var(--color-brand))] px-1 text-[10px] font-bold text-white">{n.badge > 9 ? '9+' : n.badge}</span> : null}
          </button>
          {n.notifOpen ? (
            <>
              <div className="fixed inset-0 z-40" onClick={() => n.setNotifOpen(false)} />
              <NotificationDropdown onClose={() => n.setNotifOpen(false)} feed={n.feed} />
            </>
          ) : null}
        </div>
        <AdminThemeToggle />
        {user ? (
          <Dropdown
            className="w-60"
            trigger={({ open, toggle }) => (
              <button type="button" onClick={toggle} aria-haspopup="menu" aria-expanded={open} aria-label={`Hesap: ${name}`} className={cn('ml-1 flex h-9 items-center gap-2 rounded-lg pl-1 pr-1.5 hover:bg-[rgb(var(--color-surface))]', focusRing)}>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[rgb(var(--admin-sidebar))] text-[12px] font-bold text-white">
                  {user.photoURL ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={user.photoURL} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                  ) : (
                    name[0]!.toLocaleUpperCase('tr-TR')
                  )}
                </span>
                <span className="max-w-[140px] truncate text-[13.5px] font-semibold text-[rgb(var(--color-text))] max-2xl:hidden">{name}</span>
                <ChevronDown className="h-4 w-4 text-[rgb(var(--color-muted))]" aria-hidden="true" />
              </button>
            )}
          >
            {(close) => (
              <>
                <div className="px-2.5 pb-2 pt-1.5">
                  <p className="truncate text-[14px] font-semibold text-[rgb(var(--color-text))]">{name}</p>
                  <p className="text-[12.5px] text-[rgb(var(--color-muted))]">{roleLabel}</p>
                </div>
                <div className="border-t border-[rgb(var(--color-border))] pt-1.5">
                  <a href={getSiteUrl()} target="_blank" rel="noopener noreferrer" onClick={close} className={menuItem}><ExternalLink className="h-4 w-4 text-[rgb(var(--color-muted))]" aria-hidden="true" /> Siteyi aç</a>
                  <Link href="/admin/system-health" onClick={close} className={menuItem}><Activity className="h-4 w-4 text-[rgb(var(--color-muted))]" aria-hidden="true" /> Sistem durumu</Link>
                  <button type="button" onClick={() => void signOut()} className={menuItem}><LogOut className="h-4 w-4 text-[rgb(var(--color-muted))]" aria-hidden="true" /> Çıkış yap</button>
                </div>
              </>
            )}
          </Dropdown>
        ) : null}
      </div>
    </header>
  )
}

function CountBadge({ n }: { n: number | undefined }) {
  if (!n || n <= 0) return null
  return <span className="rounded-md bg-[rgb(var(--color-surface))] px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-[rgb(var(--color-text))]">{n > 999 ? '999+' : n}</span>
}

/** Alanın alt bölümleri: tek satır sekme. Seyrek ekranlar sondaki tek «Diğer» menüsünde. */
function WorkspaceTabs({ label, tabs, active, counts, inline, className }: { label: string; tabs: AdminNavTab[]; active: AdminNavTab | null; counts: Partial<Record<AdminNavCountKey, number>>; inline?: boolean; className?: string }) {
  const { navigated } = useStudioShell()
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const nav = row.current
    const el = nav?.querySelector<HTMLElement>('[aria-current=page]')
    if (el && nav) nav.scrollLeft = el.offsetLeft - nav.offsetLeft - (nav.clientWidth - el.offsetWidth) / 2
  }, [active?.id])
  const main = tabs.filter((t) => !t.more)
  const more = tabs.filter((t) => t.more)
  if (tabs.length < 2) return null
  const tabCls = (on: boolean) =>
    cn(
      'relative flex shrink-0 items-center gap-2 whitespace-nowrap px-0.5 text-[14px] transition-colors',
      inline ? 'h-full' : 'h-11',
      on ? 'font-bold text-[rgb(var(--color-text))] after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:rounded-t after:bg-[rgb(var(--color-brand))]' : 'font-medium text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]',
      focusRing,
    )
  const moreActive = Boolean(active?.more)
  return (
    <div data-admin-tabs="" className={cn(inline ? 'flex min-w-0 flex-1 items-stretch gap-4 pl-2' : 'relative z-30 flex h-11 shrink-0 items-stretch gap-4 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-4 lg:px-5', className)}>
      <nav ref={row} aria-label={label} className={cn('flex min-w-0 items-stretch gap-5 overflow-x-auto [scrollbar-width:none]', !inline && 'flex-1')}>
        {main.map((t) => (
          <Link key={t.id} href={t.href} onClick={() => navigated(t.href)} aria-current={active?.id === t.id ? 'page' : undefined} className={tabCls(active?.id === t.id)}>
            {t.label}
            {t.countKey ? <CountBadge n={counts[t.countKey]} /> : null}
          </Link>
        ))}
      </nav>
      {more.length ? (
        <Dropdown
          trigger={({ open, toggle }) => (
            <button type="button" onClick={toggle} aria-haspopup="menu" aria-expanded={open} className={tabCls(moreActive)}>
              {moreActive ? active!.label : 'Diğer'}
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        >
          {(close) =>
            more.map((t) => (
              <Link key={t.id} href={t.href} role="menuitem" onClick={() => (navigated(t.href), close())} aria-current={active?.id === t.id ? 'page' : undefined} className={cn(menuItem, active?.id === t.id && 'bg-[rgb(var(--st-info-soft))] font-semibold text-[rgb(var(--st-info))]')}>
                {t.label}
              </Link>
            ))
          }
        </Dropdown>
      ) : null}
    </div>
  )
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '/admin'
  const search = useSearchParams()?.toString() ?? ''
  const { can, isSuperAdmin } = useCmsAuth()
  const studio = useStudioShell()
  const { hideChrome } = useMobileAdmin()
  const flags = useAdminNavFlags()
  const scope = useStaffScope()
  const scoped = scope?.scoped ? scope : null
  const counts = useNavCounts(pathname)

  const [rail, setRail] = useState(false)
  useLayoutEffect(() => {
    let v: string | null = null
    try {
      v = localStorage.getItem(RAIL_KEY)
    } catch {
      /* saklama kapalı */
    }
    setRail(v === null ? window.innerWidth < 1280 : v === '1')
  }, [])
  const toggleRail = useCallback(() => {
    setRail((x) => {
      try {
        localStorage.setItem(RAIL_KEY, x ? '0' : '1')
      } catch {
        /* yok say */
      }
      return !x
    })
  }, [])

  const [cmd, setCmd] = useState(false)
  const openCmd = useCallback(() => setCmd(true), [])
  useAdminCommandHotkey(openCmd)
  const [socialWork, setSocialWork] = useState(false)
  const [pageCounts, setPageCounts] = useState<PageCounts>(null)
  const pageApi = useMemo(() => ({ setWork: setSocialWork, setCounts: setPageCounts }), [])

  const { socialV3, mediaStudio, studioShell, apiCenter, mercek } = flags
  const nav = useMemo(() => {
    const f = { socialV3, mediaStudio, studioShell, apiCenter, mercek }
    const access = { can, isSuperAdmin }
    return { tree: adminNavTree(f, access), loc: adminLocation(pathname, search, f, access) }
  }, [socialV3, mediaStudio, studioShell, apiCenter, mercek, can, isSuperAdmin, pathname, search])

  // İl / ilçe / kategori editörü yalnız kendi bölümünü görür (yetki modeli aynen korunur).
  const scopedNav = useMemo(() => {
    if (!scoped) return null
    const tabs = scopedTabs({ create: scopeHasRight(scoped, 'create'), ads: scopeHasRight(scoped, 'ads'), manageStaff: Boolean(scoped.canManageStaff) })
    return { tabs, tab: activeScopedTab(tabs, pathname, search) }
  }, [scoped, pathname, search])

  const ws = nav.loc.workspace
  const items: SideItem[] = scopedNav
    ? [{ id: 'bolumum', href: '/admin/news', label: 'Bölümüm', icon: Newspaper, active: true }]
    : nav.tree.map((e) => ({ id: e.workspace.id, href: e.href, label: WORKSPACE_SHORT[e.workspace.id], description: e.workspace.description, icon: WORKSPACE_ICONS[e.workspace.id], active: ws?.id === e.workspace.id }))
  // Sekme bağlantıları çalışma bağlamını taşır (Sosyal Medya'da seçili hesap): ekran değişince yeniden seçilmez.
  const wsId = (scopedNav ? null : (nav.loc.workspace?.id ?? null)) as WorkspaceId | null
  const tabs = useMemo(
    () => (scopedNav ? scopedNav.tabs : nav.loc.tabs.map((t) => ({ ...t, href: carryAccountContext(wsId, t.href, pathname, search, flags) }))),
    [scopedNav, nav.loc.tabs, wsId, pathname, search, flags],
  )
  const tab = scopedNav ? scopedNav.tab : nav.loc.tab
  const area = scopedNav ? 'Bölümüm' : ws ? ws.label : null
  const areaHref = scopedNav ? '/admin/news' : (nav.tree.find((e) => e.workspace.id === ws?.id)?.href ?? '/admin')
  const page = scopedNav ? (tab?.label ?? null) : nav.loc.page

  const act = scopedNav ? null : primaryAction((ws?.id ?? null) as WorkspaceId | null, pathname, flags, can, search)
  const actionCls = cn('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[rgb(var(--color-brand))] px-3.5 text-[13.5px] font-semibold text-white transition-colors hover:bg-[rgb(var(--st-brand-hover))] active:bg-[rgb(var(--st-brand-press))]', focusRing)
  const action = !act ? null : 'create' in act ? (
    visibleCreateGroups(can).length ? (
      <button type="button" data-admin-primary="" onClick={studio.openCreate} aria-haspopup="dialog" aria-expanded={studio.createOpen} className={actionCls}><Plus className="h-4 w-4" aria-hidden="true" /> {act.label}</button>
    ) : null
  ) : (
    <Link href={act.href} data-admin-primary="" className={actionCls}><Plus className="h-4 w-4" aria-hidden="true" /> {act.label}</Link>
  )

  const studioWork = studio.active && studio.work
  const brand = wsId && (wsId !== 'medya' || studioShell) ? BRANDED[wsId] : undefined
  const tabProps = { label: area ?? 'Bölümler', tabs, active: tab, counts: pageCounts ? { ...counts, ...pageCounts } : counts }
  return (
    <PageCtx.Provider value={pageApi}>
      <div data-admin-shell="" className="admin-shell flex h-screen min-w-0 overflow-hidden bg-[rgb(var(--color-bg))] text-[rgb(var(--color-text))] supports-[height:100dvh]:h-[100dvh]">
        <div className="hidden lg:block">
          <Sidebar items={items} rail={rail} onToggle={toggleRail} />
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <Topbar area={area} areaHref={areaHref} page={page} action={action} onSearch={openCmd} brand={brand} tabs={brand ? <WorkspaceTabs {...tabProps} inline /> : null} />
          <MobileAdminHeader page={page} search={search} />
          <StudioHandoffBar />
          <ConfirmHost />
          {/* Telefonda ikinci sekme şeridi yoktur: kök ekranlar kendi sekmesini, alt ekranlar tek bölüm seçiciyi gösterir. */}
          {brand || hideChrome ? null : <WorkspaceTabs {...tabProps} className="max-lg:hidden" />}
          {hideChrome || isMobileRoot(pathname) || wsId === 'haber' || mobileTitle(pathname, '') ? null : <MobileSectionPicker label={area ?? 'Bölümler'} tabs={tabs} active={tab} />}
          {/* relative: gizli (sr-only) etiketler kaydırılan alana bağlı kalır, sayfanın altını uzatmaz */}
          <main className={cn('st-scroll relative min-h-0 min-w-0 flex-1 overflow-x-hidden', socialWork ? 'flex flex-col overflow-hidden' : 'overflow-y-auto [scrollbar-gutter:stable]', studioWork && 'flex flex-col')}>
            {children}
            {hideChrome || isMobileTask(pathname) ? null : <div className="h-[calc(4.5rem+env(safe-area-inset-bottom,0px))] shrink-0 lg:hidden" aria-hidden="true" />}
          </main>
        </div>
        <MobileAdminBottomNav />
        <MobileSearchSheet />
        <MobileNotificationsSheet />
        {studio.enabled ? <StudioCreateMenu /> : null}
        <AdminCommandPalette open={cmd} onOpenChange={setCmd} />
      </div>
    </PageCtx.Provider>
  )
}
