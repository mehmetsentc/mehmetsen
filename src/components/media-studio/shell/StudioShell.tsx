'use client'

/**
 * MEDYA STÜDYOSU V2 — stüdyo sayfa başlığı + içerik çerçevesi. Menü ve üst çubuk ortak yönetim kabuğundadır
 * (ADMIN-SHELL); sayfa değişirken ve yüklenirken yerinde kalır. Tam ekran editörler (fixed) hepsinin üstünü örter.
 */
import { Fragment, useEffect, useRef, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { cn } from '@/lib/utils'
import { STUDIO_SECTIONS, studioDesc, visibleStudioTabs } from '@/media-studio/studioNav'
import { focusRing } from '../styles'
import { STUDIO_GUTTER } from './layout'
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

const MOBILE_TITLED = new Set(['/admin/video', '/admin/videos', '/admin/gorev-merkezi'])

/** Sayfa başlığı: ad, açıklama, sayfanın kendi işlemleri (CMSHeader `actions`) ve alt sekmeler. */
function StudioPageHead() {
  const { location, back, navigated, setActionsEl, work } = useStudioShell()
  const { can } = useCmsAuth()
  const pathname = usePathname() ?? ''
  const sekme = useSearchParams()?.get('sekme') ?? ''
  const tabsRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = tabsRef.current?.querySelector<HTMLElement>('[aria-current=page]')
    const nav = tabsRef.current
    if (el && nav) nav.scrollLeft = el.offsetLeft - nav.offsetLeft - (nav.clientWidth - el.offsetWidth) / 2
  }, [location?.tab])
  const section = STUDIO_SECTIONS.find((s) => s.id === location?.section)
  const tabs = section ? visibleStudioTabs(section.id, can) : []
  const desc = studioDesc(location)
  // Telefonda kütüphane ve şablon ekranları bütün bölümlerine kendi içinden gider; ikinci sekme şeridi yinelenmez.
  const phoneOwnsTabs = pathname === '/admin/videos' || (pathname === '/admin/video' && sekme === 'sablonlar')
  // Telefonda ekranın adı üst çubuktadır; burada ikinci kez yazılmaz.
  const inBar = MOBILE_TITLED.has(pathname) && (pathname !== '/admin/video' || ['', 'projeler', 'sablonlar'].includes(sekme))
  return (
    <div data-studio-shell="" className={cn('shrink-0', work ? 'w-full px-4 sm:px-6' : STUDIO_GUTTER)}>
      <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-3', work ? 'min-h-14 py-2.5' : 'pb-4 pt-5 max-sm:pt-4', inBar && 'max-lg:min-h-0 max-lg:pb-0 max-lg:pt-3')}>
        {location?.create && back ? (
          <Link href={back.href} onClick={() => navigated(back.href)} title={`Geri: ${back.label}`} aria-label={`Geri: ${back.label}`} className="st-btn st-btn-secondary w-10 px-0 max-lg:w-11"><ArrowLeft aria-hidden="true" /></Link>
        ) : null}
        <div className={cn('min-w-0', inBar && 'max-lg:hidden')}>
          <h1 className={cn('st-h1 truncate', work && 'text-[20px] leading-7 max-sm:text-[18px]')}>{location?.title}</h1>
          {desc ? <p className="st-meta mt-0.5">{desc}</p> : null}
        </div>
        <div ref={setActionsEl} data-studio-actions="" className="ml-auto flex min-w-0 flex-wrap items-center gap-2 empty:hidden max-lg:mb-3 max-sm:has-[input]:w-full" />
      </div>
      {tabs.length > 1 ? (
        <nav ref={tabsRef} aria-label={section?.label} className={cn('st-tabs', work ? 'mb-4' : 'mb-5', phoneOwnsTabs && 'max-lg:hidden')}>
          {tabs.map((t) => (
            <Link key={t.href} href={t.href} onClick={() => navigated(t.href)} aria-current={t.href === location?.tab ? 'page' : undefined}>{t.label}</Link>
          ))}
        </nav>
      ) : null}
    </div>
  )
}

const ACCENT_SCREENS = ['/admin/liste-studyosu', '/admin/teknoloji-studyosu', '/admin/etkinlik-studyosu', '/admin/reklam-studyosu', '/admin/karakter-studyosu']

/**
 * ADMIN-SHELL: stüdyo sayfaları artık yönetim panelinin TEK kabuğunda açılır (components/admin/shell/AdminShell.tsx).
 * Sol menü ve üst çubuk kabuğa aittir; burada yalnız stüdyo sayfa başlığı ve içerik çerçevesi kalır.
 */
export function StudioWorkspace({ children }: { children: ReactNode }) {
  const { redirecting, contentKey, work, location } = useStudioShell()
  const pathname = usePathname() ?? ''
  return (
    <>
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
    </>
  )
}
