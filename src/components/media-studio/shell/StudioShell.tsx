'use client'

/**
 * MEDYA STÜDYOSU V2 — stüdyoya özel çalışma alanı: kendi yan menüsü + üst çubuk + sayfa başlığı + içerik.
 * Menü ve üst çubuk sayfa değişirken ve yüklenirken yerinde kalır. Tam ekran editörler (fixed) hepsinin üstünü örter.
 */
import { Fragment, useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowLeft, X } from 'lucide-react'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { cn } from '@/lib/utils'
import { STUDIO_SECTIONS, studioDesc, visibleStudioTabs } from '@/media-studio/studioNav'
import { focusRing } from '../styles'
import { StudioHeader } from '../workspace/StudioHeader'
import { StudioSidebar } from '../workspace/StudioSidebar'
import { STUDIO_GUTTER } from './layout'
import { StudioCreateMenu } from './StudioCreateMenu'
import { useStudioShell } from './StudioShellContext'
import { StudioErrorBoundary, StudioLoading } from './StudioStates'

/** Stüdyodan Sosyal Medya'ya geçildiğinde dönüş şeridi. */
export function StudioHandoffBar() {
  const { handoff, back } = useStudioShell()
  if (!handoff || !back) return null
  return (
    <div data-studio-handoff="" className="flex min-h-11 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 py-1.5 text-[13px] sm:px-4 md:px-6">
      <Link href={back.href} className={cn('inline-flex h-8 items-center gap-1.5 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2.5 font-semibold text-[rgb(var(--color-text))]', focusRing)}>
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Medya Stüdyosu: {back.label}
      </Link>
      <span className="text-[rgb(var(--color-muted))]">Şu an Sosyal Medya bölümündesiniz.</span>
    </div>
  )
}

/** Sayfa başlığı: ad, açıklama, sayfanın kendi işlemleri (CMSHeader `actions`) ve alt sekmeler. */
function StudioPageHead() {
  const { location, back, navigated, setActionsEl, work } = useStudioShell()
  const { can } = useCmsAuth()
  const tabsRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = tabsRef.current?.querySelector<HTMLElement>('[aria-current=page]')
    const nav = tabsRef.current
    if (el && nav) nav.scrollLeft = el.offsetLeft - nav.offsetLeft - (nav.clientWidth - el.offsetWidth) / 2
  }, [location?.tab])
  const section = STUDIO_SECTIONS.find((s) => s.id === location?.section)
  const tabs = section ? visibleStudioTabs(section.id, can) : []
  const desc = studioDesc(location)
  return (
    <div data-studio-shell="" className={cn('shrink-0', work ? 'w-full px-4 sm:px-6' : STUDIO_GUTTER)}>
      <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-3', work ? 'min-h-16 py-3' : 'pb-5 pt-6 max-sm:pt-4')}>
        {location?.create && back ? (
          <Link href={back.href} onClick={() => navigated(back.href)} title={`Geri: ${back.label}`} aria-label={`Geri: ${back.label}`} className="st-btn st-btn-secondary w-10 px-0"><ArrowLeft aria-hidden="true" /></Link>
        ) : null}
        <div className="min-w-0">
          <h1 className={cn('st-h1 truncate', work && 'text-[20px] leading-7 max-sm:text-[18px]')}>{location?.title}</h1>
          {desc ? <p className="st-meta mt-0.5">{desc}</p> : null}
        </div>
        <div ref={setActionsEl} data-studio-actions="" className="ml-auto flex min-w-0 flex-wrap items-center gap-2 empty:hidden max-sm:has-[input]:w-full" />
      </div>
      {tabs.length > 1 ? (
        <nav ref={tabsRef} aria-label={section?.label} className={cn('st-tabs', work ? 'mb-4' : 'mb-5')}>
          {tabs.map((t) => (
            <Link key={t.href} href={t.href} onClick={() => navigated(t.href)} aria-current={t.href === location?.tab ? 'page' : undefined}>{t.label}</Link>
          ))}
        </nav>
      ) : null}
    </div>
  )
}

function MenuDrawer() {
  const { menuOpen, setMenuOpen } = useStudioShell()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!menuOpen) return
    box.current?.focus()
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false)
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [menuOpen, setMenuOpen])
  if (!menuOpen) return null
  return createPortal(
    <div className="fixed inset-0 z-[80] lg:hidden">
      <div className="absolute inset-0 bg-[rgb(9_16_28/0.55)]" onClick={() => setMenuOpen(false)} aria-hidden="true" />
      <div ref={box} role="dialog" aria-modal="true" aria-label="Menü" tabIndex={-1} className="absolute inset-y-0 left-0 flex max-w-[86vw] outline-none">
        <StudioSidebar drawer />
        <button type="button" onClick={() => setMenuOpen(false)} aria-label="Menüyü kapat" className="absolute right-3 top-6 flex h-10 w-10 items-center justify-center rounded-lg text-white/80 hover:text-white"><X className="h-5 w-5" /></button>
      </div>
    </div>,
    document.body,
  )
}

const ACCENT_SCREENS = ['/admin/liste-studyosu', '/admin/teknoloji-studyosu', '/admin/etkinlik-studyosu', '/admin/reklam-studyosu', '/admin/karakter-studyosu']

export function StudioWorkspace({ children }: { children: ReactNode }) {
  const { redirecting, contentKey, work, location } = useStudioShell()
  const pathname = usePathname() ?? ''
  return (
    <div className="admin-shell flex h-screen min-w-0 overflow-hidden bg-[rgb(var(--color-bg))] text-[rgb(var(--color-text))] supports-[height:100dvh]:h-[100dvh]">
      <div className="hidden lg:block"><StudioSidebar /></div>
      <MenuDrawer />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <StudioHeader />
        {/* relative: gizli (sr-only) etiketler bu alana bağlı kalsın, sayfanın altını uzatmasın */}
        <main className={cn('st-scroll relative min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden', work && 'flex flex-col')}>
          <StudioPageHead key={location?.title} />
          {/* Kendi vurgu rengi olan stüdyolar marka rengini kullanır (styles/tokens/admin.css) */}
          <div data-studio-accent={ACCENT_SCREENS.includes(pathname) ? '' : undefined} className={cn('min-w-0', work && 'lg:min-h-0 lg:flex-1')}>
            {redirecting ? (
              <StudioLoading />
            ) : (
              <StudioErrorBoundary resetKey={pathname}>
                <Fragment key={contentKey}>{children}</Fragment>
              </StudioErrorBoundary>
            )}
          </div>
        </main>
      </div>
      <StudioCreateMenu />
    </div>
  )
}
