'use client'

/**
 * MEDYA STÜDYOSU V2 — ortak kabuk: sabit üst çubuk + (varsa) bağlam satırı + içerik.
 * Admin yerleşiminin içinde, kaydırılan alanın ÜSTÜNDE durur; sayfa değişirken ve yüklenirken kaybolmaz.
 * Sol menü CMSSidebar'ın kendi «Medya Stüdyosu» grubudur; ikinci menü yoktur.
 */
import { Fragment, useEffect, useRef, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowLeft, PanelLeftClose, PanelLeftOpen, Plus } from 'lucide-react'
import { CMSHeaderBar } from '@/components/admin/CMSHeader'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { cn } from '@/lib/utils'
import { STUDIO_ROOT_LABEL, STUDIO_SECTIONS, studioCreateGroup, visibleCreateGroups, visibleStudioSections, visibleStudioTabs } from '@/media-studio/studioNav'
import { focusRing } from '../styles'
import { StudioCreateMenu } from './StudioCreateMenu'
import { useStudioShell } from './StudioShellContext'
import { StudioErrorBoundary, StudioLoading } from './StudioStates'

/** Yan menüde ve mobil şeritte aynı ana düğme. */
export function StudioCreateButton({ compact }: { compact?: boolean }) {
  const { openCreate, createOpen } = useStudioShell()
  const { can } = useCmsAuth()
  if (!visibleCreateGroups(can).length) return null
  return (
    <button
      type="button"
      onClick={openCreate}
      data-tip={compact ? undefined : 'Yeni İçerik'}
      aria-haspopup="dialog"
      aria-expanded={createOpen}
      className={cn(
        'flex shrink-0 items-center justify-center gap-2 rounded-[10px] bg-[rgb(var(--color-brand))] text-[13px] font-semibold text-white transition hover:opacity-90',
        compact ? 'h-9 px-3' : 'h-10 w-full px-3 max-xl:px-0',
        focusRing,
      )}
    >
      <Plus className="h-4 w-4" aria-hidden="true" />
      <span className={compact ? undefined : 'max-xl:sr-only'}>{compact ? 'Yeni' : 'Yeni İçerik'}</span>
    </button>
  )
}

