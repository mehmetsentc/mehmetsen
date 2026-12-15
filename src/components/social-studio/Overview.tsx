'use client'

import Link from 'next/link'
import { cn } from '@/lib/utils'
import type { AccountCounts } from '@/lib/social/studio/accountPages'
import type { WorkspaceContent } from '@/lib/social/studio/content'
import { useResource, useWorkspace } from './StudioProvider'
import { navFor } from './nav'
import { btn, card, Loading, Notice, PageHead, providerName } from './ui'
import type { SocialAccountPlatform } from '@/lib/social/accounts/types'

export function Overview() {
  const { ws, can } = useWorkspace()
  const counts = useResource<{ counts: AccountCounts }>(can('accounts:view') ? '/accounts/summary' : null)
  const content = useResource<{ content: WorkspaceContent[] }>('/content')
  const c = counts.data?.counts
  const waiting = content.data?.content.filter((x) => x.status === 'submitted').length ?? 0
  const planned = navFor(ws.permissions).filter((i) => i.state === 'planned')

  return (
    <>
      <PageHead title="Genel Bakış">{ws.name} çalışma alanının hesapları ve içerikleri.</PageHead>
      {counts.error ? <Notice tone="bad">{counts.error}</Notice> : null}
      {c && c.needsReauth > 0 ? (
        <Notice tone="bad">
          {c.needsReauth} hesap yeniden bağlantı bekliyor. <Link className="font-semibold underline" href="/social-studio/accounts">Hesap Merkezi’ni aç</Link>
        </Notice>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <section className={cn(card, 'p-5')}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-bold">Bağlı hesaplar</h2>
            <Link className={btn} href="/social-studio/accounts">Hesap Merkezi</Link>
          </div>
          {counts.loading ? <Loading /> : null}
          {c ? (
            <>
              <p className="mt-3 text-sm">
                <strong className="text-2xl font-bold">{c.total}</strong> hesap, {c.active} etkin
              </p>
              <ul className="mt-4 divide-y divide-[rgb(var(--color-border))] text-sm">
                {Object.entries(c.byPlatform).filter(([, n]) => n).map(([p, n]) => (
                  <li key={p} className="flex justify-between py-2">
                    <span>{providerName(p as SocialAccountPlatform)}</span>
                    <span className="font-semibold tabular-nums">{n}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
        <section className={cn(card, 'p-5')}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-bold">İçerik</h2>
            <Link className={btn} href="/social-studio/queue">Kuyruğu aç</Link>
          </div>
          {content.loading ? <Loading /> : null}
          {content.error ? <p className="mt-3 text-sm text-red-700">{content.error}</p> : null}
          {content.data ? <p className="mt-3 text-sm">{content.data.content.length === 0 ? 'Henüz içerik hazırlanmadı.' : `${content.data.content.length} içerik, ${waiting} tanesi onay bekliyor.`}</p> : null}
        </section>
      </div>
      {planned.length ? (
        <p className="mt-6 max-w-[65ch] text-sm text-[rgb(var(--text-secondary))]">Henüz açık olmayan bölümler: {planned.map((i) => i.label).join(', ')}. Bu bölümler için rakam gösterilmez.</p>
      ) : null}
    </>
  )
}
