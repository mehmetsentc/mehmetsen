'use client'

/**
 * Stüdyo kabuğunun ortak durumu. Bayrak kapalıyken sağlayıcı hiçbir şey eklemez ve
 * useStudioShell() «kapalı» döner; mevcut ekranlar eskisi gibi çizilir.
 */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { applyThemeClass, getStoredTheme, resolveTheme, STUDIO_ATTR } from '@/lib/theme'
import { isStudioV2ShellEnabled } from '@/media-studio/featureFlag'
import { isStudioHandoff, isStudioWork, studioBack, studioCanonical, studioLocation, type StudioBack, type StudioLocation } from '@/media-studio/studioNav'

interface StudioShellState {
  /** Bayrak açık mı (menü her sayfada yeni düzende). */
  enabled: boolean
  /** Bu sayfa stüdyo kabuğunda mı. */
  active: boolean
  location: StudioLocation | null
  /** Geri düğmesinin hedefi; Genel Bakış'ta null. */
  back: StudioBack | null
  /** Stüdyodan Sosyal Medya'ya geçildi: dönüş şeridi gösterilir. */
  handoff: boolean
  /** Eski adres tek geçerli adrese taşınıyor: içerik yerine yükleniyor görünümü. */
  redirecting: boolean
  contentKey: number
  createOpen: boolean
  openCreate: () => void
  closeCreate: () => void
  /** Menüden bu adrese gidiliyor. */
  navigated: (href: string) => void
  actionsEl: HTMLElement | null
  setActionsEl: (el: HTMLElement | null) => void
  /** Üretim tezgâhı: ekran yüksekliğini doldurur, bölümler kendi içinde kayar. */
  work: boolean
  /** Stüdyo menüsü daraltılmış mı (masaüstü). */
  rail: boolean
  toggleRail: () => void
  /** Telefon / tablet: menü çekmecesi. */
  menuOpen: boolean
  setMenuOpen: (v: boolean) => void
}

const noop = () => undefined
const OFF: StudioShellState = { enabled: false, active: false, location: null, back: null, handoff: false, redirecting: false, contentKey: 0, createOpen: false, openCreate: noop, closeCreate: noop, navigated: noop, actionsEl: null, setActionsEl: noop, work: false, rail: false, toggleRail: noop, menuOpen: false, setMenuOpen: noop }
const Ctx = createContext<StudioShellState>(OFF)
export const useStudioShell = () => useContext(Ctx)

export function StudioShellProvider({ children }: { children: ReactNode }) {
  if (!isStudioV2ShellEnabled()) return <>{children}</>
  return <Provider>{children}</Provider>
}

/** Bu sayfa adres değişimini kendisi izler; yeniden kurulursa açık liste ve seçimler kaybolur. */
const SELF_SYNCED = '/admin/video'
/** Son açık stüdyo bölümü: üretim ekranından ve Sosyal Medya'dan buraya dönülür. Yalnız bu sekmede, oturum boyunca. */
const RAIL_KEY = 'nh_studio_rail'
const LAST_KEY = 'cms_studio_last'
function readLast(): StudioBack | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(LAST_KEY) ?? 'null') as Partial<StudioBack> | null
    return typeof v?.href === 'string' && v.href.startsWith('/admin/') && typeof v.label === 'string' ? { href: v.href, label: v.label } : null
  } catch {
    return null
  }
}

function Provider({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? ''
  const search = useSearchParams()?.toString() ?? ''
  const router = useRouter()
  const location = useMemo(() => studioLocation(pathname, search), [pathname, search])
  const canonical = useMemo(() => studioCanonical(pathname, search), [pathname, search])
  const [createOpen, setCreateOpen] = useState(false)
  const [actionsEl, setActionsEl] = useState<HTMLElement | null>(null)
  const [contentKey, setContentKey] = useState(0)

  const active = Boolean(location) || Boolean(canonical)
  // Tasarım sistemi (styles/tokens/studio.css) yalnız stüdyo sayfalarında geçerlidir. html'dedir: body'ye çizilen pencereler de alır.
  useLayoutEffect(() => {
    if (!active) return
    // Stüdyo her zaman koyudur; çıkınca kullanıcının seçtiği tema geri gelir.
    const el = document.documentElement
    const sync = () => applyThemeClass(resolveTheme(getStoredTheme()))
    el.setAttribute(STUDIO_ATTR, '')
    sync()
    return () => {
      el.removeAttribute(STUDIO_ATTR)
      sync()
    }
  }, [active])

  const [menuOpen, setMenuOpen] = useState(false)
  const [rail, setRail] = useState(false)
  useEffect(() => {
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
  useEffect(() => setMenuOpen(false), [pathname, search])
  const [last, setLast] = useState<StudioBack | null>(null)
  useEffect(() => {
    if (!location?.section || location.editor) {
      setLast(readLast())
      return
    }
    const here = { href: search ? `${pathname}?${search}` : pathname, label: location.title }
    setLast(here)
    try {
      sessionStorage.setItem(LAST_KEY, JSON.stringify(here))
    } catch {
      /* ignore */
    }
  }, [location, pathname, search])
  const handoff = isStudioHandoff(pathname, search)
  const back = useMemo(() => studioBack(location, last), [location, last])

  useEffect(() => {
    if (canonical) router.replace(canonical)
  }, [canonical, router])

  // Ekranlar adresi yalnız açılışta okur. Aynı sayfanın başka adresine menüden ya da geri/ileri ile
  // gidilince içerik yeniden kurulur; ekranın kendi yazdığı adres değişimi (replaceState) içeriği bozmaz.
  // İşaret kısa ömürlüdür ve menüde hedef adresle eşleşmelidir: yeni sekmede açılan bağlantı bu sayfayı etkilemez.
  const pending = useRef<{ at: number; href: string | null } | null>(null)
  const seen = useRef({ pathname, search })
  const navigated = useCallback((href: string) => {
    pending.current = { at: Date.now(), href }
    setCreateOpen(false)
  }, [])
  useEffect(() => {
    const onPop = () => void (pending.current = { at: Date.now(), href: null })
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  useEffect(() => {
    const prev = seen.current
    seen.current = { pathname, search }
    const p = pending.current
    pending.current = null
    const meant = p && Date.now() - p.at < 5_000 && (p.href === null || p.href === (search ? `${pathname}?${search}` : pathname))
    if (meant && prev.pathname === pathname && prev.search !== search && pathname !== SELF_SYNCED) setContentKey((k) => k + 1)
  }, [pathname, search])

  const openCreate = useCallback(() => setCreateOpen(true), [])
  const closeCreate = useCallback(() => setCreateOpen(false), [])
  const value = useMemo<StudioShellState>(
    () => ({ enabled: true, active, location, back, handoff, redirecting: Boolean(canonical), contentKey, createOpen, openCreate, closeCreate, navigated, actionsEl, setActionsEl, work: isStudioWork(location), rail, toggleRail, menuOpen, setMenuOpen }),
    [active, location, back, handoff, rail, toggleRail, menuOpen, canonical, contentKey, createOpen, openCreate, closeCreate, navigated, actionsEl],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
