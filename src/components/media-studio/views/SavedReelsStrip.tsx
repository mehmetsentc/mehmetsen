'use client'

/**
 * KAYDEDİLEN REELS (18 Ara 2026) — Genel Bakış'ta son kaydedilen videolar; tıklayınca Reels › Kaydedilenler açılır.
 * Veri Kaydedilenler sekmesiyle aynı uçtan (sunucu yetkisi orada); yetkisi olmayana panel hiç çizilmez.
 */
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, Bookmark, Film } from 'lucide-react'
import { reelsCall } from '@/components/admin/social/reelsApi'
// Yalnız tip: Kaydedilenler panelinin büyük kodu Genel Bakış'a yüklenmez
import type { LibraryItem } from '@/components/admin/social/ReelLibraryPanel'
import { STUDIO_SAVED_REELS_HREF } from '@/media-studio/studioNav'
import { EmptyState, ErrorState, Panel, Pill, Skeleton, Thumb } from '../ui'

const SHOW = 8

/** Paylaşım özeti: yayın kaydından (başarılı hesap sayısı), belirsiz olan ayrı söylenir. */
export function shareSummary(it: LibraryItem): [label: string, tone: 'ok' | 'warn' | 'neutral'] {
  const ok = new Set((it.shares ?? []).filter((s) => s.status === 'succeeded').map((s) => `${s.platform}:${s.accountName ?? ''}`)).size
  if (ok) return [`Paylaşıldı · ${ok} hesap`, 'ok']
  if ((it.shares ?? []).some((s) => s.status === 'uncertain')) return ['Sonuç belirsiz', 'warn']
  if ((it.shares ?? []).some((s) => s.status === 'failed') && !(it.engagement?.platforms.length ?? 0)) return ['Paylaşılamadı', 'warn']
  // Kaydedilenler'deki isItemShared ile aynı kural: kayıtta yoksa okunan etkileşim de paylaşım sayılır
  return (it.engagement?.platforms.length ?? 0) > 0 ? ['Paylaşıldı', 'ok'] : ['Paylaşılmadı', 'neutral']
}

export function SavedReelsStrip({ visible }: { visible: boolean }) {
  const [items, setItems] = useState<LibraryItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [hidden, setHidden] = useState(false)
  const load = useCallback(async () => {
    setError(null)
    const r = await reelsCall<{ items: LibraryItem[] }>('GET', `/api/admin/social/reels/library?limit=${SHOW}&toplu=1`)
    if (r.ok) return setItems(r.data.items ?? [])
    if (r.status === 401 || r.status === 403) return setHidden(true)
    setError(r.error)
  }, [])
  useEffect(() => {
    if (visible && !items && !hidden) void load()
  }, [visible, items, hidden, load])
  if (hidden) return null
  return (
    <Panel title="Kaydedilen Reels" action={<Link href={STUDIO_SAVED_REELS_HREF} className="st-link">Tümü <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>} bodyClassName="p-4">
      {error && !items ? <ErrorState compact text={error} onRetry={() => void load()} /> : !items ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(128px,1fr))]">{Array.from({ length: SHOW }, (_, i) => <Skeleton key={i} className="aspect-[9/16]" />)}</div>
      ) : !items.length ? (
        <EmptyState compact icon={Bookmark} title="Kayıtlı video yok" text="Reels / Shorts'ta hazırladığınız videolar burada görünür." />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(128px,1fr))]">
          {items.slice(0, SHOW).map((it) => {
            const [label, tone] = shareSummary(it)
            return (
              <li key={it.newsId} className="min-w-0">
                <Link href={STUDIO_SAVED_REELS_HREF} prefetch={false} className="group block" title={it.headline}>
                  <Thumb src={it.coverUrl} icon={Film} className="aspect-[9/16] w-full rounded-lg transition-transform group-hover:-translate-y-0.5" />
                  <span className="mt-2 line-clamp-2 text-[13px] font-semibold leading-4 text-[rgb(var(--color-text))] group-hover:underline">{it.headline}</span>
                </Link>
                <Pill tone={tone} className="mt-1.5">{label}</Pill>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}
