'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import toast from 'react-hot-toast'
import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { CrawlerSubnav } from '@/components/admin/crawler/CrawlerSubnav'
import { BulkToolbar } from '@/components/admin/crawler/BulkToolbar'
import { CrawlerConfirmModal } from '@/components/admin/crawler/CrawlerConfirmModal'
import { RejectReasonModal } from '@/components/admin/crawler/RejectReasonModal'
import { RowOverflowMenu } from '@/components/admin/crawler/RowOverflowMenu'
import { notifyCrawlerBulk } from '@/components/admin/crawler/notifyBulk'
import { isRawArticleAiPublishEligible } from '@/services/crawler/editorial/aiPublishEligibility'
import { auth } from '@/lib/firebase/auth'
import { EDITORIAL_STATUS_LABELS, crawlerStatusLabel } from '@/services/crawler/editorial/labels'
import { numberedPages, nextSortState, RAW_ARTICLE_PAGE_SIZES } from '@/services/crawler/editorial/query'
import { RawArticleDrawer } from '@/components/admin/crawler/RawArticleDrawer'
import { ADMIN_FIELD, AdminSubTabs } from '@/components/admin/ui/AdminTabs'
import { cn } from '@/lib/utils'
import { AiPublishConfirmModal } from '@/components/admin/crawler/AiPublishConfirmModal'
import { notifyAiPublishResult } from '@/components/admin/crawler/notifyAiPublish'
import type { AiPublishBatchResult } from '@/services/crawler/editorial/aiPublish'
import { ReviewClassificationDrawer } from '@/components/admin/crawler/ReviewClassificationDrawer'
import type { RawArticleReviewMeta } from '@/services/crawler/editorial/reviewMeta'
import {
  clearSelection,
  pageSelectionHint,
  reconcileSelection,
  selectAllMatching,
  selectCurrentPage,
  selectedCount,
  selectionFilterKey,
  toggleRow,
  type BulkSelectionState,
} from '@/services/crawler/editorial/selection'
import type { BulkResult } from '@/services/crawler/editorial/bulk'
import type { CrawlerEditorialStatus, CrawlerRejectionReason } from '@/services/crawler/types'
import { loadAdminJson } from '@/lib/adminApiError'
import { parseApiResponse } from '@/lib/parseApiResponse'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { clusterCategoryLabel, realAgendaBadgeLabel, sameEventBadgeLabel } from '@/services/crawler/editorial/eventDesk'
import { aiSkipReasonLabel } from '@/services/crawler/editorial/labels'
import { MobileRawArticles } from '@/components/admin/crawler/MobileRawArticles'
import { useIsMobileAdminViewport } from '@/hooks/useIsMobileAdminViewport'

async function authHeaders(): Promise<Record<string, string>> {
  const token = (await auth.currentUser?.getIdToken()) ?? ''
  return token ? { Authorization: `Bearer ${token}` } : {}
}

function fmt(n: number | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—'
  return Math.round(n).toLocaleString('tr-TR')
}

interface ArticleRow {
  id: string
  sourceId: string
  sourceName: string
  title: string | null
  countryCode: string | null
  city: string | null
  publishedAt: string | Date | null
  fetchedAt: string | Date | null
  wordCount: number | null
  extractionConfidence: number | null
  canonicalUrl: string | null
  originalUrl: string
  mainImageUrl: string | null
  isExactDuplicate: boolean
  qualityStatus: string
  editorialStatus: CrawlerEditorialStatus
  editorialNewsId: string | null
  aiSkipReason?: string | null
  clusterId: string | null
  clusterArticleCount?: number | null
  clusterUniqueSourceCount?: number | null
  clusterCategoryHint?: string | null
  clusterRealAgenda?: boolean
  articleBodyText?: string | null
  description?: string | null
  imageCandidateCount?: number | null
  imageRejectedCount?: number | null
  reviewMeta?: RawArticleReviewMeta | null
}

interface ListResponse {
  articles?: ArticleRow[]
  groups?: Array<{
    sourceId: string
    sourceName: string
    articleCount: number
    articles: ArticleRow[]
  }>
  total?: number
  page?: number
  pageSize?: number
  totalPages?: number
  summary?: {
    total: number
    sourceCount: number
    lastHour: number
    withImage: number
    withoutImage: number
    duplicates: number
  }
  sources?: Array<{ sourceId: string; sourceName: string; articleCount: number }>
  cities?: Array<{ city: string | null; articleCount: number }>
  categories?: Array<{ category: string | null; articleCount: number }>
  queueCounts?: {
    active: number
    published: number
    review: number
    rejected: number
    archived: number
    aiQueue: number
    hiddenDuplicates?: number
  }
  error?: string
}

/** Sakin tablo dili: tek vurgu rengi (marka), durumlar yumuşak rozet. */
const MUTED_LINK = 'text-[rgb(var(--color-muted))] transition-colors hover:text-[rgb(var(--color-text))]'
const BADGE = 'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium'

function qualityTone(row: { isExactDuplicate: boolean; qualityStatus: string }): string {
  if (row.isExactDuplicate) return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
  if (row.qualityStatus === 'GOOD') return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
  if (row.qualityStatus === 'PARTIAL' || row.qualityStatus === 'LOW_CONFIDENCE' || row.qualityStatus === 'TOO_SHORT')
    return 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
  if (row.qualityStatus === 'FAILED' || row.qualityStatus === 'EXTRACTION_FAILED') return 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
  return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
}

function editorialTone(status: string): string {
  if (status === 'PUBLISHED') return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
  if (status === 'NEW') return 'bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300'
  if (status === 'REJECTED' || status === 'DELETED') return 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
  if (status === 'AI_QUEUED' || status === 'AI_PROCESSING' || status === 'AI_CANDIDATE') return 'bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300'
  return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
}

function confidenceTone(c: number): string {
  if (c >= 0.85) return 'text-emerald-700 dark:text-emerald-400'
  if (c >= 0.7) return 'text-amber-700 dark:text-amber-400'
  return 'text-red-600 dark:text-red-400'
}

