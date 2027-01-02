'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { usePathname, useSearchParams } from 'next/navigation'
import { ChevronRight, X, Search, Loader2 } from 'lucide-react'
import { adminNewsService, type AdminNewsItem } from '@/services/adminNewsService'
import { getCategoryLabel } from '@/lib/newsMapper'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { adminNavTree } from '@/lib/admin/adminNav'
import { adminNavFlags } from '@/components/admin/shell/navFlags'
import { useMobileAdmin } from './MobileAdminContext'
import { mChip } from './mobileUi'
import { mobileTitle } from './mobileTitles'
import { searchScreens } from './searchScreens'

const SearchProjects = dynamic(() => import('./SearchProjects').then((m) => m.SearchProjects), { ssr: false })
const STATUS_TEXT: Record<string, string> = { published: 'Yayında', pending: 'Onay bekliyor', draft: 'Taslak', archived: 'Arşiv', removed: 'Kaldırıldı', review: 'İnceleme' }

const LAST_KEY = 'nahaber_mobile_admin_last_screens'
const RECENT_KEY = 'nahaber_mobile_admin_recent_search'

export function MobileSearchSheet() {
  const { searchOpen, closeSearch } = useMobileAdmin()
  const [q, setQ] = useState('')
  const [loading, setLoading] = useState(false)
  const [results, setResults] = useState<AdminNewsItem[]>([])
  const [failed, setFailed] = useState(false)
  const [recent, setRecent] = useState<string[]>([])
  const [last, setLast] = useState<Array<{ href: string; label: string }>>([])
  const [scope, setScope] = useState<'tum' | 'haber' | 'proje' | 'ekran'>('tum')
  const pathname = usePathname()
  const search = useSearchParams()?.toString() ?? ''
  const { can, isSuperAdmin } = useCmsAuth()
  const tree = useMemo(() => adminNavTree(adminNavFlags(), { can, isSuperAdmin }), [can, isSuperAdmin])
  const canStudio = can('social:view')
  const screens = searchScreens(tree, q)

  // Son açılan ekranlar: adres süzgeciyle birlikte saklanır, geri dönünce aynı liste açılır
  useEffect(() => {
    const label = mobileTitle(pathname, search)
    if (!label || pathname === '/admin') return
    try {
      const cur = JSON.parse(localStorage.getItem(LAST_KEY) ?? '[]') as Array<{ href: string; label: string }>
      localStorage.setItem(LAST_KEY, JSON.stringify([{ href: search ? `${pathname}?${search}` : pathname, label }, ...cur.filter((x) => x.label !== label)].slice(0, 5)))
    } catch {
      /* depolama kapalı */
    }
  }, [pathname, search])

  useEffect(() => {
    if (!searchOpen) return
    try {
      setLast(JSON.parse(localStorage.getItem(LAST_KEY) ?? '[]') as Array<{ href: string; label: string }>)
      const raw = localStorage.getItem(RECENT_KEY)
      if (raw) setRecent(JSON.parse(raw) as string[])
    } catch {
      /* ignore */
    }
  }, [searchOpen])

  useEffect(() => {
    if (!searchOpen) return
    const term = q.trim()
    if (term.length < 2 || scope === 'proje' || scope === 'ekran') {
      setResults([])
      return
    }
    const tid = window.setTimeout(() => {
      void (async () => {
        setLoading(true)
        setFailed(false)
        try {
          const [{ posts }, tagHits] = await Promise.all([
            adminNewsService.list('all', undefined, undefined, 40),
            adminNewsService.searchByTag(term).catch(() => [] as AdminNewsItem[]),
          ])
          const lower = term.toLocaleLowerCase('tr')
          const fromList = posts.filter((p) =>
            [p.title, p.spot, p.summary, p.categoryId, ...(p.tags ?? [])]
              .join(' ')
              .toLocaleLowerCase('tr')
              .includes(lower)
          )
          const map = new Map<string, AdminNewsItem>()
          for (const p of [...fromList, ...tagHits]) map.set(p.id, p)
          setResults([...map.values()].slice(0, 30))
        } catch {
          setResults([])
          setFailed(true)
        } finally {
          setLoading(false)
        }
      })()
    }, 350)
    return () => window.clearTimeout(tid)
  }, [q, searchOpen, scope])

  function remember(term: string) {
    const next = [term, ...recent.filter((r) => r !== term)].slice(0, 8)
    setRecent(next)
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next))
    } catch {
      /* ignore */
    }
  }

  if (!searchOpen) return null

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-[rgb(var(--color-bg))] lg:hidden">
      <div
        className="flex items-center gap-2 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-2"
        style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}
      >
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[rgb(var(--color-muted))]" />
          <input
            autoFocus
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Panelde ara"
            placeholder="Haber, ekran veya ayar ara"
            className="h-11 w-full rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] pl-10 pr-3 text-base text-[rgb(var(--color-text))] outline-none"
            enterKeyHint="search"
          />
        </div>
        <button
          type="button"
          onClick={closeSearch}
          className="flex h-11 w-11 items-center justify-center rounded-xl text-[rgb(var(--color-muted))]"
          aria-label="Kapat"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div role="group" aria-label="Arama alanı" className="mb-4 flex gap-2 overflow-x-auto">
          {([['tum', 'Tümü'], ['haber', 'Haberler'], ...(canStudio ? [['proje', 'Projeler'] as const] : []), ['ekran', 'Ayarlar']] as const).map(([v, l]) => <button key={v} type="button" aria-pressed={scope === v} onClick={() => setScope(v)} className={mChip(scope === v)}>{l}</button>)}
        </div>
        {q.trim().length < 2 && scope !== 'proje' && last.length ? (
          <div className="mb-5">
            <p className="mb-1 text-[15px] font-semibold text-[rgb(var(--color-text))]">Son açılan</p>
            {last.map((x) => <Link key={x.href} href={x.href} onClick={closeSearch} className="flex min-h-12 items-center gap-2 border-b border-[rgb(var(--color-border))] text-[15px] text-[rgb(var(--color-text))]"><span className="min-w-0 flex-1 truncate">{x.label}</span><ChevronRight className="h-4 w-4 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden /></Link>)}
          </div>
        ) : null}
        {scope === 'proje' ? <SearchProjects q={q} onOpen={closeSearch} /> : null}
        {scope !== 'haber' && scope !== 'proje' && screens.length ? (
          <div className="mb-5">
            <p className="mb-1 text-[15px] font-semibold text-[rgb(var(--color-text))]">Ekranlar</p>
            {screens.map((x) => (
              <Link key={x.href} href={x.href} onClick={closeSearch} className="flex min-h-12 items-center gap-2 border-b border-[rgb(var(--color-border))] text-[15px] text-[rgb(var(--color-text))]">
                <span className="min-w-0 flex-1 truncate">{x.label} <span className="text-[13px] text-[rgb(var(--color-muted))]">{x.area}</span></span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden />
              </Link>
            ))}
          </div>
        ) : null}
        {scope === 'proje' ? null : q.trim().length < 2 ? (
          <div>
            <p className="mb-2 text-[15px] font-semibold text-[rgb(var(--color-text))]">
              Son aramalar
            </p>
            {recent.length === 0 ? (
              <p className="py-8 text-center text-sm text-[rgb(var(--color-muted))]">Haber başlığı, etiket ya da ekran adı yaz.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {recent.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setQ(r)}
                    className="rounded-full bg-[rgb(var(--color-surface))] min-h-11 px-4 text-[14px] font-medium text-[rgb(var(--color-text))]"
                  >
                    {r}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : scope === 'ekran' ? (screens.length ? null : <p role="status" className="py-10 text-center text-[15px] text-[rgb(var(--color-muted))]">Bu adla ekran yok.</p>) : loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-[rgb(var(--color-brand))]" />
          </div>
        ) : results.length === 0 ? (
          <p role="status" className="py-10 text-center text-[15px] text-[rgb(var(--color-muted))]">{failed ? 'Haberler okunamadı. Bağlantını kontrol edip yeniden yaz.' : 'Son haberlerde eşleşme yok.'}</p>
        ) : (
          <div className="space-y-1">
            <p className="mb-2 text-[15px] font-semibold text-[rgb(var(--color-text))]">
              Haberler · {results.length}
            </p>
            {results.map((p) => (
              <Link
                key={p.id}
                href={p.status === 'published' ? `/admin/news/${p.id}` : `/admin/news/${p.id}/edit`}
                onClick={() => {
                  remember(q.trim())
                  closeSearch()
                }}
                className="flex gap-3 rounded-xl px-2 py-3 active:bg-[rgb(var(--color-surface))]"
              >
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-[rgb(var(--color-surface))]">
                  {p.coverImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.coverImageUrl} alt="" className="h-full w-full object-cover" />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-[15px] font-semibold text-[rgb(var(--color-text))]">{p.title}</p>
                  <p className="mt-1 text-[13px] text-[rgb(var(--color-muted))]">
                    {getCategoryLabel(p.categoryId)} · {STATUS_TEXT[p.status ?? ''] ?? 'Taslak'}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
