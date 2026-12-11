'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'

/** Sekmeler mantıksal gruplara ayrılır: aynı işi yapan sayfalar yan yana durur. */
const GROUPS = [
  {
    label: 'Yönetim',
    tabs: [
      { href: '/admin/social/overview', label: 'Genel Bakış' },
      { href: '/admin/social/accounts', label: 'Hesaplar' },
      { href: '/admin/social/automation', label: 'Otomasyon' },
      { href: '/admin/social/agent', label: 'Vekil Editör' },
    ],
  },
  {
    label: 'Yayın ve etkileşim',
    tabs: [
      { href: '/admin/social/shares', label: 'Paylaşımlar' },
      { href: '/admin/social/comments', label: 'Yorumlar' },
      { href: '/admin/social/inbox', label: 'Gelen kutusu' },
    ],
  },
  {
    label: 'Stüdyolar',
    tabs: [
      { href: '/admin/social/gorsel', label: 'Post Kartı' },
      { href: '/admin/social/reels', label: 'Reels' },
      { href: '/admin/social/studio', label: 'Video Stüdyosu' },
      { href: '/admin/social/sound', label: 'İl Ses ve Renk' },
    ],
  },
  {
    label: 'İller',
    tabs: [
      { href: '/admin/social/network', label: 'İl Ağı' },
      { href: '/admin/social/places', label: 'Konumlar' },
    ],
  },
] as const

/** Sosyal medya yönetimi sekmeleri (merkez / il yöneticisi). */
export function SocialAdminNav() {
  const path = usePathname()
  return (
    <nav className="mb-4 flex items-end gap-1 overflow-x-auto border-b border-[rgb(var(--color-border))]" aria-label="Sosyal medya yönetimi">
      {GROUPS.map((g, gi) => (
        <div key={g.label} className={cn('flex shrink-0 items-end gap-1', gi > 0 && 'ml-2 border-l border-[rgb(var(--color-border))] pl-2')}>
          {g.tabs.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              aria-current={path === t.href ? 'page' : undefined}
              title={`${g.label} · ${t.label}`}
              className={cn(
                'whitespace-nowrap border-b-2 px-2.5 py-2 text-sm font-semibold',
                path === t.href ? 'border-blue-600 text-[rgb(var(--color-text))]' : 'border-transparent text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]',
              )}
            >
              {t.label}
            </Link>
          ))}
        </div>
      ))}
      <Link href="/admin/social" className="ml-auto shrink-0 whitespace-nowrap px-3 py-2 text-xs text-[rgb(var(--color-muted))] underline">
        Haber paylaşım masası
      </Link>
    </nav>
  )
}
