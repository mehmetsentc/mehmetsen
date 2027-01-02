'use client'

import { M_CARD, M_PRIMARY, M_SECONDARY, MInfo } from '@/components/admin/mobile/mobileUi'
import { MobilePlacePick, type Place } from '@/components/admin/mobile/MobilePlacePick'
import { fuzzyMatchProvinceSlug } from '@/constants/cities'
import { cn } from '@/lib/utils'
import Link from 'next/link'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, ChevronRight, ExternalLink, Layers, X } from 'lucide-react'
import { RawTranslateBox } from './RawTranslateBox'
import { EDITORIAL_STATUS_LABELS, crawlerStatusLabel, extractionMethodLabel, imageSourceLabel } from '@/services/crawler/editorial/labels'

interface MediaRow {
  sourceUrl: string
  status: string
  isPrimary?: boolean
  discoveryMethod?: string
  imageSource?: string | null
  imageConfidence?: number | null
  altText?: string | null
}

interface ArticleDetail {
  id: string
  title: string | null
  sourceName: string
  originalUrl: string
  canonicalUrl: string | null
  publishedAt: string | Date | null
  fetchedAt: string | Date | null
  countryCode: string | null
  city: string | null
  district?: string | null
  wordCount: number | null
  extractionConfidence: number | null
  qualityStatus: string
  editorialStatus: keyof typeof EDITORIAL_STATUS_LABELS | string
  extractionMethod?: string | null
  mainImageUrl: string | null
  articleBodyText?: string | null
  description?: string | null
  clusterId: string | null
  editorialNewsId: string | null
  isExactDuplicate: boolean
  primaryImageMethod?: string | null
}

function fmtDate(value: string | Date | null): string {
  if (!value) return '—'
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('tr-TR')
}

/**
 * Ham Haberler detail drawer.
 * Single close path via `onClose` — parent owns selectedArticle=null.
 * Portaled to document.body so admin shell overflow/z-index cannot trap clicks.
 */
