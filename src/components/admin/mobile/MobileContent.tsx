'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { askConfirm } from '@/components/admin/ui/confirm'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Archive, CalendarClock, Check, ImageOff, ListChecks, MoreHorizontal, Pencil, Search, Tag, Trash2, X } from 'lucide-react'
import { auth } from '@/lib/firebase/auth'
import { useMobileAdmin } from './MobileAdminContext'
import { adminNewsService, type AdminNewsFilter, type AdminNewsItem } from '@/services/adminNewsService'
import { getMobileCategoryLabel, updateNewsCategory } from '@/lib/mobileAdminCategory'
import { formatDistanceToNow } from 'date-fns'
import { tr } from 'date-fns/locale'
import { cn } from '@/lib/utils'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import type { QueryDocumentSnapshot } from 'firebase/firestore'
import { MobileCategorySheet } from './MobileCategorySheet'
import { SuggestionBox, sendGeoFeedback, type DeskSuggestion } from '@/components/admin/news/NewsDeskTools'
import { newsProblems } from '@/lib/news/newsProblems'
import { RawArticlesPanel } from '@/components/admin/crawler/RawArticlesPanel'
import { isScopedEditorSession } from '@/lib/cms/staffScopeClient'
import type { ShareStatus } from '@/lib/social/shareStatus'
import { MobileNewsTabs } from './MobileNewsTabs'
import { fetchShareStatus, shareSummary } from './shareSummary'
import { M_CARD, M_PRIMARY, M_SECONDARY, MRow, MSheet, mChip } from './mobileUi'
import { saveReviewQueue } from './reviewQueue'

/** «Diğer» sekmesinin listeleri; ana akış Ham · AI · Onay · Yayında sekmelerindedir. */
const OTHER: { id: AdminNewsFilter; label: string }[] = [
  { id: 'draft', label: 'Taslaklar' },
  { id: 'review', label: 'İnceleme' },
  { id: 'removed', label: 'Arşiv' },
  { id: 'all', label: 'Tümü' },
]
const FILTERS: AdminNewsFilter[] = ['pending', 'published', ...OTHER.map((o) => o.id)]

const STATUS: Record<string, { label: string; cls: string }> = {
  published: { label: 'Yayında', cls: 'text-emerald-700 dark:text-[#39B98A]' },
  pending: { label: 'Onay bekliyor', cls: 'text-amber-700 dark:text-[#EDB64F]' },
  review: { label: 'İnceleme', cls: 'text-violet-700 dark:text-violet-300' },
  draft: { label: 'Taslak', cls: 'text-[rgb(var(--text-link))]' },
  archived: { label: 'Arşiv', cls: 'text-[rgb(var(--color-muted))]' },
  removed: { label: 'Kaldırıldı', cls: 'text-red-700 dark:text-red-300' },
}

const REJECT_REASONS = ['Kaynak yetersiz', 'Tekrar haber', 'İçerik hatalı', 'Görsel uygun değil', 'Diğer']

/** Adres sekmesiz açılırsa ilk sekme gösterilir: merkez ekip Ham, bölüm editörü Onay. */
export function MobileContent() {
  const filter = useSearchParams().get('filter')
  const scoped = isScopedEditorSession()
  if (filter === 'raw' || (!filter && !scoped)) {
    return (
      <div className="mx-auto w-full max-w-2xl p-4">
        <RawArticlesPanel embedded />
      </div>
    )
  }
  return <MobileNewsList />
}

/** Taslak ve arşivdeki haber silinince geri gelmez; yayındaki haber arşive taşınır. */
const deletesForever = (post: AdminNewsItem) => post.adminSource !== 'newsQueue' && (post.status === 'draft' || post.status === 'archived')