export function StudioTopBar() {
  const { active, location, back, handoff, setActionsEl, navigated, openCreate, rail, railToggle } = useStudioShell()
  const { can } = useCmsAuth()
  // Telefonda şerit kayar: etkin bölüm ve alt sekme ekranın dışında kalmasın.
  const bar = useRef<HTMLDivElement>(null)
  useEffect(() => {
    bar.current?.querySelectorAll<HTMLElement>('nav [aria-current=page]').forEach((el) => {
      const nav = el.closest('nav')
      if (nav) nav.scrollLeft = el.offsetLeft - nav.offsetLeft - (nav.clientWidth - el.offsetWidth) / 2
    })
  }, [active, location?.section, location?.tab])
  if (!active)
    return handoff && back ? (
      <div data-studio-handoff="" className="flex min-h-11 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 py-1.5 text-[13px] sm:px-4 md:px-6">
        <Link href={back.href} className={cn('inline-flex h-8 items-center gap-1.5 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2.5 font-semibold text-[rgb(var(--color-text))]', focusRing)}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Medya Stüdyosu: {back.label}
        </Link>
        <span className="text-[rgb(var(--color-muted))]">Şu an Sosyal Medya bölümündesiniz.</span>
      </div>
    ) : null
  const section = STUDIO_SECTIONS.find((s) => s.id === location?.section)
  const tabs = section ? visibleStudioTabs(section.id, can) : []
  const making = location?.create
  const title = location?.title ?? section?.label ?? STUDIO_ROOT_LABEL
  return (
    <div ref={bar} className="shrink-0" data-studio-shell="">
      <CMSHeaderBar
        title={title}
        leading={
          <>
            <button
              type="button"
              onClick={() => railToggle.current()}
              title={rail ? 'Menüyü genişlet' : 'Menüyü daralt'}
              aria-label={rail ? 'Sol menüyü genişlet' : 'Sol menüyü daralt'}
              aria-expanded={!rail}
              className={cn('hidden h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))] hover:text-[rgb(var(--color-text))] xl:inline-flex', focusRing)}
            >
              {rail ? <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden="true" /> : <PanelLeftClose className="h-[18px] w-[18px]" aria-hidden="true" />}
            </button>
            {making && back ? (
              <Link href={back.href} onClick={() => navigated(back.href)} title={`Geri: ${back.label}`} aria-label={`Geri: ${back.label}`} className={cn('inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[rgb(var(--color-border))] text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]', focusRing)}>
                <ArrowLeft className="h-[18px] w-[18px]" aria-hidden="true" />
              </Link>
            ) : null}
          </>
        }
        breadcrumb={
          <ol className="flex min-w-0 items-center gap-1.5">
            <li className="shrink-0">
              {title === 'Genel Bakış' ? STUDIO_ROOT_LABEL : <Link href="/admin/video" onClick={() => navigated('/admin/video')} className={cn('rounded hover:text-[rgb(var(--color-text))]', focusRing)}>{STUDIO_ROOT_LABEL}</Link>}
            </li>
            {making ? (
              <li className="flex min-w-0 items-center gap-1.5 before:content-['/']">
                <button type="button" onClick={openCreate} aria-haspopup="dialog" className={cn('truncate rounded hover:text-[rgb(var(--color-text))]', focusRing)}>{studioCreateGroup(making)}</button>
              </li>
            ) : null}
            {section && section.id !== 'genel' && section.label !== title ? (
              <li className="flex min-w-0 items-center gap-1.5 before:content-['/']">
                <Link href={section.href} onClick={() => navigated(section.href)} className={cn('truncate rounded hover:text-[rgb(var(--color-text))]', focusRing)}>{section.label}</Link>
              </li>
            ) : null}
          </ol>
        }
      />
      {/* telefon / tablet: yan menü yok; bölümler tek kaydırılabilir şeritte */}
      <div className="flex h-12 items-center gap-1.5 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] pl-3 lg:hidden">
        <StudioCreateButton compact />
        <nav aria-label={STUDIO_ROOT_LABEL} className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-1 pr-3 scrollbar-hide">
        {visibleStudioSections(can).map((s) => {
          const on = s.id === location?.section
          return (
            <Link key={s.id} href={s.href} onClick={() => navigated(s.href)} aria-current={on ? 'page' : undefined} className={cn('flex h-9 shrink-0 items-center rounded-[10px] px-3 text-[13px] font-semibold', on ? 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text))]' : 'text-[rgb(var(--color-muted))]', focusRing)}>
              {s.label}
            </Link>
          )
        })}
        </nav>
      </div>
      <div className={cn('flex h-11 items-stretch gap-3 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-3 sm:px-4 md:px-6', tabs.length < 2 && 'has-[[data-studio-actions]:empty]:hidden')}>
        {tabs.length > 1 ? (
          <nav aria-label={section?.label} className="flex min-w-0 flex-1 gap-1 overflow-x-auto scrollbar-hide">
            {tabs.map((t) => {
              const on = t.href === location?.tab
              return (
                <Link key={t.href} href={t.href} onClick={() => navigated(t.href)} aria-current={on ? 'page' : undefined} className={cn('relative flex shrink-0 items-center whitespace-nowrap px-3 text-[13px] font-medium', on ? 'text-[rgb(var(--color-text))] after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-[rgb(var(--color-brand))]' : 'text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]', focusRing)}>
                  {t.label}
                </Link>
              )
            })}
          </nav>
        ) : null}
        <div ref={setActionsEl} data-studio-actions="" className="ml-auto flex shrink-0 items-center gap-2 empty:hidden" />
      </div>
      <StudioCreateMenu />
    </div>
  )
}

const ACCENT_SCREENS = ['/admin/liste-studyosu', '/admin/teknoloji-studyosu', '/admin/etkinlik-studyosu', '/admin/reklam-studyosu', '/admin/karakter-studyosu']

/** Kabuk kapalıyken içerik aynen geçer. */
export function StudioContent({ children }: { children: ReactNode }) {
  const { active, redirecting, contentKey } = useStudioShell()
  const pathname = usePathname() ?? ''
  if (!active) return <>{children}</>
  if (redirecting) return <StudioLoading />
  const body = (
    <StudioErrorBoundary resetKey={pathname}>
      <Fragment key={contentKey}>{children}</Fragment>
    </StudioErrorBoundary>
  )
  // Kendi vurgu rengi olan stüdyolar kabukta marka rengini kullanır (styles/tokens/admin.css)
  return ACCENT_SCREENS.includes(pathname) ? <div data-studio-accent="">{body}</div> : body
}