function qsFrom(params: URLSearchParams): string {
  const q = new URLSearchParams()
  params.forEach((v, k) => {
    if (v) q.set(k, v)
  })
  return q.toString()
}

function Pager({
  page,
  totalPages,
  onPage,
}: {
  page: number
  totalPages: number
  onPage: (p: number) => void
}) {
  const items = numberedPages(page, totalPages)
  return (
    <div className="flex flex-wrap items-center gap-1 text-sm">
      <button type="button" disabled={page <= 1} className="rounded-lg px-2 py-1 disabled:opacity-40" onClick={() => onPage(page - 1)}>
        Önceki
      </button>
      {items.map((item, i) =>
        item === 'ellipsis' ? (
          <span key={`e-${i}`} className="px-1">
            …
          </span>
        ) : (
          <button
            key={item}
            type="button"
            onClick={() => onPage(item)}
            className={`min-w-7 rounded-md px-2 py-1 ${item === page ? 'bg-slate-500/15 font-semibold text-[rgb(var(--color-text))]' : 'text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]'}`}
          >
            {item}
          </button>
        )
      )}
      <button
        type="button"
        disabled={page >= totalPages}
        className="rounded-lg px-2 py-1 disabled:opacity-40"
        onClick={() => onPage(page + 1)}
      >
        Sonraki
      </button>
    </div>
  )
}

/**
 * HAM HABERLER paneli. Ayrı sayfada (/admin/crawler/raw-articles, mobil) ya da Haberler sayfasında
 * «Ham Haberler» sekmesi olarak (embedded) çalışır; sekmede adres /admin/news?filter=raw kalır.
 */
