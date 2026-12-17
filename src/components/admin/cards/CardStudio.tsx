'use client'

/**
 * MEDYA MERKEZİ · KART / POST — haber kartı şablonları tek yerde.
 * Solda/üstte şablon galerisi, altında haber seçici (arama + süzgeç). «Kart oluştur» Haberler'deki
 * aynı paneli (NewsCardPanel) açar: AI şablon önerir, içerik düzeltilir, boyut/imza seçilir, paylaşılır.
 * Etkinlik kartları (K1–K11) etkinlik verisi istediği için Etkinlik Stüdyosu'nda kalır; buradan bağlantı verilir.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Calendar, ImageIcon, LayoutTemplate, Loader2, Search, Star, Video } from 'lucide-react'
import toast from 'react-hot-toast'
import { cn } from '@/lib/utils'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { StudioLoadError } from '@/components/media-studio/shell/StudioStates'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { NewsCardPanel } from '@/components/admin/news/NewsCardPanel'
import { NEWS_CARD_INFO, NEWS_CARD_TEMPLATES } from '@/lib/newsCards/newsCardModel'
import { CardStudioV2 } from '@/components/media-studio/views/kutuphane/CardStudioV2'

type Item = { newsId: string; title: string; category: string; city: string | null; publishedAt: number | null; imageUrl: string | null; hasVideo: boolean; featured?: boolean }
type Filter = 'all' | 'featured' | 'media' | 'video'
const FILTERS: Array<[Filter, string, typeof Star]> = [
  ['all', 'Tümü', LayoutTemplate],
  ['featured', 'Öne çıkan', Star],
  ['media', 'Görselli', ImageIcon],
  ['video', 'Videolu', Video],
]
const card = 'rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]'
const muted = 'text-[rgb(var(--color-muted))]'

function ago(ts: number | null): string {
  if (!ts) return ''
  const m = Math.round((Date.now() - ts) / 60000)
  if (m < 60) return `${Math.max(1, m)} dk önce`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} sa önce`
  return new Date(ts).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })
}

export function CardStudio() {
  const { active: shell } = useStudioShell()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [items, setItems] = useState<Item[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [next, setNext] = useState<number | null>(null)
  const [more, setMore] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const seq = useRef(0)

  const load = useCallback(async (append: boolean, before?: number | null) => {
    const my = ++seq.current
    if (append) setMore(true)
    else setItems(null)
    const p = new URLSearchParams({ filter })
    if (q.trim()) p.set('q', q.trim())
    if (append && before) p.set('before', String(before))
    const r = await reelsCall<{ items: Item[]; nextBefore: number | null }>('GET', `/api/admin/social/reels/news?${p}`)
    if (my !== seq.current) return
    setMore(false)
    setLoadError(r.ok || append ? null : r.error)
    if (!r.ok) {
      toast.error(r.error)
      if (!append) setItems([])
      return
    }
    setItems((cur) => (append ? [...(cur ?? []), ...r.data.items] : r.data.items))
    setNext(r.data.nextBefore)
  }, [filter, q])

  useEffect(() => {
    const t = setTimeout(() => void load(false), q ? 350 : 0)
    return () => clearTimeout(t)
  }, [load, q])

  if (shell) {
    return <CardStudioV2 q={q} setQ={setQ} filter={filter} setFilter={(v) => setFilter(v as Filter)} filters={FILTERS.map(([id, label]) => [id, label] as const)} items={items} error={loadError} hasMore={Boolean(next)} more={more} onMore={() => void load(true, next)} onRetry={() => void load(false)} ago={ago} />
  }

  return (
    <div className={cn('mx-auto flex w-full flex-col gap-6', !shell && 'max-w-[1400px]')}>
      {/* ŞABLON GALERİSİ */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-bold">Haber kartı şablonları</h2>
            <p className={cn('text-[13px]', muted)}>Haberi seçin; AI en uygun şablonu önerir, içeriği düzeltip 4:5, 9:16 ya da 1:1 olarak üretirsiniz.</p>
          </div>
          <Link href="/admin/etkinlik-studyosu" prefetch={false} className="inline-flex items-center gap-1.5 rounded-lg border border-[rgb(var(--color-border))] px-3 py-1.5 text-[13px] font-semibold hover:border-[rgb(var(--color-brand))]">
            <Calendar className="h-4 w-4 text-orange-500" /> Etkinlik kartları (11 şablon)
          </Link>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 xl:grid-cols-9">
          {NEWS_CARD_TEMPLATES.map((t) => {
            const i = NEWS_CARD_INFO[t]
            return (
              <div key={t} className={cn(card, 'flex flex-col overflow-hidden')}>
                <div className="flex aspect-[4/5] flex-col justify-end gap-1 p-2.5" style={{ background: i.bg, color: i.text }}>
                  <span className="h-1 w-8 rounded" style={{ background: i.accent }} />
                  <span className="text-[12px] font-extrabold leading-tight">{i.label}</span>
                  {i.set ? <span className="text-[10px] opacity-75">Kaydırmalı set</span> : null}
                </div>
                <div className={cn('px-2 py-1.5 text-[11px] leading-snug', muted)}>{i.desc}</div>
              </div>
            )
          })}
        </div>
      </section>

      {/* HABER SEÇİCİ */}
      <section className={cn(card, 'flex flex-col gap-3 p-4')}>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-[15px] font-bold">Habere kart oluştur</h2>
          <label className="relative min-w-[220px] flex-1 sm:max-w-sm">
            <Search className={cn('pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2', muted)} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Başlık, il, kategori ara…" aria-label="Haber ara" className="w-full rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] py-2 pl-8 pr-3 text-sm" />
          </label>
          <div className="flex gap-1" role="tablist" aria-label="Süzgeç">
            {FILTERS.map(([id, label, Icon]) => (
              <button key={id} type="button" role="tab" aria-selected={filter === id} onClick={() => setFilter(id)} className={cn('inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[12px] font-semibold', filter === id ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand))]/10 text-[rgb(var(--color-brand))]' : 'border-[rgb(var(--color-border))]')}>
                <Icon className="h-3.5 w-3.5" /> {label}
              </button>
            ))}
          </div>
        </div>
        {items === null ? (
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-[76px] animate-pulse rounded-lg bg-[rgb(var(--color-surface))]" />)}</div>
        ) : !items.length ? (
          <StudioLoadError error={loadError} onRetry={() => void load(false)}>
            <p className={cn('rounded-lg border border-dashed border-[rgb(var(--color-border))] p-8 text-center text-sm', muted)}>Eşleşen haber yok.</p>
          </StudioLoadError>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((n) => (
              <li key={n.newsId} className="flex min-w-0 items-center gap-3 rounded-lg border border-[rgb(var(--color-border))] p-2">
                <div className="h-[60px] w-[60px] shrink-0 overflow-hidden rounded-md bg-[rgb(var(--color-surface))]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {n.imageUrl ? <img src={n.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" /> : null}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="line-clamp-2 text-[13px] font-semibold leading-snug">{n.title}</div>
                  <div className={cn('mt-0.5 truncate text-[11px]', muted)}>{[n.category, n.city, ago(n.publishedAt)].filter(Boolean).join(' · ')}</div>
                </div>
                <button type="button" onClick={() => setOpen(n.newsId)} className="shrink-0 rounded-lg bg-[rgb(var(--color-brand))] px-3 py-2 text-[12px] font-semibold text-white">Kart oluştur</button>
              </li>
            ))}
          </ul>
        )}
        {items && next ? (
          <button type="button" disabled={more} onClick={() => void load(true, next)} className="mx-auto inline-flex items-center gap-2 rounded-lg border border-[rgb(var(--color-border))] px-4 py-2 text-sm font-semibold disabled:opacity-50">
            {more ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Daha fazla haber
          </button>
        ) : null}
      </section>
      {open ? <NewsCardPanel newsId={open} onClose={() => setOpen(null)} /> : null}
    </div>
  )
}
