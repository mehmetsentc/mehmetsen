'use client'

/**
 * MOBILE-ADMIN-2 — Ham Haberler on a phone (< 1024 px).
 * Same data and actions as the desktop table, shown as a card list: news-desk tabs, one filter
 * sheet, one main button per card («AI ile yaz» / «İncele»), long-press or «Seç» for bulk
 * actions in a bottom bar.
 * Plain Turkish only — no system codes.
 */
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, ChevronRight, ImageOff, MoreHorizontal, Search, X } from 'lucide-react'
import { useMobileAdmin } from '@/components/admin/mobile/MobileAdminContext'
import { MobileJobCard } from '@/components/admin/mobile/MobileJobCard'
import { MobileNewsTabs } from '@/components/admin/mobile/MobileNewsTabs'
import { MobileRawFilter } from '@/components/admin/mobile/MobileRawFilter'
import { M_PRIMARY, M_SECONDARY, MInfo, MSection, MSheet, MRow } from '@/components/admin/mobile/mobileUi'
import { useMyJobs } from '@/components/admin/mobile/useMyJobs'
import { cn } from '@/lib/utils'
import { EDITORIAL_STATUS_LABELS, crawlerStatusLabel } from '@/services/crawler/editorial/labels'
import { clusterCategoryLabel } from '@/services/crawler/editorial/eventDesk'
import { numberedPages } from '@/services/crawler/editorial/query'
import { isRawArticleAiPublishEligible } from '@/services/crawler/editorial/aiPublishEligibility'
import type { CrawlerEditorialStatus } from '@/services/crawler/types'

export type MobileRawRow = {
  id: string
  sourceId: string
  sourceName: string
  title: string | null
  city: string | null
  publishedAt: string | Date | null
  fetchedAt: string | Date | null
  wordCount: number | null
  mainImageUrl: string | null
  isExactDuplicate: boolean
  qualityStatus: string
  editorialStatus: string
  editorialNewsId: string | null
  canonicalUrl: string | null
  originalUrl: string
  clusterId: string | null
  clusterArticleCount?: number | null
  clusterUniqueSourceCount?: number | null
  clusterCategoryHint?: string | null
  clusterRealAgenda?: boolean
  reviewMeta?: { needsReview?: boolean } | null
}

export type MobileRawQueue = { id: string; label: string; count: number | undefined }

type Sheet = null | 'filter' | 'bulk' | { row: MobileRawRow }

export interface MobileRawArticlesProps {
  rows: MobileRawRow[]
  loading: boolean
  total: number
  page: number
  totalPages: number
  queue: string
  queues: MobileRawQueue[]
  params: { search: string; category: string; city: string; source: string; hasImage: string; when: string; qualityStatus: string }
  categories: Array<{ category: string | null; articleCount: number }>
  cities: Array<{ city: string | null; articleCount: number }>
  sources: Array<{ sourceId: string; sourceName: string; articleCount: number }>
  aiDispatchOff: boolean
  aiDisabled: boolean
  aiHint: string
  busyId: string | null
  busyBulk: boolean
  selectedIds: string[]
  selectedCount: number
  /** Seçim sayfadaki satırlar değil, filtrenin tamamı */
  matchingMode: boolean
  onSelectMatching: () => void
  countFor: (patch: Record<string, string | null>) => Promise<number | null>
  onToggleSelect: (id: string) => void
  onSelectPage: () => void
  onClearSelection: () => void
  setParam: (patch: Record<string, string | null>, resetPage?: boolean) => void
  onClearFilters: () => void
  onPage: (p: number) => void
  onOpen: (row: MobileRawRow) => void
  onAiWrite: (id?: string) => void
  onEdit: (id: string) => void
  onRowOp: (op: 'review' | 'ai_candidate' | 'archive', id: string) => void
  onReject: (id?: string) => void
  onBulk: (op: 'review' | 'ai_candidate' | 'archive') => void
  onDelete: () => void
}

