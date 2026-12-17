'use client'

/**
 * Sosyal Stüdyo çalışma alanı kabuğu: kendi yan menüsü (lacivert, daraltılabilir), üst çubuk
 * (başlık, hızlı hesap değiştirici, tema, «İçerik oluştur») ve tam yükseklikte içerik.
 * Telefonda menü çekmece olarak açılır. CMS'in genel menüsü bu bölümde gösterilmez; «Yönetim
 * paneli» bağlantısı her zaman görünür.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Bot,
  CalendarDays,
  ChevronsLeft,
  ChevronsRight,
  History,
  Inbox,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  Map as MapIcon,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  PenSquare,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { useTheme } from '@/store/themeContext'
import { ADMIN_NAV, BASE, MAIN_NAV, accountHref, type NavItem, type ScreenId } from './nav'
import { handle, useStudioData } from './data'
import { AccountAvatar, CountBadge, PLATFORM, focus, muted } from './ui'

const ICON: Record<string, typeof Inbox> = {
  overview: LayoutDashboard,
  accounts: Users,
  inbox: Inbox,
  comments: MessageSquare,
  posts: LayoutGrid,
  compose: PenSquare,
  calendar: CalendarDays,
  analytics: BarChart3,
  automation: Bot,
  network: MapIcon,
  team: ShieldCheck,
  permissions: KeyRound,
  health: Activity,
  settings: Settings,
}

const RAIL_KEY = 'nh_sosyal_rail'

function NahaberMark() {
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[rgb(var(--color-brand))] text-[15px] font-black text-white" aria-hidden>
      N
    </span>
  )
}

function useNavTotals() {
  const { accounts } = useStudioData()
  return useMemo(() => {
    let messages = 0
    let comments = 0
    let known = false
    for (const a of accounts) {
      if (!a.workload) continue
      known = true
      messages += a.workload.awaitingMessages
      comments += a.workload.awaitingComments
    }
    return known ? { messages, comments } : null
  }, [accounts])
}

function Sidebar({ active, rail, onToggleRail, drawer, onNavigate }: { active: ScreenId | 'not_found'; rail: boolean; onToggleRail?: () => void; drawer?: boolean; onNavigate?: () => void }) {
  const { can } = useCmsAuth()
  const totals = useNavTotals()
  const show = (n: NavItem) => can(n.need)
  const item = (n: NavItem) => {
    const Icon = ICON[n.id] ?? LayoutGrid
    const isActive = active === n.id || (n.id === 'accounts' && active === 'account')
    const count = n.badge && totals ? totals[n.badge] : 0
    return (
      <li key={n.id}>
        <Link
          href={n.href}
          onClick={onNavigate}
          aria-current={isActive ? 'page' : undefined}
          title={rail ? n.label : undefined}
          className={cn(
            'group relative flex h-9 items-center gap-3 rounded-lg px-2.5 text-[13.5px] font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white',
            isActive && 'bg-white/[0.14] font-semibold text-white',
            rail && 'justify-center px-0',
            focus,
          )}
        >
          {isActive ? <span className="absolute left-0 top-1.5 h-6 w-[3px] rounded-r bg-[rgb(var(--color-brand))]" aria-hidden /> : null}
          <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
          {rail ? (count ? <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[rgb(var(--color-brand))]" aria-label={`${count} bekleyen`} /> : null) : <span className="min-w-0 flex-1 truncate">{n.label}</span>}
          {!rail && count ? <CountBadge n={count} /> : null}
        </Link>
      </li>
    )
  }
  return (
    <nav aria-label="Sosyal Stüdyo" className={cn('flex h-full flex-col bg-[#0b1730] text-white', drawer ? 'w-[280px]' : rail ? 'w-[68px]' : 'w-[244px]', 'transition-[width] duration-150')}>
      <div className={cn('flex h-14 shrink-0 items-center gap-2.5 border-b border-white/10 px-3.5', rail && 'justify-center px-0')}>
        <NahaberMark />
        {!rail ? (
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[14px] font-bold">NaHaber Social Studio</p>
            <p className="truncate text-[11.5px] text-white/55">Sosyal medya yönetimi</p>
          </div>
        ) : null}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 py-3 [scrollbar-width:thin]">
        <ul className="space-y-0.5">{MAIN_NAV.filter(show).map(item)}</ul>
        {ADMIN_NAV.some(show) ? (
          <>
            <p className={cn('mb-1.5 mt-5 px-2.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-white/40', rail && 'sr-only')}>Yönetim</p>
            {rail ? <div className="mx-3 my-3 h-px bg-white/10" aria-hidden /> : null}
            <ul className="space-y-0.5">{ADMIN_NAV.filter(show).map(item)}</ul>
          </>
        ) : null}
      </div>
      <div className="shrink-0 space-y-0.5 border-t border-white/10 px-2.5 py-2.5">
        <Link href="/admin/social/overview" onClick={onNavigate} title={rail ? 'Eski Sosyal Medya ekranları' : undefined} className={cn('flex h-9 items-center gap-3 rounded-lg px-2.5 text-[13px] text-white/60 hover:bg-white/10 hover:text-white', rail && 'justify-center px-0', focus)}>
          <History className="h-[18px] w-[18px] shrink-0" aria-hidden />
          {!rail ? <span className="truncate">Eski ekranlar</span> : null}
        </Link>
        <Link href="/admin" onClick={onNavigate} title={rail ? 'Yönetim paneline dön' : undefined} className={cn('flex h-9 items-center gap-3 rounded-lg px-2.5 text-[13px] text-white/60 hover:bg-white/10 hover:text-white', rail && 'justify-center px-0', focus)}>
          <ArrowLeft className="h-[18px] w-[18px] shrink-0" aria-hidden />
          {!rail ? <span className="truncate">Yönetim paneli</span> : null}
        </Link>
        {onToggleRail ? (
          <button type="button" onClick={onToggleRail} className={cn('flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-[13px] text-white/60 hover:bg-white/10 hover:text-white', rail && 'justify-center px-0', focus)} aria-label={rail ? 'Menüyü genişlet' : 'Menüyü daralt'}>
            {rail ? <ChevronsRight className="h-[18px] w-[18px]" aria-hidden /> : <ChevronsLeft className="h-[18px] w-[18px]" aria-hidden />}
            {!rail ? <span>Daralt</span> : null}
          </button>
        ) : null}
      </div>
    </nav>
  )
}

function ThemeMenu() {
  const { theme, setTheme } = useTheme()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const off = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', off)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('mousedown', off)
      document.removeEventListener('keydown', key)
    }
  }, [open])
  const opts = [
    { id: 'light' as const, label: 'Açık', Icon: Sun },
    { id: 'dark' as const, label: 'Koyu', Icon: Moon },
    { id: 'system' as const, label: 'Sistem', Icon: Monitor },
  ]
  const Cur = opts.find((o) => o.id === theme)?.Icon ?? Monitor
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open} aria-label="Tema" title="Tema" className={cn('flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[rgb(var(--color-surface))]', focus)}>
        <Cur className="h-[18px] w-[18px]" aria-hidden />
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 top-11 z-50 w-40 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-1 shadow-lg">
          {opts.map((o) => (
            <button key={o.id} type="button" role="menuitemradio" aria-checked={theme === o.id} onClick={() => (setTheme(o.id), setOpen(false))} className={cn('flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-[13px] hover:bg-[rgb(var(--color-surface))]', theme === o.id && 'font-semibold text-[rgb(var(--color-brand))]', focus)}>
              <o.Icon className="h-4 w-4" aria-hidden /> {o.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

/** Hızlı hesap değiştirici: ada, kullanıcı adına, ile göre arar; ↑↓ ve Enter ile seçilir. */
export function AccountSwitcher({ currentId, compact }: { currentId?: string; compact?: boolean }) {
  const { accounts } = useStudioData()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const cur = currentId ? accounts.find((a) => a.id === currentId) : null
  const fold = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/[ç]/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u')
  const list = useMemo(() => {
    const f = fold(q.trim().replace(/^@/, ''))
    return accounts.filter((a) => !f || fold(`${a.displayName} ${a.username ?? ''} ${a.ownership.citySlug ?? ''} ${PLATFORM[a.platform].label}`).includes(f)).slice(0, 50)
  }, [accounts, q])
  useEffect(() => {
    if (!open) return
    input.current?.focus()
    const off = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', off)
    return () => document.removeEventListener('mousedown', off)
  }, [open])
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(true)
      }
    }
    document.addEventListener('keydown', k)
    return () => document.removeEventListener('keydown', k)
  }, [])
  useEffect(() => setI(0), [q])
  const go = (id: string) => {
    setOpen(false)
    setQ('')
    router.push(accountHref(id))
  }
  return (
    <div ref={box} className="relative min-w-0">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="listbox" aria-expanded={open} className={cn('flex h-9 min-w-0 max-w-[280px] items-center gap-2 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 text-[13px] hover:bg-[rgb(var(--color-surface))]', focus)} title="Hesap değiştir (Ctrl/⌘ K)">
        {cur ? <AccountAvatar account={cur} size={24} /> : <Users className={cn('h-4 w-4', muted)} aria-hidden />}
        {!compact ? <span className="min-w-0 truncate font-semibold">{cur ? handle(cur) : 'Hesap seç'}</span> : null}
        {!compact ? <kbd className={cn('ml-1 hidden rounded border border-[rgb(var(--color-border))] px-1 text-[10px] xl:inline', muted)}>⌘K</kbd> : null}
      </button>
      {open ? (
        <div className="absolute right-0 top-11 z-50 w-[min(360px,calc(100vw-24px))] overflow-hidden rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] shadow-xl max-sm:fixed max-sm:left-3 max-sm:right-3 max-sm:top-16 max-sm:w-auto">
          <div className="border-b border-[rgb(var(--color-border))] p-2">
            <input
              ref={input}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') (e.preventDefault(), setI((x) => Math.min(x + 1, list.length - 1)))
                if (e.key === 'ArrowUp') (e.preventDefault(), setI((x) => Math.max(x - 1, 0)))
                if (e.key === 'Enter' && list[i]) go(list[i].id)
                if (e.key === 'Escape') setOpen(false)
              }}
              placeholder="Hesap, il veya platform ara…"
              aria-label="Hesap ara"
              role="combobox"
              aria-expanded
              aria-controls="ss-switch-list"
              className={cn('h-9 w-full rounded-lg bg-[rgb(var(--color-surface))] px-3 text-[13px]', focus)}
            />
          </div>
          <ul id="ss-switch-list" role="listbox" className="max-h-[60vh] overflow-y-auto p-1">
            {list.length === 0 ? <li className={cn('px-3 py-4 text-[13px]', muted)}>Eşleşen hesap yok.</li> : null}
            {list.map((a, k) => (
              <li key={a.id} role="option" aria-selected={k === i}>
                <button type="button" onMouseEnter={() => setI(k)} onClick={() => go(a.id)} className={cn('flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left', k === i && 'bg-[rgb(var(--color-surface))]')}>
                  <AccountAvatar account={a} size={28} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold">{a.displayName}</span>
                    <span className={cn('block truncate text-[12px]', muted)}>
                      {a.username ? `@${a.username}` : PLATFORM[a.platform].label}
                    </span>
                  </span>
                  {a.workload?.awaitingMessages ? <CountBadge n={a.workload.awaitingMessages} /> : null}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

export function SocialShell({ active, title, crumbs, accountId, children, work }: { active: ScreenId | 'not_found'; title: string; crumbs?: Array<{ href: string; label: string }>; accountId?: string; children: ReactNode; work?: boolean }) {
  const [rail, setRail] = useState(false)
  const [drawer, setDrawer] = useState(false)
  useEffect(() => {
    let v: string | null = null
    try {
      v = localStorage.getItem(RAIL_KEY)
    } catch {
      /* saklama kapalı */
    }
    setRail(v === null ? window.innerWidth < 1280 : v === '1')
  }, [])
  const toggleRail = () =>
    setRail((x) => {
      try {
        localStorage.setItem(RAIL_KEY, x ? '0' : '1')
      } catch {
        /* yok say */
      }
      return !x
    })
  useEffect(() => {
    if (!drawer) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setDrawer(false)
    document.addEventListener('keydown', k)
    return () => document.removeEventListener('keydown', k)
  }, [drawer])
  return (
    <div data-sosyal="" className="admin-shell flex h-screen min-w-0 overflow-hidden bg-[rgb(var(--color-bg))] text-[rgb(var(--color-text))] supports-[height:100dvh]:h-[100dvh]">
      <div className="hidden lg:flex">
        <Sidebar active={active} rail={rail} onToggleRail={toggleRail} />
      </div>
      {drawer ? (
        <div className="fixed inset-0 z-[80] lg:hidden">
          <div className="absolute inset-0 bg-[rgb(9_16_28/0.55)]" onClick={() => setDrawer(false)} aria-hidden />
          <div role="dialog" aria-modal="true" aria-label="Menü" className="absolute inset-y-0 left-0 flex max-w-[86vw]">
            <Sidebar active={active} rail={false} drawer onNavigate={() => setDrawer(false)} />
            <button type="button" onClick={() => setDrawer(false)} aria-label="Menüyü kapat" className="absolute right-2 top-2.5 flex h-9 w-9 items-center justify-center rounded-lg text-white/80 hover:text-white">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      ) : null}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 sm:px-4">
          <button type="button" onClick={() => setDrawer(true)} className={cn('flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[rgb(var(--color-surface))] lg:hidden', focus)} aria-label="Menüyü aç">
            <Menu className="h-5 w-5" aria-hidden />
          </button>
          <div className="min-w-0 flex-1">
            {crumbs?.length ? (
              <nav aria-label="Konum" className={cn('flex min-w-0 items-center gap-1 text-[12px] leading-4', muted)}>
                {crumbs.map((c) => (
                  <span key={c.href} className="flex min-w-0 items-center gap-1">
                    <Link href={c.href} className="truncate hover:underline">
                      {c.label}
                    </Link>
                    <span aria-hidden>/</span>
                  </span>
                ))}
              </nav>
            ) : null}
            <h1 className="truncate text-[16px] font-bold leading-6 sm:text-[17px]">{title}</h1>
          </div>
          <AccountSwitcher currentId={accountId} compact={false} />
          <ThemeMenu />
          <Link href={`${BASE}/olustur${accountId ? `?hesap=${encodeURIComponent(accountId)}` : ''}`} className={cn('hidden h-9 items-center gap-1.5 rounded-lg bg-[rgb(var(--color-brand))] px-3 text-[13px] font-semibold text-white hover:brightness-110 sm:inline-flex', focus)}>
            <PenSquare className="h-4 w-4" aria-hidden /> İçerik oluştur
          </Link>
        </header>
        <main className={cn('min-h-0 min-w-0 flex-1 overflow-x-hidden', work ? 'flex flex-col overflow-hidden' : 'overflow-y-auto')}>{children}</main>
      </div>
    </div>
  )
}