export function RawArticlesPanel({ embedded = false }: { embedded?: boolean } = {}) {
  const basePath = embedded ? '/admin/news' : '/admin/crawler/raw-articles'
  const baseQs = embedded ? 'filter=raw' : ''
  const Shell = embedded ? EmbeddedShell : AdminOsPageShell
  const router = useRouter()
  const searchParams = useSearchParams()
  const { can, isSuperAdmin, loading: authLoading } = useCmsAuth()
  const isMobile = useIsMobileAdminViewport()
  const [data, setData] = useState<ListResponse | null>(null)
  const [loadingList, setLoadingList] = useState(true)
  const [moreFilters, setMoreFilters] = useState(false)
  const [detail, setDetail] = useState<ArticleRow | null>(null)
  const [detailMedia, setDetailMedia] = useState<
    Array<{
      sourceUrl: string
      status: string
      isPrimary?: boolean
      discoveryMethod?: string
      imageSource?: string | null
      imageConfidence?: number | null
      altText?: string | null
    }>
  >([])
  const [mediaSummary, setMediaSummary] = useState<{
    mediaCount: number
    primaryUrl: string | null
    duplicateCount: number
    rejectedCount: number
  } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [busyBulk, setBusyBulk] = useState(false)
  const [selection, setSelection] = useState<BulkSelectionState>(clearSelection(''))
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmAiPublish, setConfirmAiPublish] = useState(false)
  const [singleAiPublishId, setSingleAiPublishId] = useState<string | null>(null)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [confirmMatch, setConfirmMatch] = useState(false)
  const [reviewTarget, setReviewTarget] = useState<ArticleRow | null>(null)

  const queryString = useMemo(() => {
    const p = new URLSearchParams(searchParams.toString())
    if (!p.get('page')) p.set('page', '1')
    if (!p.get('pageSize')) p.set('pageSize', '25')
    return qsFrom(p)
  }, [searchParams])

  const setParam = useCallback(
    (patch: Record<string, string | null>, resetPage = false) => {
      const p = new URLSearchParams(searchParams.toString())
      for (const [k, v] of Object.entries(patch)) {
        if (!v) p.delete(k)
        else p.set(k, v)
      }
      if (resetPage) p.set('page', '1')
      if (embedded) p.set('filter', 'raw')
      router.replace(`${basePath}?${qsFrom(p)}`)
    },
    [router, searchParams]
  )

  /** Canonical close — selected=null, media cleared. No URL mutation / no AI. */
  const closeDrawer = useCallback(() => {
    setDetail(null)
    setDetailMedia([])
    setMediaSummary(null)
  }, [])

  const openDrawer = useCallback((row: ArticleRow) => {
    setDetailMedia([])
    setMediaSummary(null)
    setDetail(row)
  }, [])

  const load = useCallback(async () => {
    setError(null)
    setLoadingList(true)
    const result = await loadAdminJson<ListResponse>(`/api/admin/crawler/articles?${queryString}`, {
      headers: await authHeaders(),
    })
    setLoadingList(false)
    if (!result.ok) {
      setError(result.error)
      setData(null)
      return
    }
    setData(result.data)
  }, [queryString])

  useEffect(() => {
    void load()
  }, [load])

  /** Telefon filtresi: seçimler uygulanmadan önce eşleşen haber sayısı (tek satırlık okuma). */
  const countFor = useCallback(
    async (patch: Record<string, string | null>): Promise<number | null> => {
      const p = new URLSearchParams(searchParams.toString())
      for (const [k, v] of Object.entries(patch)) {
        if (v) p.set(k, v)
        else p.delete(k)
      }
      p.set('page', '1')
      p.set('pageSize', '1')
      const r = await loadAdminJson<ListResponse>(`/api/admin/crawler/articles?${qsFrom(p)}`, { headers: await authHeaders() })
      return r.ok ? (r.data.total ?? null) : null
    },
    [searchParams]
  )

  // arka plan AI yazımı bitince listeyi tazele (durumlar «yazıldı» olur)
  useEffect(() => {
    const onDone = (e: Event) => {
      const id = (e as CustomEvent<{ jobId?: string }>).detail?.jobId ?? ''
      if (id.startsWith('aiwrite_')) void load()
    }
    window.addEventListener('nahaber:job-finished', onDone)
    return () => window.removeEventListener('nahaber:job-finished', onDone)
  }, [load])

  const filterKey = useMemo(
    () =>
      selectionFilterKey({
        search: searchParams.get('search'),
        source: searchParams.get('source'),
        country: searchParams.get('country'),
        city: searchParams.get('city'),
        category: searchParams.get('category'),
        status: searchParams.get('status'),
        qualityStatus: searchParams.get('qualityStatus'),
        hasImage: searchParams.get('hasImage'),
        editorialStatus: searchParams.get('editorialStatus'),
        dateFrom: searchParams.get('dateFrom'),
        dateTo: searchParams.get('dateTo'),
        view: searchParams.get('view'),
        queue: searchParams.get('queue'),
        sort: searchParams.get('sort'),
        order: searchParams.get('order'),
      }),
    [searchParams]
  )

  useEffect(() => {
    setSelection((prev) => reconcileSelection(prev, filterKey))
  }, [filterKey])

  // Detail fetch keyed by article id only — abort on close/switch so stale
  // responses cannot reopen the drawer after closeDrawer().
  const detailId = detail?.id ?? null
  useEffect(() => {
    if (!detailId) {
      setMediaSummary(null)
      return
    }
    const ac = new AbortController()
    void (async () => {
      try {
        const res = await fetch(`/api/admin/crawler/articles?id=${encodeURIComponent(detailId)}`, {
          headers: await authHeaders(),
          signal: ac.signal,
        })
        if (ac.signal.aborted) return
        const body = await res.json()
        if (ac.signal.aborted) return
        if (body.article) {
          setDetail((prev) => {
            if (!prev || prev.id !== detailId) return prev
            return { ...prev, ...body.article }
          })
        }
        if (body.mediaSummary) setMediaSummary(body.mediaSummary)
        if (Array.isArray(body.media)) setDetailMedia(body.media)
      } catch (err) {
        if (ac.signal.aborted) return
        if (err instanceof DOMException && err.name === 'AbortError') return
      }
    })()
    return () => {
      ac.abort()
    }
  }, [detailId])

  /** Onay penceresi başına tek istek kimliği: yeniden gönderilirse sunucu aynı işi döner. */
  const aiRequest = useRef<string | null>(null)
  const aiSending = useRef(false)

  function activeFilter() {
    return {
      search: searchParams.get('search'),
      source: searchParams.get('source'),
      country: searchParams.get('country'),
      city: searchParams.get('city'),
      category: searchParams.get('category'),
      status: searchParams.get('status'),
      qualityStatus: searchParams.get('qualityStatus'),
      hasImage: searchParams.get('hasImage'),
      editorialStatus: searchParams.get('editorialStatus'),
      dateFrom: searchParams.get('dateFrom'),
      dateTo: searchParams.get('dateTo'),
      sort: searchParams.get('sort') || 'newest',
      order: searchParams.get('order'),
      queue: searchParams.get('queue') || 'active',
    }
  }

  function closeAiPublishConfirm() {
    setConfirmAiPublish(false)
    setSingleAiPublishId(null)
  }

  function openAiPublishConfirm(singleId?: string) {
    if (aiPublishDisabled) return
    aiRequest.current = crypto.randomUUID()
    setSingleAiPublishId(singleId ?? null)
    setConfirmAiPublish(true)
  }

  async function runAiEnqueue() {
    if (busyBulk || aiSending.current) return
    aiSending.current = true // çift dokunma: durum yeniden çizilmeden ikinci istek çıkmasın
    const singleId = singleAiPublishId
    setBusyBulk(true)
    try {
      // ARKA PLAN: sunucu işi başlatıp hemen döner; pencere kapanır, her haber hazır oldukça
      // sağ alttaki Üretimler paneli bildirir (sayfadan ayrılabilirsiniz).
      const res = await fetch('/api/admin/crawler/articles/ai-publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
        body: JSON.stringify({
          matchFilter: !singleId && selection.mode === 'matching',
          ids: singleId ? [singleId] : selection.mode === 'matching' ? [] : selection.ids,
          filter: activeFilter(),
          background: true,
          requestId: aiRequest.current,
        }),
      })
      const body = await parseApiResponse<
        AiPublishBatchResult & { error?: string; job?: { jobId: string }; queued?: number; blocked?: AiPublishBatchResult['results'] }
      >(res)
      if (!res.ok) throw new Error(body.error || 'AI yazımı başlatılamadı')
      if (body.job?.jobId) {
        window.dispatchEvent(new CustomEvent('nahaber:job-started', { detail: { jobId: body.job.jobId } }))
        toast.success(`${body.queued ?? 0} haber arka planda yazılıyor — hazır oldukça bildirim gelecek`, { duration: 5000 })
        const skipped = (body.blocked ?? []).filter((r) => !r.error?.startsWith('Aynı haber'))
        if (skipped.length) toast(`${skipped.length} haber atlandı: ${[...new Set(skipped.map((r) => r.error))].join(', ')}`, { duration: 7000 })
        if (body.blocked?.length) offerSameStoryOverride({ ...body, results: body.blocked })
      } else {
        // seçimin hepsi atlandıysa sunucu iş açmadan sonucu döner
        notifyAiPublishResult(body)
        offerSameStoryOverride(body)
      }
      if (!singleId) setSelection(clearSelection(filterKey))
      void load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Kuyruğa eklenemedi')
    } finally {
      aiSending.current = false
      setBusyBulk(false)
      closeAiPublishConfirm()
    }
  }

  /** Aynı haber yüzünden atlananlar için «Yine de onayla» (bilinçli ikinci yayın). */
  function offerSameStoryOverride(result: AiPublishBatchResult) {
    const same = result.results.filter((r) => r.error?.startsWith('Aynı haber'))
    if (!same.length) return
    toast(
      (t) => (
        <span className="flex flex-col gap-2 text-sm">
          <span>
            <b>{same.length}</b> haber atlandı: aynı olay zaten yayında ya da seçimde iki kez var.
          </span>
          <button
            type="button"
            className="self-start rounded-md bg-[rgb(var(--color-brand))] px-2.5 py-1 text-xs font-semibold text-white"
            onClick={() => {
              toast.dismiss(t.id)
              void forceSameStory(same.map((r) => r.rawArticleId))
            }}
          >
            Yine de onayla ({same.length})
          </button>
        </span>
      ),
      { duration: 12000, icon: '🔁' }
    )
  }

  async function forceSameStory(ids: string[]) {
    try {
      const res = await fetch('/api/admin/crawler/articles/ai-publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
        body: JSON.stringify({ ids, allowSameStory: true, background: true }),
      })
      const body = await parseApiResponse<AiPublishBatchResult & { error?: string; job?: { jobId: string }; queued?: number }>(res)
      if (!res.ok) throw new Error(body.error || 'AI yazımı başlatılamadı')
      if (body.job?.jobId) {
        window.dispatchEvent(new CustomEvent('nahaber:job-started', { detail: { jobId: body.job.jobId } }))
        toast.success(`${body.queued ?? ids.length} haber arka planda yazılıyor`, { duration: 5000 })
      } else notifyAiPublishResult(body)
      void load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Kuyruğa eklenemedi')
    }
  }

  async function runBulk(
    op: string,
    extra?: { reason?: CrawlerRejectionReason; note?: string; ids?: string[] }
  ) {
    if (busyBulk) return
    setBusyBulk(true)
    try {
      const explicit = extra?.ids
      const res = await fetch('/api/admin/crawler/articles/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
        body: JSON.stringify({
          op,
          matchFilter: !explicit && selection.mode === 'matching',
          ids: explicit || (selection.mode === 'matching' ? [] : selection.ids),
          filter: activeFilter(),
          reason: extra?.reason,
          note: extra?.note,
        }),
      })
      const body = (await res.json()) as BulkResult & { error?: string }
      if (!res.ok) throw new Error(body.error || 'İşlem başarısız')
      const labels: Record<string, string> = {
        review: `${body.affected} haber incelemeye alındı.`,
        ai_candidate: `${body.affected} haber AI için işaretlendi.`,
        reject: `${body.affected} haber reddedildi.`,
        archive: `${body.affected} haber arşivlendi.`,
        delete: `${body.affected} haber silindi.`,
      }
      notifyCrawlerBulk(body, labels[op] || 'İşlem tamam')
      setSelection(clearSelection(filterKey))
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'İşlem başarısız')
    } finally {
      setBusyBulk(false)
      setConfirmDelete(false)
      setRejectOpen(false)
    }
  }

  async function openManual(id: string, place?: { categoryId: string; citySlug: string }) {
    if (busyId) return
    setBusyId(id)
    try {
      const res = await fetch('/api/admin/crawler/editorial/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
        body: JSON.stringify({ rawArticleId: id }),
      })
      const body = (await res.json()) as { error?: string; editPath?: string; publicPath?: string; published?: boolean }
      if (!res.ok) throw new Error(body.error || 'Açılamadı')
      // Telefonda seçilen kategori ve il editörde hazır gelir; kaydetmeden habere yazılmaz
      const q = new URLSearchParams(place ? { ...(place.categoryId ? { kategori: place.categoryId } : {}), il: place.citySlug } : {}).toString()
      if (body.editPath) router.push(q && !body.published ? `${body.editPath}?${q}` : body.editPath)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Açılamadı')
    } finally {
      setBusyId(null)
    }
  }

  const page = data?.page || Number(searchParams.get('page') || '1')
  const pageSize = data?.pageSize || Number(searchParams.get('pageSize') || '25')
  const total = data?.total || 0
  const totalPages = data?.totalPages || 1
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1
  const end = Math.min(page * pageSize, total)
  const rows = data?.articles || []
  const visibleIds = rows.map((r) => r.id)
  const count = selectedCount(selection, pageSize)
  const hint = pageSelectionHint(selection, pageSize)
  const queue = searchParams.get('queue') || 'active'
  const canAiPublish = can('news:publish') || isSuperAdmin
  const waitingAi = data?.queueCounts?.aiQueue ?? 0
  const aiPublishDisabled = authLoading || !canAiPublish
  const aiPublishHint = authLoading
    ? 'Yetki yükleniyor…'
    : !canAiPublish
      ? 'Bu işlem için yayın yetkisi gerekli'
      : 'Seçili haberleri AI yazar, Onay bekleyenler’e düşer'
  const sortCol = searchParams.get('sort')
  const sortOrder = searchParams.get('order')

  function cycleSort(column: 'publishedAt' | 'wordCount' | 'extractionConfidence' | 'source' | 'status' | 'editorial') {
    const next = nextSortState(sortCol, sortOrder, column)
    setParam({ sort: next.sort, order: next.order, page: '1' })
  }

  function sortMark(column: string) {
    if (sortCol !== column) return ''
    return sortOrder === 'asc' ? ' ↑' : ' ↓'
  }

  const advancedActive = ['country', 'city', 'qualityStatus', 'dateFrom', 'dateTo', 'status'].some((k) => !!searchParams.get(k))
  const showMore = moreFilters || advancedActive
  const filterBar = (
    <form
      className="flex flex-wrap items-center gap-2 text-sm"
      onSubmit={(e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        setParam(
          {
            search: String(fd.get('search') || '') || null,
            source: String(fd.get('source') || '') || null,
            country: String(fd.get('country') || '') || null,
            city: String(fd.get('city') || '') || null,
            status: String(fd.get('status') || '') || null,
            qualityStatus: String(fd.get('qualityStatus') || '') || null,
            hasImage: String(fd.get('hasImage') || '') || null,
            dateFrom: String(fd.get('dateFrom') || '') || null,
            dateTo: String(fd.get('dateTo') || '') || null,
            editorialStatus: String(fd.get('editorialStatus') || '') || null,
            sort: String(fd.get('sort') || '') || 'newest',
            pageSize: String(fd.get('pageSize') || '25'),
          },
          true
        )
      }}
    >
      <input name="search" defaultValue={searchParams.get('search') || ''} placeholder="Başlıkta ara" className={cn(ADMIN_FIELD, 'w-56')} />
      <select name="source" defaultValue={searchParams.get('source') || ''} className={cn(ADMIN_FIELD, 'max-w-[220px]')} title="Kaynak">
        <option value="">Tüm kaynaklar</option>
        {(data?.sources || []).map((src) => (
          <option key={src.sourceId} value={src.sourceId}>
            {src.sourceName} ({src.articleCount})
          </option>
        ))}
      </select>
      <select name="hasImage" defaultValue={searchParams.get('hasImage') || ''} className={ADMIN_FIELD} title="Görsel">
        <option value="">Görsel: hepsi</option>
        <option value="with">Görselli</option>
        <option value="without">Görselsiz</option>
      </select>
      <select name="editorialStatus" defaultValue={searchParams.get('editorialStatus') || ''} className={ADMIN_FIELD} title="Haber durumu">
        <option value="">Haber durumu</option>
        {Object.entries(EDITORIAL_STATUS_LABELS).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
      <select name="sort" defaultValue={searchParams.get('sort') || 'newest'} className={ADMIN_FIELD} title="Sıralama">
        <option value="newest">En yeni</option>
        <option value="published">Yayın tarihi</option>
        <option value="oldest">En eski</option>
      </select>
      {showMore ? (
        <>
          <input name="country" defaultValue={searchParams.get('country') || ''} placeholder="Ülke" className={cn(ADMIN_FIELD, 'w-20')} />
          <input name="city" defaultValue={searchParams.get('city') || ''} placeholder="Şehir" className={cn(ADMIN_FIELD, 'w-28')} />
          <select name="status" defaultValue={searchParams.get('status') || ''} className={ADMIN_FIELD} title="Kayıt durumu">
            <option value="">Kayıt durumu</option>
            <option value="extracted">Kayıtlı</option>
            <option value="duplicate">Mükerrer</option>
            <option value="failed">Başarısız</option>
          </select>
          <select name="qualityStatus" defaultValue={searchParams.get('qualityStatus') || ''} className={ADMIN_FIELD} title="Kalite">
            <option value="">Kalite</option>
            <option value="EXTRACTED">Çıkarıldı</option>
            <option value="LOW_CONFIDENCE">Düşük güven</option>
            <option value="FAILED">Başarısız</option>
          </select>
          <input type="date" name="dateFrom" defaultValue={searchParams.get('dateFrom') || ''} className={ADMIN_FIELD} title="Başlangıç" />
          <input type="date" name="dateTo" defaultValue={searchParams.get('dateTo') || ''} className={ADMIN_FIELD} title="Bitiş" />
          <select name="pageSize" defaultValue={searchParams.get('pageSize') || '25'} className={ADMIN_FIELD} title="Sayfa başına">
            {RAW_ARTICLE_PAGE_SIZES.map((n) => (
              <option key={n} value={n}>
                {n} / sayfa
              </option>
            ))}
          </select>
        </>
      ) : (
        <input type="hidden" name="pageSize" value={searchParams.get('pageSize') || '25'} />
      )}
      <button type="submit" className="h-9 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-white/10 dark:hover:bg-white/15">
        Uygula
      </button>
      <button type="button" className={cn('h-9 px-1 text-xs', MUTED_LINK)} onClick={() => setMoreFilters((v) => !v)} disabled={advancedActive && showMore}>
        {showMore ? (advancedActive ? 'Ek filtreler açık' : 'Daha az filtre') : 'Daha fazla filtre'}
      </button>
      <button
        type="button"
        className={cn('h-9 px-1 text-xs', MUTED_LINK)}
        onClick={() => router.replace(baseQs ? `${basePath}?${baseQs}` : basePath)}
      >
        Temizle
      </button>
    </form>
  )

  function renderActions(row: ArticleRow) {
    const published = row.editorialStatus === 'PUBLISHED'
    const needsReview = row.reviewMeta?.needsReview === true
    const rowAiPublishEligible =
      (queue === 'active' || queue === 'ai_queue') && isRawArticleAiPublishEligible(row.editorialStatus)
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
        {rowAiPublishEligible ? (
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded-md border border-red-500/40 px-2.5 py-1 font-semibold text-red-600 transition-colors hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50 dark:text-red-300 max-sm:hidden"
            disabled={aiPublishDisabled || busyBulk}
            title={aiPublishHint}
            onClick={() => openAiPublishConfirm(row.id)}
          >
            AI ile yaz
          </button>
        ) : null}
        <button type="button" className={MUTED_LINK} onClick={() => openDrawer(row)}>
          Görüntüle
        </button>
        {published && needsReview && row.editorialNewsId ? (
          <button type="button" className="font-medium text-[rgb(var(--text-link))] hover:underline" onClick={() => setReviewTarget(row)}>
            Sınıflandır
          </button>
        ) : null}
        {published ? (
          <>
            <span className="text-emerald-600">Yayında</span>
            {row.editorialNewsId ? (
              <Link className={MUTED_LINK} href={`/admin/news/${row.editorialNewsId}/edit`}>
                Haberi Aç
              </Link>
            ) : null}
          </>
        ) : (
          <button
            type="button"
            className={MUTED_LINK}
            disabled={busyId === row.id}
            onClick={() => void openManual(row.id)}
          >
            {busyId === row.id ? 'Açılıyor…' : 'Kendim yazayım'}
          </button>
        )}
        {row.canonicalUrl || row.originalUrl ? (
          <a className={MUTED_LINK} href={row.canonicalUrl || row.originalUrl} target="_blank" rel="noreferrer">
            Kaynağı Aç
          </a>
        ) : null}
        {row.clusterId ? (
          <Link className={MUTED_LINK} href={`/admin/crawler/clusters/${row.clusterId}`}>
            Aynı olay haberleri
          </Link>
        ) : null}
        <RowOverflowMenu
          items={[
            ...(rowAiPublishEligible
              ? [
                  {
                    label: 'AI ile yaz',
                    disabled: aiPublishDisabled || busyBulk,
                    title: aiPublishHint,
                    onClick: () => openAiPublishConfirm(row.id),
                  },
                ]
              : []),
            { label: 'İncelemeye Al', onClick: () => void runBulk('review', { ids: [row.id] }) },
            { label: 'AI için işaretle', onClick: () => void runBulk('ai_candidate', { ids: [row.id] }) },
            {
              label: 'Reddet',
              onClick: () => {
                setSelection({ ids: [row.id], mode: 'none', matchingTotal: total, filterKey })
                setRejectOpen(true)
              },
            },
            { label: 'Arşivle', onClick: () => void runBulk('archive', { ids: [row.id] }) },
          ]}
        />
      </div>
    )
  }

  function renderTable(list: ArticleRow[]) {
    return (
      <div className="overflow-x-auto rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-[rgb(var(--color-border))] text-[11px] font-semibold text-[rgb(var(--color-muted))]">
            <tr>
              <th className="px-3 py-2">
                <input
                  type="checkbox"
                  aria-label="Sayfadaki tümünü seç"
                  checked={visibleIds.length > 0 && visibleIds.every((id) => selection.ids.includes(id) || selection.mode === 'matching')}
                  onChange={() =>
                    setSelection(
                      visibleIds.length && visibleIds.every((id) => selection.ids.includes(id))
                        ? clearSelection(filterKey)
                        : selectCurrentPage(visibleIds, filterKey, total)
                    )
                  }
                />
              </th>
              <th className="px-3 py-2">Görsel</th>
              <th className="px-3 py-2">Başlık</th>
              <th className="px-3 py-2">
                <button type="button" onClick={() => cycleSort('source')}>
                  Kaynak{sortMark('source')}
                </button>
              </th>
              <th className="px-3 py-2">Ülke</th>
              <th className="px-3 py-2">
                <button type="button" onClick={() => cycleSort('publishedAt')}>
                  Tarih{sortMark('publishedAt')}
                </button>
              </th>
              <th className="px-3 py-2">
                <button type="button" onClick={() => cycleSort('wordCount')}>
                  Kelime{sortMark('wordCount')}
                </button>
              </th>
              <th className="px-3 py-2">
                <button type="button" onClick={() => cycleSort('extractionConfidence')}>
                  Doğruluk{sortMark('extractionConfidence')}
                </button>
              </th>
              <th className="px-3 py-2">
                <button type="button" onClick={() => cycleSort('status')}>
                  Metin{sortMark('status')}
                </button>
              </th>
              <th className="px-3 py-2">
                <button type="button" onClick={() => cycleSort('editorial')}>
                  Durum{sortMark('editorial')}
                </button>
              </th>
              <th className="px-3 py-2">İşlemler</th>
            </tr>
          </thead>
          <tbody>
            {list.map((row) => (
              <tr key={row.id} className="border-t border-[rgb(var(--color-border))] align-top transition-colors hover:bg-[rgb(var(--color-surface))]">
                <td className="px-3 py-2">
                  <input
                    type="checkbox"
                    aria-label="Seç"
                    checked={selection.mode === 'matching' || selection.ids.includes(row.id)}
                    onChange={() => setSelection((prev) => toggleRow(prev, row.id, visibleIds))}
                  />
                </td>
                <td className="px-3 py-2">
                  {row.mainImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={row.mainImageUrl} alt="" className="h-12 w-16 rounded object-cover" />
                  ) : (
                    <span className="text-[rgb(var(--color-muted))]">—</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  <button type="button" className="line-clamp-2 max-w-[420px] text-left font-medium leading-snug text-[rgb(var(--color-text))] underline-offset-2 hover:text-[rgb(var(--color-brand))] hover:underline" onClick={() => openDrawer(row)}>
                    {row.title || '(başlıksız)'}
                  </button>
                  {row.clusterId && (row.clusterArticleCount || 0) >= 2 ? (
                    <span className="mt-1 flex flex-wrap gap-1">
                      <Link
                        href={`/admin/crawler/clusters/${row.clusterId}`}
                        className="inline-block text-[11px] font-medium text-amber-700 hover:underline dark:text-amber-300"
                        title="Olay kümesini aç"
                      >
                        {sameEventBadgeLabel(row.clusterArticleCount || 0, row.clusterUniqueSourceCount || 1)}
                      </Link>
                      {row.clusterRealAgenda ? (
                        <span className="inline-block rounded border border-red-500/40 px-1.5 py-0.5 text-[10px] font-semibold text-red-600 dark:text-red-300">
                          {realAgendaBadgeLabel(row.clusterUniqueSourceCount || 1)}
                        </span>
                      ) : null}
                      {clusterCategoryLabel(row.clusterCategoryHint) ? (
                        <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          {clusterCategoryLabel(row.clusterCategoryHint)}
                        </span>
                      ) : null}
                    </span>
                  ) : null}
                </td>
                <td className="px-3 py-2">
                  <button type="button" className={`text-left text-[13px] ${MUTED_LINK}`} onClick={() => setParam({ source: row.sourceId }, true)}>
                    {row.sourceName}
                  </button>
                </td>
                <td className="px-3 py-2 text-xs text-[rgb(var(--color-muted))]">{row.countryCode || '—'}</td>
                <td className="whitespace-nowrap px-3 py-2 text-xs tabular-nums text-[rgb(var(--color-muted))]">
                  {row.publishedAt || row.fetchedAt
                    ? new Date(row.publishedAt || row.fetchedAt || '').toLocaleString('tr-TR')
                    : '—'}
                </td>
                <td className="px-3 py-2 text-xs tabular-nums text-[rgb(var(--color-muted))]">{fmt(row.wordCount ?? undefined)}</td>
                <td className="px-3 py-2 text-xs font-semibold tabular-nums">
                  {row.extractionConfidence != null ? (
                    <span className={confidenceTone(row.extractionConfidence)}>{Math.round(row.extractionConfidence * 100)}%</span>
                  ) : (
                    <span className="text-[rgb(var(--color-muted))]">—</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  <span className={`${BADGE} ${qualityTone(row)}`}>{crawlerStatusLabel(row)}</span>
                </td>
                <td className="px-3 py-2">
                  <span className={`${BADGE} ${editorialTone(row.editorialStatus)}`}>{EDITORIAL_STATUS_LABELS[row.editorialStatus] || row.editorialStatus}</span>
                  {aiSkipReasonLabel(row.aiSkipReason) ? (
                    <span className="mt-1 block text-[11px] text-amber-800 dark:text-amber-200">
                      {aiSkipReasonLabel(row.aiSkipReason)}
                    </span>
                  ) : null}
                  {row.reviewMeta?.needsReview ? (
                    <span className="ml-1 rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">
                      İnceleme
                    </span>
                  ) : null}
                </td>
                <td className="px-3 py-2">{renderActions(row)}</td>
              </tr>
            ))}
            {!list.length ? (
              <tr>
                <td className="px-3 py-6 text-[rgb(var(--color-muted))]" colSpan={11}>
                  {loadingList ? 'Yükleniyor…' : 'Bu filtrede haber yok.'}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    )
  }

  const modals = (
    <>
      {detail ? (
        <RawArticleDrawer
          article={detail}
          media={detailMedia}
          busy={busyId === detail.id}
          onClose={closeDrawer}
          onManual={(place) => void openManual(detail.id, place)}
          onAiWrite={
            !aiPublishDisabled && !busyBulk && (queue === 'active' || queue === 'ai_queue') && isRawArticleAiPublishEligible(detail.editorialStatus)
              ? () => {
                  const id = detail.id
                  closeDrawer()
                  openAiPublishConfirm(id)
                }
              : undefined
          }
        />
      ) : null}
      <RejectReasonModal
        open={rejectOpen}
        count={count || 1}
        busy={busyBulk}
        onClose={() => setRejectOpen(false)}
        onConfirm={(reason, note) => void runBulk('reject', { reason, note })}
      />
      <AiPublishConfirmModal
        open={confirmAiPublish}
        count={singleAiPublishId ? 1 : count}
        busy={busyBulk}
        onClose={closeAiPublishConfirm}
        onConfirm={() => void runAiEnqueue()}
      />
      {reviewTarget && reviewTarget.editorialNewsId ? (
        <ReviewClassificationDrawer
          open
          rawArticleId={reviewTarget.id}
          newsId={reviewTarget.editorialNewsId}
          title={reviewTarget.reviewMeta?.newsTitle || reviewTarget.title || '(başlıksız)'}
          reviewMeta={reviewTarget.reviewMeta ?? null}
          onClose={() => setReviewTarget(null)}
          onSaved={() => void load()}
        />
      ) : null}
      <CrawlerConfirmModal
        open={confirmDelete}
        title="Ham haberleri sil"
        body={`${count} ham haber silinecek.\nAynı haber kaynaktan tekrar gelmez.\nBu işlem geri alınamaz. Devam etmek istiyor musunuz?`}
        confirmLabel="Sil"
        danger
        busy={busyBulk}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => void runBulk('delete')}
      />
      <CrawlerConfirmModal
        open={confirmMatch}
        title="Tüm eşleşen sonuçlar"
        body={`Tüm ${total.toLocaleString('tr-TR')} sonuç sunucu tarafında seçilecek. Toplu işlem bu filtreyi kullanır.`}
        confirmLabel="Tümünü seç"
        busy={false}
        onClose={() => setConfirmMatch(false)}
        onConfirm={() => {
          setSelection(selectAllMatching(filterKey, total))
          setConfirmMatch(false)
        }}
      />
    </>
  )

  // MOBILE-ADMIN-2: phones / portrait tablets get the card desk (same data, same actions)
  if (isMobile) {
    const aiDispatchOff = rows.some((r) => /CRAWLER_AI_DISPATCH_ENABLED\s*=\s*false/i.test(r.aiSkipReason || ''))
    return (
      <Shell title="Ham Haberler" subtitle="">
        {error ? <p className="text-sm text-red-500">{error}</p> : null}
        <MobileRawArticles
          rows={rows}
          loading={loadingList}
          total={total}
          page={page}
          totalPages={totalPages}
          queue={queue}
          queues={[
            { id: 'active', label: 'Yeni', count: data?.queueCounts?.active },
            { id: 'ai_queue', label: 'AI yazıyor', count: data?.queueCounts?.aiQueue },
            { id: 'review', label: 'İncelemede', count: data?.queueCounts?.review },
            { id: 'published', label: 'Yayında', count: data?.queueCounts?.published },
            { id: 'rejected', label: 'Reddedilen', count: data?.queueCounts?.rejected },
            { id: 'archived', label: 'Arşiv', count: data?.queueCounts?.archived },
          ]}
          params={{
            search: searchParams.get('search') || '',
            category: searchParams.get('category') || '',
            city: searchParams.get('city') || '',
            source: searchParams.get('source') || '',
            hasImage: searchParams.get('hasImage') || '',
            when: searchParams.get('when') || '',
            qualityStatus: searchParams.get('qualityStatus') || '',
          }}
          categories={data?.categories || []}
          cities={data?.cities || []}
          sources={data?.sources || []}
          aiDispatchOff={aiDispatchOff}
          aiDisabled={aiPublishDisabled}
          aiHint={aiPublishHint}
          busyId={busyId}
          busyBulk={busyBulk}
          selectedIds={selection.mode === 'matching' ? visibleIds : selection.ids}
          selectedCount={count}
          matchingMode={selection.mode === 'matching'}
          onSelectMatching={() => setConfirmMatch(true)}
          countFor={countFor}
          onToggleSelect={(id) => setSelection((prev) => toggleRow(prev, id, visibleIds))}
          onSelectPage={() => setSelection(selectCurrentPage(visibleIds, filterKey, total))}
          onClearSelection={() => setSelection(clearSelection(filterKey))}
          setParam={setParam}
          onClearFilters={() => router.replace(`${basePath}?${[baseQs, queue !== 'active' ? `queue=${queue}` : ''].filter(Boolean).join('&')}`)}
          onPage={(pg) => setParam({ page: String(pg) })}
          onOpen={(row) => openDrawer(row as ArticleRow)}
          onAiWrite={(id) => openAiPublishConfirm(id)}
          onEdit={(id) => void openManual(id)}
          onRowOp={(op, id) => void runBulk(op, { ids: [id] })}
          onReject={(id) => {
            if (id) setSelection({ ids: [id], mode: 'none', matchingTotal: total, filterKey })
            setRejectOpen(true)
          }}
          onBulk={(op) => void runBulk(op)}
          onDelete={() => setConfirmDelete(true)}
        />
        {modals}
      </Shell>
    )
  }

  return (
    <Shell title="Ham Haberler" subtitle="Kaynak sitelerden toplanan haberler. «AI ile yaz» haberi hemen yazar; taslak Onay bekleyenler’e düşer.">
      {embedded ? null : <CrawlerSubnav />}
      {error ? <p className="text-sm text-red-500">{error}</p> : null}
      {/* sade sayaç şeridi (eski büyük kartların yerine) */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[rgb(var(--color-muted))]">
        {(
          [
            ['Toplam', data?.summary?.total],
            ['Kaynak', data?.summary?.sourceCount],
            ['Son 1 saat', data?.summary?.lastHour],
            ['Görselli', data?.summary?.withImage],
            ['Görselsiz', data?.summary?.withoutImage],
            ['Mükerrer', data?.summary?.duplicates],
          ] as const
        ).map(([label, n]) => (
          <span key={label} className="flex items-baseline gap-1.5">
            <b className="text-sm font-semibold tabular-nums text-[rgb(var(--color-text))]">{fmt(n)}</b>
            {label}
          </span>
        ))}
      </div>
      <AdminSubTabs
        items={[
          { id: 'active', label: 'Aktif kuyruk', count: data?.queueCounts?.active },
          { id: 'ai_queue', label: 'AI yazıyor', count: data?.queueCounts?.aiQueue },
          { id: 'review', label: 'İnceleme', count: data?.queueCounts?.review },
          { id: 'published', label: 'Yayınlananlar', count: data?.queueCounts?.published },
          { id: 'rejected', label: 'Reddedilenler', count: data?.queueCounts?.rejected },
          { id: 'archived', label: 'Arşivlenenler', count: data?.queueCounts?.archived },
        ]}
        value={queue}
        onChange={(id) => setParam({ queue: id === 'active' ? null : id }, true)}
      />
      {filterBar}
      {queue === 'active' && (data?.queueCounts?.hiddenDuplicates || 0) > 0 ? (
        <p className="mb-2 text-xs text-[rgb(var(--color-muted))]">
          {(data?.queueCounts?.hiddenDuplicates || 0).toLocaleString('tr-TR')} mükerrer kayıt gizlendi — görmek için Durum:{' '}
          <button type="button" className="underline" onClick={() => setParam({ status: 'duplicate' }, true)}>
            Mükerrer
          </button>
          .
        </p>
      ) : null}
      {queue === 'ai_queue' && waitingAi > 0 ? (
        <p className="mb-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
          {`${waitingAi.toLocaleString('tr-TR')} haber zaten AI için onaylı. Bu sayfa açılınca yazılır; bitenler Yayın Odası → Onay Bekliyor’a düşer.`}
        </p>
      ) : null}
      {count > 0 && queue === 'active' ? (
        <p className="mb-2 text-xs text-[rgb(var(--color-muted))]">
          Yayın için: <strong className="text-[rgb(var(--color-fg))]">AI ile yaz</strong> — AI hemen yazar, haber Onay bekleyenler’e düşer. İncelemeye Al ve AI için işaretle yalnızca
          editoryal durumu değiştirir, yayınlamaz.
        </p>
      ) : null}
      <BulkToolbar
        count={count}
        pageHint={hint}
        matchingHint={
          selection.mode === 'page' && total > visibleIds.length ? `Tüm ${total.toLocaleString('tr-TR')} sonucu seç` : null
        }
        onSelectMatching={() => setConfirmMatch(true)}
        onClear={() => setSelection(clearSelection(filterKey))}
      >
        {queue === 'active' ? (
          <button
            type="button"
            className="rounded-lg bg-[rgb(var(--color-brand))] px-3 py-1 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            disabled={aiPublishDisabled}
            title={aiPublishHint}
            onClick={() => openAiPublishConfirm()}
          >
            AI ile yaz
          </button>
        ) : null}
        <button type="button" className="rounded-lg bg-[rgb(var(--color-surface))] px-3 py-1" onClick={() => void runBulk('review')}>
          İncelemeye Al
        </button>
        <button type="button" className="rounded-lg bg-[rgb(var(--color-surface))] px-3 py-1" onClick={() => void runBulk('ai_candidate')}>
          AI için işaretle
        </button>
        <button type="button" className="rounded-lg bg-[rgb(var(--color-surface))] px-3 py-1" onClick={() => setRejectOpen(true)}>
          Reddet
        </button>
        <button type="button" className="rounded-lg bg-[rgb(var(--color-surface))] px-3 py-1" onClick={() => void runBulk('archive')}>
          Arşivle
        </button>
        <button type="button" className="rounded-lg border border-red-500/40 px-3 py-1 text-red-600 hover:bg-red-500/10 dark:text-red-300" onClick={() => setConfirmDelete(true)}>
          Sil
        </button>
      </BulkToolbar>
      <div className="my-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <div>
          {loadingList && !data ? 'Yükleniyor…' : total ? `${start}–${end} / ${total.toLocaleString('tr-TR')} haber` : '0 haber'}
        </div>
        <Pager page={page} totalPages={totalPages} onPage={(p) => setParam({ page: String(p) })} />
      </div>
      {renderTable(rows)}
      <div className="mt-3 flex justify-end">
        <Pager page={page} totalPages={totalPages} onPage={(p) => setParam({ page: String(p) })} />
      </div>
      {modals}
    </Shell>
  )
}

/** Haberler sayfasındaki sekme: başlık/ alt menü yok, işlemler sağ üstte. */
function EmbeddedShell({ actions, children }: { title: string; subtitle?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-4">
      {actions ? <div className="flex flex-wrap justify-end gap-2">{actions}</div> : null}
      {children}
    </div>
  )
}