function relTime(v: string | Date | null): string {
  if (!v) return ''
  const t = new Date(v).getTime()
  if (!Number.isFinite(t)) return ''
  const m = Math.max(0, Math.round((Date.now() - t) / 60000))
  if (m < 1) return 'şimdi'
  if (m < 60) return `${m} dk`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} sa`
  return `${Math.round(h / 24)} gün`
}

const WARN = 'text-amber-800 dark:text-[#EDB64F]'
function qualityBadge(row: MobileRawRow): { label: string; tone: string } {
  const l = crawlerStatusLabel(row)
  if (/iyi/i.test(l)) return { label: 'Kaynak tam', tone: '' }
  if (/kısmi/i.test(l)) return { label: 'Metin eksik', tone: WARN }
  if (/kısa/i.test(l)) return { label: 'Metin çok kısa', tone: WARN }
  if (/mükerrer/i.test(l)) return { label: 'Tekrar haber', tone: WARN }
  if (/başarısız|hata/i.test(l)) return { label: 'Metin alınamadı', tone: 'text-red-700 dark:text-red-300' }
  return { label: l, tone: '' }
}

/** Metni tam olmayan haber önce incelenir; AI yazımı ⋯ menüsünde kalır. */
const textReady = (row: MobileRawRow) => !['PARTIAL', 'LOW_CONFIDENCE', 'TOO_SHORT', 'FAILED', 'EXTRACTION_FAILED', 'INCOMPLETE'].includes(row.qualityStatus)

export function MobileRawArticles(p: MobileRawArticlesProps) {
  const [sheet, setSheet] = useState<Sheet>(null)
  const [selecting, setSelecting] = useState(false)
  const pressTimer = useRef<number | null>(null)
  const selectMode = selecting || p.selectedCount > 0

  const { setRawCount } = useMobileAdmin()
  const activeCount = p.queues.find((q) => q.id === 'active')?.count
  const aiCount = p.queues.find((q) => q.id === 'ai_queue')?.count
  useEffect(() => {
    if (activeCount != null) setRawCount(activeCount)
  }, [activeCount, setRawCount])
  const { jobs } = useMyJobs()
  const writing = p.queue === 'ai_queue' ? (jobs ?? []).filter((j) => j.jobId.startsWith('aiwrite_')) : []

  const filterCount = [p.params.category, p.params.city, p.params.source, p.params.hasImage, p.params.when, p.params.qualityStatus].filter(Boolean).length + (p.queue === 'active' || p.queue === 'ai_queue' ? 0 : 1)
  const queueLabel = p.queue === 'active' ? null : p.queues.find((q) => q.id === p.queue)?.label
  /** Uzun basış seçimi açar; parmak kalkınca gelen dokunuş seçimi geri almasın. */
  const justPressed = useRef(false)

  function startPress(id: string) {
    if (pressTimer.current) window.clearTimeout(pressTimer.current)
    pressTimer.current = window.setTimeout(() => {
      setSelecting(true)
      if (!p.selectedIds.includes(id)) p.onToggleSelect(id)
      pressTimer.current = null
      justPressed.current = true
      window.setTimeout(() => { justPressed.current = false }, 700)
    }, 450)
  }
  function cancelPress() {
    if (pressTimer.current) window.clearTimeout(pressTimer.current)
    pressTimer.current = null
  }
  function exitSelect() {
    setSelecting(false)
    p.onClearSelection()
  }

  function tapRow(row: MobileRawRow) {
    if (justPressed.current) {
      justPressed.current = false
      return
    }
    if (selectMode) p.onToggleSelect(row.id)
    else p.onOpen(row)
  }

  const canAi = (row: MobileRawRow) =>
    (p.queue === 'active' || p.queue === 'ai_queue') &&
    isRawArticleAiPublishEligible(row.editorialStatus as CrawlerEditorialStatus)

  const readyCount = p.rows.filter((r) => p.selectedIds.includes(r.id) && canAi(r)).length

  return (
    <div className={cn('flex flex-col gap-3 lg:hidden', selectMode && 'pb-32')} data-testid="raw-articles-mobile">
      <MobileNewsTabs active={p.queue === 'ai_queue' ? 'ai' : 'raw'} aiCount={aiCount} />

      <form
        role="search"
        className="flex items-center gap-2 rounded-[10px] border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 focus-within:border-[rgb(var(--text-link))]"
        onSubmit={(e) => {
          e.preventDefault()
          const v = String(new FormData(e.currentTarget).get('search') || '').trim()
          p.setParam({ search: v || null }, true)
        }}
      >
        <Search className="h-5 w-5 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden />
        <input
          key={p.params.search}
          name="search"
          aria-label="Ham haberlerde ara"
          defaultValue={p.params.search}
          placeholder="Başlık veya kaynak ara"
          enterKeyHint="search"
          className="min-w-0 flex-1 bg-transparent py-2.5 text-base outline-none placeholder:text-[rgb(var(--color-muted))]"
        />
        {p.params.search ? (
          <button type="button" aria-label="Aramayı temizle" className="-mr-2 flex h-11 w-9 items-center justify-center" onClick={() => p.setParam({ search: null }, true)}>
            <X className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
      </form>

      <div className="-my-1 flex min-h-11 items-center justify-between gap-2 text-[14px]">
        <span className="min-w-0 truncate font-semibold text-[rgb(var(--color-text))]" role="status">
          {p.loading ? 'Güncelleniyor…' : `${p.total.toLocaleString('tr-TR')} haber`}
          {queueLabel && p.queue !== 'ai_queue' ? <span className="font-normal text-[rgb(var(--color-muted))]"> · {queueLabel}</span> : null}
        </span>
        <span className="flex shrink-0 text-[rgb(var(--text-link))]">
          <button type="button" className="min-h-11 px-2 font-medium" onClick={() => setSheet('filter')}>
            Filtre{filterCount ? ` (${filterCount})` : ''}
          </button>
          <button type="button" className="-mr-2 min-h-11 px-2 font-medium" onClick={() => (selectMode ? exitSelect() : setSelecting(true))}>
            {selectMode ? 'Vazgeç' : 'Seç'}
          </button>
        </span>
      </div>

      {selectMode ? (
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex min-h-11 flex-1 items-center gap-3 text-[15px]">
            <input type="checkbox" checked={p.rows.length > 0 && p.rows.every((r) => p.selectedIds.includes(r.id))} onChange={(e) => (e.target.checked ? p.onSelectPage() : p.onClearSelection())} />
            Bu sayfadakileri seç
          </label>
          {p.total > p.rows.length ? (
            <button type="button" aria-pressed={p.matchingMode} className={cn(M_SECONDARY, 'min-h-11 text-[14px]')} onClick={p.onSelectMatching}>Filtredeki tümü ({p.total.toLocaleString('tr-TR')})</button>
          ) : null}
        </div>
      ) : null}

      {p.queue === 'ai_queue' ? (
        <>
          {writing.some((j) => j.status === 'running') ? <MInfo title="Haberler hazırlanıyor">Manuel isteğin alındı. Sayfadan ayrılabilirsin.</MInfo> : null}
          {writing.filter((j) => j.status !== 'done').map((j) => <MobileJobCard key={j.jobId} job={j} />)}
          {writing.some((j) => j.status === 'done') ? <MSection title="Tamamlanan"><div className="space-y-2">{writing.filter((j) => j.status === 'done').map((j) => <MobileJobCard key={j.jobId} job={j} />)}</div></MSection> : null}
          <MRow href="/admin/news?filter=pending" icon={CheckCircle2} tone="ok" title="Onaya geçen haberler" desc="Onay masasında incele" />
          <Link href="/admin/gorev-merkezi?sekme=uretim" className={M_SECONDARY}>İş ayrıntıları</Link>
          {p.rows.length ? <h2 className="mt-2 text-[17px] font-semibold">AI sırasındaki haberler</h2> : null}
        </>
      ) : null}
      {p.queue === 'active' && p.aiDispatchOff && !selectMode ? (
        <p className="text-[13px] leading-snug text-[rgb(var(--color-muted))]">Otomatik yazım kapalı. «AI ile yaz» dediğin haber yazılır ve Onay sekmesine düşer.</p>
      ) : null}

      {/* list — tablet (dikey) iki sütun */}
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
        {p.loading && !p.rows.length
          ? Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex animate-pulse gap-3 rounded-2xl border border-[rgb(var(--color-border))] p-3">
                <div className="h-16 w-20 rounded-xl bg-[rgb(var(--color-surface))]" />
                <div className="flex flex-1 flex-col gap-2">
                  <div className="h-3.5 w-11/12 rounded bg-[rgb(var(--color-surface))]" />
                  <div className="h-3.5 w-8/12 rounded bg-[rgb(var(--color-surface))]" />
                  <div className="h-3 w-5/12 rounded bg-[rgb(var(--color-surface))]" />
                </div>
              </div>
            ))
          : null}
        {!p.loading && !p.rows.length ? (
          <p className="rounded-2xl border border-dashed border-[rgb(var(--color-border))] px-4 py-8 text-center text-sm text-[rgb(var(--color-muted))]">
            {p.queue === 'ai_queue' ? 'Şu an yazılan haber yok. Ham sekmesinden haber seçip AI ile yazdırabilirsin.' : 'Bu filtrede haber yok.'}
          </p>
        ) : null}
        {p.rows.map((row) => {
          const q = qualityBadge(row)
          const selected = p.selectedIds.includes(row.id)
          const same = (row.clusterUniqueSourceCount || 0) >= 2
          const cat = clusterCategoryLabel(row.clusterCategoryHint)
          const status = row.editorialStatus !== 'NEW' ? EDITORIAL_STATUS_LABELS[row.editorialStatus as keyof typeof EDITORIAL_STATUS_LABELS] : null
          return (
            <article
              key={row.id}
              className={cn(
                'flex gap-3 rounded-xl border bg-[rgb(var(--color-card))] p-3',
                selected ? 'border-[rgb(var(--color-brand))] ring-1 ring-[rgb(var(--color-brand))]' : 'border-[rgb(var(--color-border))]'
              )}
              onPointerDown={() => startPress(row.id)}
              onPointerUp={cancelPress}
              onPointerLeave={cancelPress}
              onPointerCancel={cancelPress}
              onContextMenu={(e) => e.preventDefault()}
            >
              {selectMode ? (
                <input
                  type="checkbox"
                  aria-label="Seç"
                  checked={selected}
                  onChange={() => p.onToggleSelect(row.id)}
                  className="mt-1 h-6 w-6 shrink-0 accent-[rgb(var(--color-brand))]"
                />
              ) : null}
              <button
                type="button"
                className={cn('shrink-0 self-start', selectMode && 'hidden')}
                onClick={() => tapRow(row)}
                aria-label="Haberi görüntüle"
              >
                {row.mainImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={row.mainImageUrl} alt="" loading="lazy" className="h-16 w-20 rounded-xl object-cover" />
                ) : (
                  <span className="flex h-16 w-20 items-center justify-center rounded-xl bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))]">
                    <ImageOff className="h-5 w-5" aria-hidden />
                  </span>
                )}
              </button>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <button
                  type="button"
                  className="line-clamp-3 text-left text-[15px] font-semibold leading-snug"
                  onClick={() => tapRow(row)}
                >
                  {row.title || '(başlıksız)'}
                </button>
                <p className="text-[13px] leading-snug text-[rgb(var(--color-muted))]">
                  {[row.sourceName, row.city, cat, relTime(row.publishedAt || row.fetchedAt)].filter(Boolean).join(' · ')}
                  {' · '}<span className={q.tone}>{q.label}</span>
                  {same ? <> · <span>{row.clusterUniqueSourceCount} kaynakta aynı olay</span></> : null}
                  {status ? <> · <span className="text-[rgb(var(--text-link))]">{status}</span></> : null}
                </p>
                {!selectMode ? (
                  <div className="mt-0.5 flex items-center gap-2">
                    {row.editorialStatus === 'PUBLISHED' && row.editorialNewsId ? (
                      <Link href={`/admin/news/${row.editorialNewsId}/edit`} className="inline-flex h-11 items-center whitespace-nowrap rounded-[10px] bg-emerald-600 px-4 text-[14px] font-semibold text-white">
                        Yayında · Aç
                      </Link>
                    ) : canAi(row) && textReady(row) ? (
                      <button
                        type="button"
                        disabled={p.aiDisabled || p.busyBulk}
                        title={p.aiHint}
                        onClick={() => p.onAiWrite(row.id)}
                        className="inline-flex h-11 items-center whitespace-nowrap rounded-[10px] bg-[rgb(var(--color-brand))] px-4 text-[14px] font-semibold text-white disabled:opacity-50"
                      >
                        AI ile yaz
                      </button>
                    ) : (
                      <button type="button" onClick={() => p.onOpen(row)} className="inline-flex h-11 items-center whitespace-nowrap rounded-[10px] bg-[rgb(var(--color-brand))] px-4 text-[14px] font-semibold text-white">
                        İncele
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Diğer işlemler"
                      className="ml-auto flex h-11 w-11 items-center justify-center rounded-[10px]"
                      onClick={() => setSheet({ row })}
                    >
                      <MoreHorizontal className="h-5 w-5" />
                    </button>
                  </div>
                ) : null}
              </div>
            </article>
          )
        })}
      </div>

      {/* pages */}
      {p.totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-center gap-1 text-sm">
          <button type="button" disabled={p.page <= 1} className="min-h-11 rounded-[10px] px-3 disabled:opacity-40" onClick={() => p.onPage(p.page - 1)}>
            Önceki
          </button>
          {numberedPages(p.page, p.totalPages).map((it, i) =>
            it === 'ellipsis' ? (
              <span key={`e${i}`} className="px-1">…</span>
            ) : (
              <button
                key={it}
                type="button"
                onClick={() => p.onPage(it)}
                className={cn('min-h-11 min-w-11 rounded-[10px] px-2', it === p.page && 'bg-[rgb(var(--color-brand))] text-white')}
              >
                {it}
              </button>
            )
          )}
          <button type="button" disabled={p.page >= p.totalPages} className="min-h-11 rounded-[10px] px-3 disabled:opacity-40" onClick={() => p.onPage(p.page + 1)}>
            Sonraki
          </button>
        </div>
      ) : null}

      {selectMode ? (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] z-[39] border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-4 py-3 lg:hidden">
          <div className="mx-auto max-w-2xl">
            <p role="status" className="mb-2 text-[14px] font-medium text-[rgb(var(--text-link))]">
              {p.matchingMode
                ? `Filtredeki ${p.selectedCount.toLocaleString('tr-TR')} haberin tümü seçili. Uygun olmayanlar atlanır.`
                : `${p.selectedCount} seçili${p.selectedCount ? ` · ${readyCount} tanesi AI ile yazılabilir` : ''}`}
            </p>
            <div className="flex gap-2">
              {p.queue === 'active' ? (
                <button type="button" disabled={!p.selectedCount || (!p.matchingMode && !readyCount) || p.aiDisabled || p.busyBulk} title={p.aiHint} className={cn(M_PRIMARY, 'min-w-0 flex-1')} onClick={() => p.onAiWrite()}>
                  {p.matchingMode ? 'Seçilenleri AI ile yaz' : readyCount ? `${readyCount} haberi AI ile hazırla` : 'AI ile yaz'}
                </button>
              ) : null}
              <button type="button" disabled={!p.selectedCount || p.busyBulk} className={cn(M_SECONDARY, p.queue !== 'active' && 'flex-1')} onClick={() => setSheet('bulk')}>
                Diğer işlemler
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {sheet === 'filter' ? <MobileRawFilter p={p} countFor={p.countFor} onClose={() => setSheet(null)} /> : null}
      {sheet === 'bulk' ? (
        <MSheet title={`${p.selectedCount.toLocaleString('tr-TR')} seçili haber`} onClose={() => setSheet(null)}>
          <div className="flex flex-col divide-y divide-[rgb(var(--color-border))] text-[15px]">
            {[
              { label: 'İncelemeye al', run: () => p.onBulk('review') },
              { label: 'Arşivle', run: () => p.onBulk('archive') },
              { label: 'Reddet', run: () => p.onReject() },
              { label: 'Sil', run: p.onDelete, danger: true },
            ].map((a) => (
              <button key={a.label} type="button" className={cn('min-h-12 text-left', a.danger && 'text-red-700 dark:text-red-300')} onClick={() => { setSheet(null); a.run() }}>
                {a.label}
              </button>
            ))}
          </div>
        </MSheet>
      ) : null}
      {sheet && typeof sheet === 'object' ? (
        <MSheet title={sheet.row.title || 'Haber'} onClose={() => setSheet(null)}>
          <div className="flex flex-col divide-y divide-[rgb(var(--color-border))] text-[15px]">
            {[
              { label: 'Haberi görüntüle', run: () => p.onOpen(sheet.row) },
              ...(canAi(sheet.row) ? [{ label: 'AI ile yaz', run: () => p.onAiWrite(sheet.row.id) }] : []),
              ...(sheet.row.editorialStatus !== 'PUBLISHED' ? [{ label: 'Kendim yazayım (editörde aç)', run: () => p.onEdit(sheet.row.id) }] : []),
              { label: 'İncelemeye al', run: () => p.onRowOp('review', sheet.row.id) },
              { label: 'AI için işaretle (yazdırmaz)', run: () => p.onRowOp('ai_candidate', sheet.row.id) },
              ...(sheet.row.clusterId ? [{ label: 'Aynı olay haberleri', href: `/admin/crawler/clusters/${sheet.row.clusterId}` }] : []),
              { label: 'Kaynak sitede aç', href: sheet.row.canonicalUrl || sheet.row.originalUrl, external: true },
              { label: 'Arşivle', run: () => p.onRowOp('archive', sheet.row.id) },
              { label: 'Reddet', run: () => p.onReject(sheet.row.id), danger: true },
            ].map((a) =>
              'href' in a && a.href ? (
                <a
                  key={a.label}
                  href={a.href}
                  target={'external' in a && a.external ? '_blank' : undefined}
                  rel="noreferrer"
                  className="flex min-h-12 items-center justify-between"
                >
                  {a.label}
                  <ChevronRight className="h-4 w-4 text-[rgb(var(--color-muted))]" aria-hidden />
                </a>
              ) : (
                <button
                  key={a.label}
                  type="button"
                  className={cn('flex items-center justify-between min-h-12 text-left', 'danger' in a && a.danger && 'text-red-600')}
                  onClick={() => {
                    setSheet(null)
                    ;(a as { run: () => void }).run()
                  }}
                >
                  {a.label}
                  <ChevronRight className="h-4 w-4 text-[rgb(var(--color-muted))]" aria-hidden />
                </button>
              )
            )}
          </div>
        </MSheet>
      ) : null}
    </div>
  )
}