export function RawArticleDrawer({
  article,
  media,
  busy,
  onClose,
  onManual,
  onAiWrite,
}: {
  article: ArticleDetail
  media: MediaRow[]
  busy?: boolean
  onClose: () => void
  /** Telefonda seçilen kategori ve il taslağa taşınır; masaüstünde boş gelir */
  onManual: (place?: Place) => void
  /** Telefon: incelenen haber aynı ekrandan AI'ya verilir; uygun değilse gönderilmez */
  onAiWrite?: () => void
}) {
  const titleId = useId()
  const panelRef = useRef<HTMLElement>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)
  const [mounted, setMounted] = useState(false)
  const [place, setPlace] = useState<Place>(() => ({ categoryId: '', citySlug: article.city ? fuzzyMatchProvinceSlug(article.city) ?? '' : '' }))
  const [placed, setPlaced] = useState(false)

  onCloseRef.current = onClose

  const closeDrawer = useCallback(() => {
    onCloseRef.current()
  }, [])

  const accepted = media.filter((m) => m.status !== 'REJECTED')
  const primary = accepted.find((m) => m.isPrimary) || accepted[0]
  const extras = accepted.filter((m) => m !== primary)
  const sourceUrl = article.canonicalUrl || article.originalUrl
  const published = article.editorialStatus === 'PUBLISHED'

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    const prevPaddingRight = document.body.style.paddingRight
    const scrollbarGap = window.innerWidth - document.documentElement.clientWidth
    document.body.style.overflow = 'hidden'
    if (scrollbarGap > 0) {
      document.body.style.paddingRight = `${scrollbarGap}px`
    }
    closeBtnRef.current?.focus()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        closeDrawer()
      }
    }
    // Capture phase so nested handlers cannot swallow ESC
    window.addEventListener('keydown', onKey, true)
    return () => {
      document.body.style.overflow = prevOverflow
      document.body.style.paddingRight = prevPaddingRight
      window.removeEventListener('keydown', onKey, true)
    }
  }, [closeDrawer, article.id])

  if (!mounted || typeof document === 'undefined') return null

  return createPortal(
    <div className="fixed inset-0 z-modal isolate" role="presentation" data-raw-article-drawer="open">
      {/* Backdrop — only this layer closes on outside click */}
      <button
        type="button"
        className="absolute inset-0 cursor-default bg-black/40"
        aria-label="Kapat"
        data-drawer-backdrop="true"
        onClick={closeDrawer}
      />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-drawer-panel="true"
        className="absolute inset-y-0 right-0 flex h-full w-full max-w-xl flex-col bg-[rgb(var(--color-card))] shadow-2xl max-lg:max-w-none max-lg:bg-[rgb(var(--color-bg))]"
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="relative z-10 flex shrink-0 items-start justify-between gap-3 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4 max-lg:min-h-14 max-lg:items-center max-lg:gap-1 max-lg:p-0 max-lg:pl-1 max-lg:pt-[env(safe-area-inset-top)]">
          <button type="button" onClick={closeDrawer} aria-label="Geri" className="flex h-11 w-11 items-center justify-center lg:hidden"><ArrowLeft className="h-5 w-5" /></button>
          <p className="min-w-0 flex-1 text-[17px] font-semibold lg:hidden">Ham haber kaynak incelemesi</p>
          <h2 id={titleId} className="min-w-0 flex-1 text-lg font-semibold leading-snug max-lg:sr-only">
            {article.title || '(başlıksız)'}
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            className="relative z-20 flex h-10 w-10 shrink-0 max-lg:hidden items-center justify-center rounded-lg text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))]"
            aria-label="Kapat"
            title="Kapat"
            data-drawer-close="true"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              closeDrawer()
            }}
          >
            <X className="h-5 w-5" aria-hidden />
            <span className="sr-only">Kapat</span>
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 lg:hidden">
          {primary?.sourceUrl || article.mainImageUrl ? (
            <figure className="relative overflow-hidden rounded-xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={primary?.sourceUrl || article.mainImageUrl || ''} alt="" className="aspect-video w-full object-cover" />
              <figcaption className="absolute inset-x-0 bottom-0 bg-black/70 px-3 py-1.5 text-[13px] text-white">Kaynak görüntüsü{extras.length ? ` · ${extras.length} ek görsel` : ''}</figcaption>
            </figure>
          ) : null}
          <div>
            <p className="text-[18px] font-semibold leading-snug">{article.title || '(başlıksız)'}</p>
            <p className="mt-1 text-[13px] text-[rgb(var(--color-muted))]">{[article.city, article.district, fmtDate(article.publishedAt || article.fetchedAt)].filter(Boolean).join(' · ')}</p>
          </div>
          <MInfo title="Kaynak ve hak durumu" tone={article.qualityStatus === 'GOOD' ? 'info' : 'warn'}>
            Kaynak: {article.sourceName}. {crawlerStatusLabel(article)}{article.wordCount != null ? `, ${article.wordCount} kelime` : ''}. Görselin yayın hakkı burada doğrulanmaz; kullanmadan önce kontrol et.
          </MInfo>
          <a href={sourceUrl} target="_blank" rel="noreferrer" className={cn(M_CARD, 'flex min-h-[60px] items-center gap-3 px-3 py-2.5')}>
            <ExternalLink aria-hidden className="h-5 w-5 shrink-0 text-[rgb(var(--text-link))]" />
            <span className="min-w-0 flex-1"><span className="block text-[15px] font-medium">Kaynağı aç</span><span className="block text-[13px] text-[rgb(var(--color-muted))]">Orijinal sayfa ve yayın saati</span></span>
            <ChevronRight aria-hidden className="h-4 w-4 text-[rgb(var(--color-muted))]" />
          </a>
          {published ? null : <MobilePlacePick title="Kategori / il" value={place} onChange={(p) => { setPlace(p); setPlaced(true) }} hint="«Kendim düzenle» bu seçimle açılır. «AI ile yaz» kategori ve ili metinden kendisi belirler; onay ekranında değiştirebilirsin." />}
          {article.clusterId ? (
            <Link href={`/admin/crawler/clusters/${article.clusterId}`} className={cn(M_CARD, 'flex min-h-[60px] items-center gap-3 px-3 py-2.5')}>
              <Layers aria-hidden className="h-5 w-5 shrink-0 text-[rgb(var(--text-link))]" />
              <span className="min-w-0 flex-1 text-[15px] font-medium">Aynı olay haberleri</span>
              <ChevronRight aria-hidden className="h-4 w-4 text-[rgb(var(--color-muted))]" />
            </Link>
          ) : null}
          <section className={cn(M_CARD, 'p-3')}>
            <h3 className="text-[15px] font-semibold">Kaynak metni</h3>
            <p className="mt-1 whitespace-pre-wrap text-[15px] leading-relaxed text-[rgb(var(--color-body))] [overflow-wrap:anywhere]">{article.articleBodyText || article.description || 'Kaynak metni alınamadı. Orijinal sayfadan kontrol et.'}</p>
          </section>
          <div className="mobile-touch"><RawTranslateBox key={`m-${article.id}`} articleId={article.id} /></div>
          <p className="text-[13px] text-[rgb(var(--color-muted))]">Durum: {EDITORIAL_STATUS_LABELS[article.editorialStatus as keyof typeof EDITORIAL_STATUS_LABELS] || article.editorialStatus} · bize geldiği saat {fmtDate(article.fetchedAt)}</p>
          {published && article.editorialNewsId ? <Link href={`/admin/news/${article.editorialNewsId}/edit`} className={cn(M_PRIMARY, 'w-full')}>Haberi aç</Link> : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5 max-lg:hidden" data-drawer-content="true">
          {primary?.sourceUrl || article.mainImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={primary?.sourceUrl || article.mainImageUrl || ''}
              alt=""
              className="mb-3 max-h-56 w-full rounded object-cover"
            />
          ) : null}
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
            <dt className="text-[rgb(var(--color-muted))]">Kaynak</dt>
            <dd>{article.sourceName}</dd>
            <dt className="text-[rgb(var(--color-muted))]">Kaynak URL</dt>
            <dd className="truncate">
              <a className="underline" href={sourceUrl} target="_blank" rel="noreferrer">
                {sourceUrl}
              </a>
            </dd>
            <dt className="text-[rgb(var(--color-muted))]">Yayın tarihi</dt>
            <dd>{fmtDate(article.publishedAt)}</dd>
            <dt className="text-[rgb(var(--color-muted))]">Bize geldiği saat</dt>
            <dd>{fmtDate(article.fetchedAt)}</dd>
            <dt className="text-[rgb(var(--color-muted))]">Ülke / şehir</dt>
            <dd>{[article.countryCode, article.city, article.district].filter(Boolean).join(' / ') || '—'}</dd>
            <dt className="text-[rgb(var(--color-muted))]">Kelime</dt>
            <dd>{article.wordCount ?? '—'}</dd>
            <dt className="text-[rgb(var(--color-muted))]">Metin doğruluğu</dt>
            <dd>
              {article.extractionConfidence != null
                ? `${Math.round(article.extractionConfidence * 100)}%`
                : '—'}
            </dd>
            <dt className="text-[rgb(var(--color-muted))]">Metin alma</dt>
            <dd>
              {crawlerStatusLabel(article)} {article.extractionMethod ? `· ${extractionMethodLabel(article.extractionMethod)}` : ''}
            </dd>
            <dt className="text-[rgb(var(--color-muted))]">Durum</dt>
            <dd>
              {EDITORIAL_STATUS_LABELS[article.editorialStatus as keyof typeof EDITORIAL_STATUS_LABELS] ||
                article.editorialStatus}
            </dd>
            <dt className="text-[rgb(var(--color-muted))]">Görsel kaynağı</dt>
            <dd>
              {imageSourceLabel(primary?.imageSource || article.primaryImageMethod)}
              {primary?.imageConfidence != null ? ` · ${Math.round(primary.imageConfidence * 100)}%` : ''}
            </dd>
          </dl>
          {extras.length ? (
            <div className="mt-3">
              <p className="mb-1 text-xs font-semibold uppercase text-[rgb(var(--color-muted))]">Ek görseller</p>
              <div className="flex flex-wrap gap-2">
                {extras.map((m) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={m.sourceUrl}
                    src={m.sourceUrl}
                    alt={m.altText || ''}
                    className="h-16 w-20 rounded object-cover"
                  />
                ))}
              </div>
            </div>
          ) : null}
          <RawTranslateBox key={article.id} articleId={article.id} />
          <p className="mt-3 text-sm">{article.description}</p>
          <p className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap text-sm text-[rgb(var(--color-muted))]">
            {(article.articleBodyText || '').slice(0, 4000)}
            {(article.articleBodyText || '').length > 4000 ? '…' : ''}
          </p>
          <div className="mt-4 flex flex-wrap gap-3 text-sm">
            {published && article.editorialNewsId ? (
              <Link className="underline" href={`/admin/news/${article.editorialNewsId}/edit`}>
                Haberi Aç
              </Link>
            ) : (
              <button type="button" className="underline max-lg:hidden" disabled={busy} onClick={() => onManual()}>
                {busy ? 'Açılıyor…' : 'Kendim yazayım'}
              </button>
            )}
            <a className="underline" href={sourceUrl} target="_blank" rel="noreferrer">
              Kaynağı Aç
            </a>
            {article.clusterId ? (
              <Link className="underline" href={`/admin/crawler/clusters/${article.clusterId}`}>
                Aynı olay haberleri
              </Link>
            ) : null}
          </div>
        </div>
        {published ? null : (
          <div className="flex gap-2 border-t border-[rgb(var(--color-border))] px-4 pt-3 lg:hidden" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
            <button type="button" disabled={busy} onClick={() => onManual(placed ? place : undefined)} className={cn(M_SECONDARY, !onAiWrite && 'flex-1')}>{busy ? 'Açılıyor…' : 'Kendim düzenle'}</button>
            {onAiWrite ? <button type="button" disabled={busy} onClick={onAiWrite} className={cn(M_PRIMARY, 'min-w-0 flex-1')}>AI ile yaz</button> : null}
          </div>
        )}
      </aside>
    </div>,
    document.body
  )
}
