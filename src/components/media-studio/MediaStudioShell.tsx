'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { FormEvent, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertCircle, ArrowDownToLine, LayoutGrid, Plus, Search, Settings } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { CMSHeader } from '@/components/admin/CMSHeader'
import { STUDIO_NAV, isStudioNavActive } from '@/media-studio/routes'
import { sessionSummary } from '@/media-studio/session'
import { useStudio } from '@/media-studio/useStudio'
import { cn } from '@/lib/utils'
import { focusRing } from './styles'
import { useStudioActions } from './studioActions'
import { useStudioLinks } from './studioLinks'
import { useStudioShell } from './shell/StudioShellContext'
import { STUDIO_CONTENT } from './shell/layout'
import { ImportTools } from './views/kutuphane/ImportTools'
import { Button, Note } from './ui'

const SUB_ICON: Record<string, LucideIcon> = {
  '/admin/media-studio': Plus,
  '/admin/media-studio/jobs': ArrowDownToLine,
  '/admin/media-studio/library': LayoutGrid,
  '/admin/media-studio/failed': AlertCircle,
  '/admin/media-studio/settings': Settings,
}

/** «Linkten İçe Aktar» alt sayfaları — Reels ve ayarlar kendi sekmesinde (AdminSectionTabs · media). */
const IMPORT_NAV = STUDIO_NAV.filter((item) => item.href !== '/admin/media-studio/reels')

export function MediaStudioShell({
  children,
  navPathname,
}: {
  children: React.ReactNode
  /** Dev preview only. Real admin routes use the live pathname. */
  navPathname?: string
}) {
  const livePathname = usePathname()
  const pathname = navPathname ?? livePathname
  const router = useRouter()
  const links = useStudioLinks()
  const actions = useStudioActions()
  const { active: shell, actionsEl, work } = useStudioShell()
  const session = useStudio()
  const quota = sessionSummary(session).quota
  const [query, setQuery] = useState('')

  const onSearch = (event: FormEvent) => {
    event.preventDefault()
    actions.setLibrary({ libraryQuery: query.trim() })
    router.push(links.href('/admin/media-studio/library'))
  }

  const isReels = pathname.startsWith('/admin/media-studio/reels')
  const isSettings = pathname.startsWith('/admin/media-studio/reels/ayarlar')

  // MEDYA-MERKEZI: ayrı sol ikon çubuğu ve ikinci başlık yok. Tek başlık + tek sekme satırı (CMSHeader → AdminSectionTabs).
  const tools = (id: string) => (
    <div className="flex items-center gap-3">
      <form onSubmit={onSearch} className="relative w-56 min-w-0">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[rgb(var(--color-muted))]" aria-hidden="true" />
        <label className="sr-only" htmlFor={id}>
          İndirilenlerde ara
        </label>
        <input
          id={id}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="İndirilenlerde ara"
          className={`h-9 w-full rounded-xl bg-[rgb(var(--color-surface))] pl-9 pr-3 text-sm text-[rgb(var(--color-text))] placeholder:text-[rgb(var(--color-muted))] ${focusRing}`}
        />
      </form>
      <div className="shrink-0 text-right" title="Kullanılan depolama">
        <p className="text-xs font-semibold tabular-nums text-[rgb(var(--color-text))]">
          {quota.usedLabel} / {quota.capLabel}
        </p>
        <div className="mt-1.5 ml-auto h-1.5 w-20 overflow-hidden rounded-full bg-[rgb(var(--color-surface))]" aria-hidden="true">
          <div className="h-full rounded-full" style={{ width: `${Math.round(quota.usedRatio * 100)}%`, backgroundColor: 'rgb(var(--admin-info))' }} />
        </div>
      </div>
    </div>
  )
  if (shell) {
    const notice = session.notice ? (
      <Note className="mb-4">
        <div className="flex items-center justify-between gap-3"><span>{session.notice}</span><Button size="sm" variant="ghost" onClick={() => actions.clearNotice()}>Kapat</Button></div>
      </Note>
    ) : null
    // Üretim tezgâhı (Reels) kendi kenar boşluğunu ve yüksekliğini verir
    if (work) return <div className="min-w-0 lg:h-full">{children}</div>
    return (
      <div className="min-w-0">
        {isReels ? null : <ImportTools query={query} setQuery={setQuery} onSearch={onSearch} quota={quota} search={/\/(jobs|failed)$|\/media-studio$/.test(pathname)} actionsEl={actionsEl} />}
        <div className={STUDIO_CONTENT}>
          {notice}
          {children}
        </div>
      </div>
    )
  }
  return (
    <div className="min-h-full min-w-0 bg-[rgb(var(--color-bg))]">
      <CMSHeader
        title="Medya Merkezi"
        subtitle={isSettings ? 'Ses, müzik ve sunucu varsayılanları' : isReels ? 'Haberden hızlı dikey video' : 'Linkten medya indirin, kütüphanede saklayın'}
      />
      {!isReels ? (
        <>
        {/* V2 kabuğunda masaüstünde bağlam satırında durur (ayrı satır açmaz); telefonda içeriğin üstünde kalır */}
        {shell && actionsEl ? createPortal(<div className="max-lg:hidden">{tools('studio-search-bar')}</div>, actionsEl) : null}
        <div className={shell ? 'lg:hidden' : 'px-4 pt-4 sm:px-6 lg:px-8'}>
          <div className={cn('flex flex-wrap items-center gap-3', shell ? cn(STUDIO_CONTENT, 'justify-end pb-0 sm:pb-0 md:pb-0') : 'mx-auto w-full max-w-[1480px] justify-between')}>
            {/* V2 kabuğunda alt sayfalar bağlam satırındadır */}
            <div className={cn('gap-1 overflow-x-auto rounded-xl bg-[rgb(var(--color-surface))] p-1', shell ? 'hidden' : 'flex')} aria-label="İçe aktarma">
              {IMPORT_NAV.map((item) => {
                const active = isStudioNavActive(pathname, item.href, item.exact)
                const Icon = SUB_ICON[item.href] ?? Plus
                return (
                  <Link
                    prefetch={false}
                    key={item.href}
                    href={links.href(item.href)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-medium',
                      focusRing,
                      active
                        ? 'bg-[rgb(var(--color-card))] text-[rgb(var(--color-text))] shadow-sm'
                        : 'text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]'
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {item.label}
                  </Link>
                )
              })}
            </div>
            {tools('studio-search')}
          </div>
        </div>
        </>
      ) : null}
      {session.notice ? (
        <div className="px-4 pt-4 sm:px-6 lg:px-8">
          <div className="mx-auto flex w-full max-w-[1480px] items-center justify-between gap-3 rounded-xl bg-[rgb(var(--color-surface))] px-4 py-3 text-sm text-[rgb(var(--color-text))]">
            <p>{session.notice}</p>
            <button type="button" className={`rounded-lg px-2 py-1 text-xs font-semibold ${focusRing}`} onClick={() => actions.clearNotice()}>
              Kapat
            </button>
          </div>
        </div>
      ) : null}
      <div className={shell ? STUDIO_CONTENT : cn('mx-auto w-full min-w-0 max-w-[1480px] px-4 sm:px-6 lg:px-8', isReels ? 'py-4' : 'py-6')}>{children}</div>
    </div>
  )
}
