'use client'

/**
 * Faz 01 — Social Studio sayfa içi gezinme.
 *
 * Sol menü bölümü seçer (Genel Bakış, Hesap Merkezi, …); bu satır yalnız o bölümün
 * sekmelerini gösterir. Küçük ekranda (sol menü yokken) bölüm seçici de burada çıkar.
 * Tek kaynak: src/lib/admin/socialStudioNav.ts. Eski URL'ler değişmedi.
 */

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useMemo } from 'react'
import { cn } from '@/lib/utils'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { isMediaStudioEnabled } from '@/media-studio/featureFlag'
import {
  findSocialStudioLocation,
  resolveSocialTabHref,
  tabMatchesPath,
  visibleSocialStudioSections,
} from '@/lib/admin/socialStudioNav'

export function SocialAdminNav() {
  const pathname = usePathname() ?? ''
  const router = useRouter()
  const { can, isSuperAdmin } = useCmsAuth()
  const media = isMediaStudioEnabled()

  const sections = useMemo(() => visibleSocialStudioSections({ can, isSuperAdmin }), [can, isSuperAdmin])
  const location = findSocialStudioLocation(pathname)
  const current = sections.find((s) => s.id === location?.section.id) ?? null

  return (
    <nav className="mb-4" aria-label="Social Studio">
      {/* Küçük ekran: bölüm seçici (sol menü bu genişlikte görünmez) */}
      <div className="mb-2 lg:hidden">
        <label className="sr-only" htmlFor="social-studio-section">Social Studio bölümü</label>
        <select
          id="social-studio-section"
          value={current?.id ?? ''}
          onChange={(e) => {
            const next = sections.find((s) => s.id === e.target.value)
            if (next) router.push(resolveSocialTabHref(next.tabs[0].href, media))
          }}
          className="w-full rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-2 text-sm font-semibold text-[rgb(var(--color-text))]"
        >
          {current ? null : <option value="">Bölüm seçin…</option>}
          {sections.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
              {s.tabs.every((t) => t.planned) ? ' (yakında)' : ''}
            </option>
          ))}
        </select>
      </div>

      {current && current.tabs.length > 1 ? (
        <div className="flex items-end gap-1 overflow-x-auto border-b border-[rgb(var(--color-border))]" role="tablist" aria-label={current.label}>
          {current.tabs.map((t) => {
            const active = tabMatchesPath(t, pathname) || (t.href === '/admin/social/reels' && pathname.startsWith('/admin/media-studio/reels'))
            return (
              <Link
                key={t.href}
                href={resolveSocialTabHref(t.href, media)}
                role="tab"
                aria-selected={active}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'whitespace-nowrap border-b-2 px-3 py-2 text-sm font-semibold',
                  active
                    ? 'border-[rgb(var(--color-brand))] text-[rgb(var(--color-text))]'
                    : 'border-transparent text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]',
                )}
              >
                {t.label}
              </Link>
            )
          })}
        </div>
      ) : (
        <div className="border-b border-[rgb(var(--color-border))]" aria-hidden />
      )}
    </nav>
  )
}