function MobileNewsList() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const [filterOpen, setFilterOpen] = useState(false)
  const { can } = useCmsAuth()
  const { pendingBadge } = useMobileAdmin()
  const filterParam = (searchParams.get('filter') as AdminNewsFilter | null) ?? 'pending'
  const filter: AdminNewsFilter = FILTERS.includes(filterParam) ? filterParam : 'all'
  const isOther = OTHER.some((o) => o.id === filter)
  const categoryParam = searchParams.get('category') ?? undefined

  const [posts, setPosts] = useState<AdminNewsItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [q, setQ] = useState('')
  const [actionsPost, setActionsPost] = useState<AdminNewsItem | null>(null)
  const [actionId, setActionId] = useState<string | null>(null)
  const [categoryPost, setCategoryPost] = useState<AdminNewsItem | null>(null)
  const [categorySaving, setCategorySaving] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [bulkBusy, setBulkBusy] = useState(false)
  const [share, setShare] = useState<Record<string, ShareStatus>>({})
  const [rejectPost, setRejectPost] = useState<AdminNewsItem | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const cursorRef = useRef<QueryDocumentSnapshot | null>(null)

  const load = useCallback(
    async (reset: boolean) => {
      if (reset) {
        setLoading(true)
        setLoadError(false)
        cursorRef.current = null
      } else {
        setLoadingMore(true)
      }
      try {
        const result = await adminNewsService.list(
          filter,
          reset ? undefined : cursorRef.current ?? undefined,
          categoryParam,
          25
        )
        cursorRef.current = result.lastDoc
        setHasMore(result.hasMore)
        setPosts((prev) => (reset ? result.posts : [...prev, ...result.posts]))
      } catch {
        if (reset) setPosts([])
        setLoadError(true)
      } finally {
        setLoading(false)
        setLoadingMore(false)
      }
    },
    [filter, categoryParam]
  )

  useEffect(() => {
    void load(true)
    setSelecting(false)
    setSelected(new Set())
  }, [load])

  // Yayındaki haberlerin paylaşım özeti (masaüstüyle aynı uç nokta; okunamazsa satırda bir şey yazmaz)
  const publishedKey = posts.filter((p) => p.status === 'published').map((p) => p.id).slice(0, 100).join(',')
  useEffect(() => {
    if (!publishedKey) return
    let alive = true
    const t = window.setTimeout(() => {
      void fetchShareStatus(publishedKey.split(',')).then((st) => alive && st && setShare((prev) => ({ ...prev, ...st })))
    }, 400)
    return () => {
      alive = false
      window.clearTimeout(t)
    }
  }, [publishedKey])

  // E1 (mobil): düzeltilecekler + il / ilçe / kategori önerisi
  const [fixOnly, setFixOnly] = useState(false)
  const [suggestions, setSuggestions] = useState<Record<string, DeskSuggestion>>({})
  const [ignored, setIgnored] = useState<Set<string>>(new Set())
  const sugKey = posts.map((p) => `${p.id}:${p.categoryId}:${p.citySlug ?? ''}`).join(',')
  useEffect(() => {
    if (!posts.length) return
    let cancelled = false
    const t = setTimeout(async () => {
      try {
        const token = (await auth.currentUser?.getIdToken()) ?? ''
        const res = await fetch('/api/admin/news/suggest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ items: posts.slice(0, 60).map((p) => ({ id: p.id, title: p.title, summary: p.summary ?? '', content: (p.content ?? '').slice(0, 3000), categoryId: p.categoryId, citySlug: p.citySlug ?? '', districtSlug: p.districtSlug ?? '' })) }),
        })
        const j = (await res.json().catch(() => ({}))) as { suggestions?: Record<string, DeskSuggestion> }
        if (!cancelled) setSuggestions(j.suggestions ?? {})
      } catch {
        // bilgi amaçlı
      }
    }, 700)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sugKey])
  const problemsOf = (p: AdminNewsItem) => newsProblems({ categoryId: p.categoryId, citySlug: p.citySlug, districtSlug: p.districtSlug, title: p.title, summary: p.summary, content: p.content })
  // «Bilgi az» yalnız uyarıdır; yayını durdurmaz, incelemeyi de kapatmaz.
  const blockers = (p: AdminNewsItem) => problemsOf(p).filter((x) => x !== 'bilgi_az')
  const needsFix = (p: AdminNewsItem) => problemsOf(p).length > 0 || (!!suggestions[p.id] && !ignored.has(p.id))
  async function applySuggestion(p: AdminNewsItem, sg: DeskSuggestion) {
    const body: Record<string, unknown> = {}
    if (sg.citySlug) Object.assign(body, { citySlug: sg.citySlug, city: sg.city ?? sg.citySlug, districtSlug: sg.districtSlug ?? '', district: sg.district ?? '' })
    else if (sg.districtSlug) Object.assign(body, { districtSlug: sg.districtSlug, district: sg.district ?? sg.districtSlug })
    if (sg.categoryId) Object.assign(body, { categoryId: sg.categoryId, isBreaking: sg.categoryId === 'son-dakika' })
    try {
      const token = (await auth.currentUser?.getIdToken()) ?? ''
      const res = await fetch(`/api/admin/news/${p.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) })
      if (!res.ok) throw new Error()
      setPosts((prev) => prev.map((x) => (x.id === p.id ? ({ ...x, ...Object.fromEntries(Object.entries(body).map(([k, v]) => [k, v === '' ? null : v])) } as AdminNewsItem) : x)))
      setSuggestions((cur) => {
        const n = { ...cur }
        delete n[p.id]
        return n
      })
      flash('Öneri uygulandı')
      sendGeoFeedback(sg, 'accept', token)
    } catch {
      flash('Öneri uygulanamadı')
    }
  }

  const filtered = posts.filter((p) => {
    if (fixOnly && !needsFix(p)) return false
    const term = q.trim().toLowerCase()
    if (!term) return true
    return [p.title, p.spot, p.summary, p.categoryId, p.authorDisplayName]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(term)
  })

  const eligible = (p: AdminNewsItem) => p.status === 'pending' || p.needsReview === true
  const selectedItems = filtered.filter((p) => selected.has(p.id) && eligible(p))

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  /** Toplu onay: masaüstündeki arka plan işinin aynısı. Haber web sitesinde yayımlanır, bu yüzden önce sorulur. */
  async function handleBulkApprove() {
    const items = selectedItems
    if (!items.length) return
    if (!(await askConfirm(`${items.length} haber onaylanıp web sitesinde yayımlanacak. Sosyal medyada paylaşım yapılmaz.`, { ok: `${items.length} haberi yayımla` }))) return
    setBulkBusy(true)
    try {
      const token = (await auth.currentUser?.getIdToken()) ?? ''
      const res = await fetch('/api/admin/news/bulk-approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ items: items.map((p) => ({ id: p.id, source: p.adminSource ?? 'news', title: p.title })) }),
      })
      const j = (await res.json().catch(() => ({}))) as { job?: { jobId: string }; error?: string }
      if (!res.ok || !j.job?.jobId) throw new Error(j.error ?? 'Toplu onay başlatılamadı')
      window.dispatchEvent(new CustomEvent('nahaber:job-started', { detail: { jobId: j.job.jobId } }))
      const ids = new Set(items.map((p) => p.id))
      setPosts((prev) => prev.filter((p) => !ids.has(p.id)))
      setSelected(new Set())
      setSelecting(false)
      flash(`${items.length} haber arka planda onaylanıyor`)
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Toplu onay başlatılamadı')
    } finally {
      setBulkBusy(false)
    }
  }

  function flash(msg: string) {
    setToast(msg)
    window.setTimeout(() => setToast(null), 2000)
  }

  async function handleCategorySelect(categoryId: string) {
    if (!categoryPost) return
    const postId = categoryPost.id
    const prev = categoryPost
    setCategorySaving(true)
    setPosts((items) =>
      items.map((p) =>
        p.id === postId ? { ...p, categoryId, isBreaking: categoryId === 'son-dakika' } : p
      )
    )
    try {
      await updateNewsCategory(postId, categoryId)
      flash('Kategori güncellendi')
      setCategoryPost(null)
    } catch (e) {
      setPosts((items) => items.map((p) => (p.id === postId ? prev : p)))
      flash(e instanceof Error ? e.message : 'Kategori güncellenemedi')
    } finally {
      setCategorySaving(false)
    }
  }

  async function handleApprove(post: AdminNewsItem) {
    if (!can('news:publish') && !can('news:edit')) {
      flash('Onay yetkiniz yok')
      return
    }
    setActionId(post.id)
    setActionsPost(null)
    try {
      await adminNewsService.approve(post.id, post.adminSource)
      setPosts((items) => items.filter((p) => p.id !== post.id))
      flash('Haber onaylandı')
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Onay başarısız')
    } finally {
      setActionId(null)
    }
  }

  async function handleReject(post: AdminNewsItem, reason?: string) {
    setActionId(post.id)
    setRejectPost(null)
    setActionsPost(null)
    try {
      await adminNewsService.reject(post.id, post.adminSource, reason)
      setPosts((items) => items.filter((p) => p.id !== post.id))
      flash('Haber reddedildi')
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Red başarısız')
    } finally {
      setActionId(null)
    }
  }

  async function handleRemove(post: AdminNewsItem) {
    setActionsPost(null)
    const forever = deletesForever(post)
    if (!(await askConfirm(forever ? 'Bu haber kalıcı olarak silinecek. Bu işlem geri alınamaz.' : post.status === 'published' ? 'Bu haber yayından kaldırılıp arşive taşınacak.' : 'Bu haber listeden kaldırılacak.', { ok: forever ? 'Kalıcı olarak sil' : 'Kaldır', danger: true }))) return
    setActionId(post.id)
    try {
      if (post.adminSource === 'newsQueue') {
        await adminNewsService.remove(post.id, undefined, 'newsQueue')
      } else if (forever) {
        await adminNewsService.permanentDelete(post.id)
      } else {
        await adminNewsService.remove(post.id)
      }
      setPosts((items) => items.filter((p) => p.id !== post.id))
      flash(forever ? 'Haber silindi' : 'Haber kaldırıldı')
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Silme başarısız')
    } finally {
      setActionId(null)
    }
  }

  function openCategory(post: AdminNewsItem) {
    setActionsPost(null)
    setCategoryPost(post)
  }

  function openReject(post: AdminNewsItem) {
    setActionsPost(null)
    setRejectPost(post)
  }

  return (
    <div className={cn('mx-auto flex w-full min-w-0 max-w-2xl flex-col gap-3 p-4', selecting && 'pb-32')}>
      {/* Taslak ve arşiv kendi sekmelerini gösterir: üst üste iki sekme satırı olmaz. */}
      {isOther ? null : <MobileNewsTabs />}

      {isOther ? (
        <div className="flex gap-2 overflow-x-auto hide-scrollbar" role="group" aria-label="Diğer haber listeleri">
          {[{ id: 'draft', label: 'Taslaklar', href: '/admin/news?filter=draft' }, { id: 'plan', label: 'Planlanan', href: '/admin/planlananlar' }, { id: 'removed', label: 'Arşiv', href: '/admin/news?filter=removed' }].map((c) => (
            <Link key={c.id} href={c.href} aria-current={filter === c.id ? 'page' : undefined} className={mChip(filter === c.id)}>{c.label}</Link>
          ))}
        </div>
      ) : null}

      <label className="flex items-center gap-2 rounded-[10px] border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 focus-within:border-[rgb(var(--text-link))]">
        <Search className="h-5 w-5 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Listelenen haberlerde ara"
          placeholder={filter === 'draft' ? 'Taslak ara' : filter === 'published' ? 'Başlık, il, kategori ara' : 'Haber ara'}
          className="h-11 min-w-0 flex-1 bg-transparent text-base text-[rgb(var(--color-text))] outline-none placeholder:text-[rgb(var(--color-muted))]"
          enterKeyHint="search"
        />
      </label>

      <div className="-my-1 flex min-h-11 items-center justify-between gap-2 text-[14px]">
        <span role="status" className="font-semibold text-[rgb(var(--color-text))]">
          {loading ? 'Güncelleniyor…' : loadError && !posts.length ? '' : filter === 'pending' && !q && !fixOnly && pendingBadge > filtered.length ? `${pendingBadge} onay bekliyor` : filter === 'published' && !q ? `Son yayınlananlar${categoryParam ? ` · ${getMobileCategoryLabel(categoryParam)}` : ''}` : `${filtered.length}${hasMore ? '+' : ''} haber`}
        </span>
        {filter === 'published' ? (
          <button type="button" className="-mr-2 min-h-11 px-2 font-medium text-[rgb(var(--text-link))]" onClick={() => (categoryParam ? router.replace('/admin/news?filter=published') : setFilterOpen(true))}>{categoryParam ? 'Filtreyi kaldır' : 'Filtre'}</button>
        ) : null}
        {filter === 'pending' && filtered.length > 0 && can('news:publish') ? (
          <button type="button" className="-mr-2 min-h-11 px-2 font-medium text-[rgb(var(--text-link))]" onClick={() => { setSelecting((v) => !v); setSelected(new Set()) }}>
            {selecting ? 'Vazgeç' : 'Seç'}
          </button>
        ) : null}
      </div>

      {selecting ? (
        <label className="flex min-h-11 items-center gap-3 text-[15px] font-medium">
          <input
            type="checkbox"
            className="h-6 w-6 accent-[rgb(var(--color-brand))]"
            checked={selectedItems.length > 0 && selectedItems.length === filtered.filter(eligible).length}
            onChange={(e) => setSelected(new Set(e.target.checked ? filtered.filter(eligible).map((p) => p.id) : []))}
          />
          Uygun olanları seç ({filtered.filter(eligible).length})
        </label>
      ) : null}

      {posts.some(needsFix) || fixOnly ? (
        <button
          type="button"
          onClick={() => setFixOnly((v) => !v)}
          aria-pressed={fixOnly}
          className={cn('min-h-11 self-start rounded-full border px-4 text-[14px] font-medium', fixOnly ? 'border-transparent bg-[rgb(var(--color-brand))] text-white' : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-text))]')}
        >
          Uyarısı olanlar ({posts.filter(needsFix).length})
        </button>
      ) : null}
      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-[rgb(var(--color-border))]" />
          ))}
        </div>
      ) : loadError && !posts.length ? (
        <div role="alert" className={cn(M_CARD, 'px-4 py-10 text-center')}>
          <p className="text-[15px] text-[rgb(var(--color-text))]">Haberler okunamadı. Bağlantını kontrol et.</p>
          <button type="button" onClick={() => void load(true)} className={cn(M_SECONDARY, 'mt-4')}>Yeniden dene</button>
        </div>
      ) : filtered.length === 0 ? (
        <div className={cn(M_CARD, 'px-4 py-10 text-center')}>
          <p className="text-[15px] text-[rgb(var(--color-text))]">{q.trim() ? 'Listelenen haberlerde eşleşme yok.' : filter === 'pending' ? 'Onay bekleyen haber yok.' : filter === 'draft' ? 'Taslak yok.' : 'Bu listede haber yok.'}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {filtered.map((post) => {
            const badge = post.needsReview ? STATUS.review : (STATUS[post.status ?? 'draft'] ?? STATUS.draft)
            const when = post.publishedAt ?? post.createdAt
            const busy = actionId === post.id
            const toReview = eligible(post)
            const isPublished = post.status === 'published'
            const openHref = post.status === 'pending' ? reviewHrefOf(post) : isPublished ? `/admin/news/${post.id}` : `/admin/news/${post.id}/edit`
            const shared = isPublished ? shareSummary(share[post.id]) : null
            const isSel = selected.has(post.id)
            return (
              <article key={post.id} className={cn(M_CARD, 'min-w-0 p-3', isSel && 'border-[rgb(var(--text-link))]')}>
                <div className="flex min-w-0 gap-3">
                  {selecting ? (
                    <input type="checkbox" aria-label={`Seç: ${post.title}`} checked={isSel} disabled={!toReview} onChange={() => toggleSelect(post.id)} className="mt-1 h-6 w-6 shrink-0 accent-[rgb(var(--color-brand))]" />
                  ) : null}
                  <Link href={openHref} aria-hidden tabIndex={-1} onClick={(e) => { if (selecting) { e.preventDefault(); if (toReview) toggleSelect(post.id) } }} className="flex h-16 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))]">
                    {post.coverImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={post.coverImageUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <ImageOff className="h-5 w-5" aria-hidden />
                    )}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link href={openHref} onClick={(e) => { if (selecting) { e.preventDefault(); if (toReview) toggleSelect(post.id) } }} className="block">
                      <p className="line-clamp-3 text-[15px] font-semibold leading-snug text-[rgb(var(--color-text))]">{post.title}</p>
                      <p className="mt-1 text-[13px] leading-snug text-[rgb(var(--color-muted))]">
                        {[post.city, getMobileCategoryLabel(post.categoryId ?? ''), when ? formatDistanceToNow(new Date(when), { locale: tr, addSuffix: true }) : null, isPublished ? 'Yayında' : post.status === 'pending' ? (blockers(post).length ? 'Düzeltme gerekli' : 'İncelemeye hazır') : null].filter(Boolean).join(' · ')}
                      </p>
                      <p className="mt-0.5 text-[13px]">
                        {filter !== 'pending' && filter !== 'published' ? <span className={cn('font-medium', badge.cls)}>{badge.label}</span> : null}
                        {problemsOf(post).includes('bilgi_az') ? <span className={cn('text-amber-700 dark:text-[#EDB64F]', filter !== 'pending' && !isPublished && 'ml-2')}>Bilgi az, araştırıp ekle</span> : null}
                        {shared ? <span className="block text-emerald-700 dark:text-[#39B98A]">{shared}</span> : null}
                      </p>
                    </Link>
                    {selecting ? null : (
                      <div className="mt-2 flex items-center gap-2 max-[374px]:-ml-[5.75rem] md:-ml-[5.75rem]">
                        {post.status === 'pending' ? (
                          <Link href={blockers(post).length ? `/admin/news/${post.id}/edit?from=approvals&source=${post.adminSource}` : reviewHrefOf(post)} className={blockers(post).length ? ROW_SECONDARY : ROW_PRIMARY}>{blockers(post).length ? 'Düzelt' : 'İncele'}</Link>
                        ) : post.needsReview ? (
                          <button type="button" disabled={busy} onClick={() => void handleApprove(post)} className={ROW_PRIMARY}>{busy ? 'Kaydediliyor…' : 'İnceledim'}</button>
                        ) : isPublished && can('social:view') ? (
                          <Link href={`/admin/news/${post.id}/paylas`} className={ROW_PRIMARY}>Paylaş</Link>
                        ) : null}
                        {post.status !== 'pending' ? (
                          <Link href={`/admin/news/${post.id}/edit`} className={ROW_SECONDARY}>{post.status === 'draft' ? 'Devam et' : 'Düzenle'}</Link>
                        ) : null}
                        <button type="button" disabled={busy} aria-label={`Diğer işlemler: ${post.title}`} onClick={() => setActionsPost(post)} className="-mr-1 ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-[rgb(var(--color-text))] disabled:opacity-50">
                          <MoreHorizontal className="h-5 w-5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {!selecting && (blockers(post).length > 0 || (!!suggestions[post.id] && !ignored.has(post.id))) ? (
                  <div className="mt-2">
                    <SuggestionBox problems={blockers(post)} suggestion={ignored.has(post.id) ? null : suggestions[post.id] ?? null} onApply={(sg) => applySuggestion(post, sg)} onIgnore={() => { const sg = suggestions[post.id]; setIgnored((cur) => new Set(cur).add(post.id)); void auth.currentUser?.getIdToken().then((t) => sendGeoFeedback(sg, 'reject', t)).catch(() => undefined) }} />
                  </div>
                ) : null}
              </article>
            )
          })}
        </div>
      )}

      {selecting ? (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] z-[39] border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-4 py-3 lg:hidden">
          <div className="mx-auto max-w-2xl">
            <p role="status" className="mb-2 text-[13px] text-[rgb(var(--color-muted))]"><b className="text-[rgb(var(--text-link))]">{selectedItems.length} seçili{filtered.some((p) => !eligible(p)) ? ` · ${filtered.filter((p) => !eligible(p)).length} uygun değil` : ''}</b> · yalnız web sitesinde yayımlanır</p>
            <button type="button" disabled={!selectedItems.length || bulkBusy} onClick={() => void handleBulkApprove()} className={cn(M_PRIMARY, 'w-full')}>
              {bulkBusy ? 'Başlatılıyor…' : selectedItems.length ? `${selectedItems.length} seçili haberi yayımla` : 'Haber seç'}
            </button>
          </div>
        </div>
      ) : null}

      {filter === 'pending' && filtered.length > 0 && !selecting ? (
        <Link
          href={`/admin/approvals/${filtered[0].id}?source=${filtered[0].adminSource}&mode=rapid`}
          onClick={() => saveReviewQueue(filtered.map((p) => ({ id: p.id, source: p.adminSource })))}
          className={M_SECONDARY}
        >
          Hızlı inceleme başlat
        </Link>
      ) : null}
      {hasMore && !q.trim() ? (
        <button
          type="button"
          disabled={loadingMore}
          onClick={() => void load(false)}
          className="flex h-12 w-full items-center justify-center rounded-[10px] border border-[rgb(var(--color-border))] text-[15px] font-semibold text-[rgb(var(--color-text))]"
        >
          {loadingMore ? 'Yükleniyor…' : 'Daha fazla göster'}
        </button>
      ) : null}

      {actionsPost ? (
        <ContentActionsSheet
          post={actionsPost}
          busy={actionId === actionsPost.id}
          onClose={() => setActionsPost(null)}
          onCategory={() => openCategory(actionsPost)}
          onApprove={() => void handleApprove(actionsPost)}
          onReject={() => openReject(actionsPost)}
          onRemove={() => void handleRemove(actionsPost)}
        />
      ) : null}

      {isOther ? (
        <div className="space-y-2">
          <MRow href="/admin/planlananlar" icon={CalendarClock} title="Planlanan web yayını" desc="Takvimi aç" />
          {filter !== 'removed' ? <MRow href="/admin/news?filter=removed" icon={Archive} title="Arşiv / reddedilenler" desc="Görüntüle" /> : null}
          {filter !== 'review' ? <MRow href="/admin/news?filter=review" icon={ListChecks} title="İncelemeye ayrılanlar" desc="Yeniden bakılacak haberler" /> : null}
        </div>
      ) : null}

      <MobileCategorySheet open={filterOpen} onClose={() => setFilterOpen(false)} categoryId={categoryParam ?? ''} title="Kategoriye göre filtrele" onSelect={(id) => { setFilterOpen(false); router.replace(`/admin/news?filter=published&category=${encodeURIComponent(id)}`) }} />
      <MobileCategorySheet
        open={!!categoryPost}
        onClose={() => setCategoryPost(null)}
        categoryId={categoryPost?.categoryId ?? ''}
        onSelect={handleCategorySelect}
        saving={categorySaving}
      />

      {rejectPost ? (
        <div className="fixed inset-0 z-[70] lg:hidden">
          <button type="button" className="absolute inset-0 bg-black/45" onClick={() => setRejectPost(null)} />
          <div
            className="absolute inset-x-0 bottom-0 space-y-2 rounded-t-2xl bg-[rgb(var(--color-card))] p-4"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
            role="dialog"
            aria-label="Reddetme nedeni"
          >
            <p className="text-sm font-bold text-[rgb(var(--color-text))]">Reddetme nedeni</p>
            {REJECT_REASONS.map((reason) => (
              <button
                key={reason}
                type="button"
                disabled={actionId === rejectPost.id}
                onClick={() => void handleReject(rejectPost, reason)}
                className="flex min-h-11 w-full items-center rounded-xl border border-[rgb(var(--color-border))] px-3 text-left text-sm font-medium text-[rgb(var(--color-text))]"
              >
                {reason}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {toast ? (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-[80] flex justify-center px-4">
          <div className="rounded-full bg-[rgb(var(--color-text))] px-4 py-2 text-xs font-semibold text-[rgb(var(--color-card))] shadow-lg">
            {toast}
          </div>
        </div>
      ) : null}
    </div>
  )
}

const ROW_PRIMARY = 'inline-flex h-11 items-center whitespace-nowrap rounded-[10px] bg-[rgb(var(--color-brand))] px-4 text-[14px] font-semibold text-white disabled:opacity-50'
const ROW_SECONDARY = 'inline-flex h-11 items-center whitespace-nowrap rounded-[10px] bg-[rgb(var(--color-surface))] px-4 text-[14px] font-semibold text-[rgb(var(--color-text))]'
const reviewHrefOf = (post: AdminNewsItem) => `/admin/approvals/${post.id}?source=${post.adminSource}`

/** Seyrek işler: sık kullanılan eylem kartın üstündedir, burada yalnız kalanlar durur. */
function ContentActionsSheet({ post, busy, onClose, onCategory, onApprove, onReject, onRemove }: { post: AdminNewsItem; busy: boolean; onClose: () => void; onCategory: () => void; onApprove: () => void; onReject: () => void; onRemove: () => void }) {
  const row = 'flex min-h-12 w-full items-center gap-3 text-left text-[15px] font-medium disabled:opacity-50'
  return (
    <MSheet title={post.title ?? 'Haber'} onClose={onClose}>
      <div className="divide-y divide-[rgb(var(--color-border))]">
        {post.status === 'pending' ? (
          <button type="button" disabled={busy} onClick={onApprove} className={row}><Check className="h-5 w-5" aria-hidden /> İncelemeden onayla ve yayımla</button>
        ) : null}
        <button type="button" disabled={busy} onClick={onCategory} className={row}><Tag className="h-5 w-5" aria-hidden /> Kategoriyi değiştir</button>
        {post.status === 'pending' ? (
          <Link href={`/admin/news/${post.id}/edit?from=approvals&source=${post.adminSource}`} onClick={onClose} className={row}><Pencil className="h-5 w-5" aria-hidden /> Düzenle</Link>
        ) : null}
        {post.status === 'pending' ? (
          <button type="button" disabled={busy} onClick={onReject} className={cn(row, 'text-red-700 dark:text-red-300')}><X className="h-5 w-5" aria-hidden /> Reddet</button>
        ) : null}
        <button type="button" disabled={busy} onClick={onRemove} className={cn(row, 'text-red-700 dark:text-red-300')}><Trash2 className="h-5 w-5" aria-hidden /> {deletesForever(post) ? 'Kalıcı olarak sil' : post.status === 'published' ? 'Yayından kaldır' : 'Kaldır'}</button>
      </div>
    </MSheet>
  )
}
