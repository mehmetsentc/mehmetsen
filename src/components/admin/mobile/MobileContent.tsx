'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { askConfirm } from '@/components/admin/ui/confirm'
import Link from 'next/link'
import { useSearchParams, useRouter } from 'next/navigation'
import {
  Check,
  Clapperboard,
  ExternalLink,
  Film,
  ImageOff,
  MoreHorizontal,
  Newspaper,
  Pencil,
  Search,
  Share2,
  Smartphone,
  Tag,
  Trash2,
  X,
  Zap,
} from 'lucide-react'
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
import { MobileSocialShareSheet, type SocialShareMode } from './MobileSocialShareSheet'

/** MOBILE-ADMIN-1: approvals + content in one list; «breaking» = published son dakika. */
type MobileNewsFilter = AdminNewsFilter | 'breaking'
const CHIPS: { id: MobileNewsFilter; label: string }[] = [
  { id: 'pending', label: 'Onay bekleyen' },
  { id: 'published', label: 'Yayında' },
  { id: 'breaking', label: 'Son dakika' },
  { id: 'draft', label: 'Taslak' },
  { id: 'review', label: 'İnceleme' },
  { id: 'all', label: 'Tümü' },
]

const STATUS: Record<string, { label: string; cls: string }> = {
  published: { label: 'YAYINDA', cls: 'text-emerald-600' },
  pending: { label: 'ONAY', cls: 'text-amber-600' },
  review: { label: 'İNCELEME', cls: 'text-violet-600' },
  draft: { label: 'TASLAK', cls: 'text-blue-600' },
  archived: { label: 'ARŞİV', cls: 'text-[rgb(var(--color-muted))]' },
  removed: { label: 'KALDIRILDI', cls: 'text-red-600' },
}

const REJECT_REASONS = ['Kaynak yetersiz', 'Tekrar haber', 'İçerik hatalı', 'Görsel uygun değil', 'Diğer']

function newsHasShareImage(post: AdminNewsItem): boolean {
  if (post.coverImageUrl?.trim()) return true
  return (post.mediaItems ?? []).some((m) => m.type === 'image' && !!m.url?.trim())
}

export function MobileContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const { can } = useCmsAuth()
  const { pendingBadge } = useMobileAdmin()
  const filterParam = (searchParams.get('filter') as MobileNewsFilter | null) ?? 'all'
  const filter: MobileNewsFilter = CHIPS.some((c) => c.id === filterParam) ? filterParam : 'all'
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
  const [shareTarget, setShareTarget] = useState<{ post: AdminNewsItem; mode: SocialShareMode } | null>(null)
  const [rejectPost, setRejectPost] = useState<AdminNewsItem | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const cursorRef = useRef<QueryDocumentSnapshot | null>(null)

  const load = useCallback(
    async (reset: boolean) => {
      if (reset) {
        setLoading(true)
        cursorRef.current = null
      } else {
        setLoadingMore(true)
      }
      try {
        const result = await adminNewsService.list(
          filter === 'breaking' ? 'published' : filter,
          reset ? undefined : cursorRef.current ?? undefined,
          filter === 'breaking' ? 'son-dakika' : categoryParam,
          25
        )
        cursorRef.current = result.lastDoc
        setHasMore(result.hasMore)
        setPosts((prev) => (reset ? result.posts : [...prev, ...result.posts]))
      } catch {
        if (reset) setPosts([])
      } finally {
        setLoading(false)
        setLoadingMore(false)
      }
    },
    [filter, categoryParam]
  )

  useEffect(() => {
    void load(true)
  }, [load])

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

  function setFilter(id: MobileNewsFilter) {
    const params = new URLSearchParams(searchParams.toString())
    params.delete('category')
    if (id === 'all') params.delete('filter')
    else params.set('filter', id)
    router.replace(`/admin/news${params.toString() ? `?${params}` : ''}`)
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
    if (!(await askConfirm('Bu haberi kaldırmak istediğinize emin misiniz?', { ok: 'Kaldır', danger: true }))) return
    setActionId(post.id)
    try {
      if (post.adminSource === 'newsQueue') {
        await adminNewsService.remove(post.id, undefined, 'newsQueue')
      } else if (post.status === 'draft' || post.status === 'archived') {
        await adminNewsService.permanentDelete(post.id)
      } else {
        await adminNewsService.remove(post.id)
      }
      setPosts((items) => items.filter((p) => p.id !== post.id))
      flash('Haber kaldırıldı')
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Silme başarısız')
    } finally {
      setActionId(null)
    }
  }

  function handleShareDone(mode: SocialShareMode) {
    if (!shareTarget) return
    if (mode === 'reel' || mode === 'video_story') {
      flash(mode === 'reel' ? 'Reels paylaşıldı' : 'Video hikâye paylaşıldı')
      return
    }
    const { post, mode: shareMode } = shareTarget
    setPosts((items) =>
      items.map((p) =>
        p.id === post.id
          ? {
              ...p,
              storyPublished: shareMode === 'story' ? true : p.storyPublished,
              socialPublished: shareMode === 'post' ? true : p.socialPublished,
            }
          : p
      )
    )
    flash(mode === 'story' ? 'Hikâye paylaşıldı' : 'Post paylaşıldı')
  }

  async function handleToggleBreaking(post: AdminNewsItem) {
    setActionsPost(null)
    const next = !post.isBreaking
    setActionId(post.id)
    try {
      const token = (await auth.currentUser?.getIdToken()) ?? ''
      const res = await fetch(`/api/admin/news/${encodeURIComponent(post.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ isBreaking: next }),
      })
      if (!res.ok) {
        const d = (await res.json().catch(() => null)) as { error?: string } | null
        throw new Error(d?.error || `HTTP ${res.status}`)
      }
      setPosts((items) => items.map((p) => (p.id === post.id ? { ...p, isBreaking: next } : p)))
      flash(next ? 'Son dakika açıldı' : 'Son dakika kapatıldı')
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Güncellenemedi')
    } finally {
      setActionId(null)
    }
  }

  function openShare(post: AdminNewsItem, mode: SocialShareMode) {
    setActionsPost(null)
    setShareTarget({ post, mode })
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
    <div className="mx-auto w-full min-w-0 max-w-2xl overflow-x-hidden px-4 py-4">
      <div className="mb-3 flex items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[rgb(var(--color-text))]">Haberler</h1>
          <p className="text-sm text-[rgb(var(--color-muted))]">Onay, yayın ve taslaklar tek listede</p>
        </div>
        {filter === 'pending' && filtered.length > 0 ? (
          <Link
            href={`/admin/approvals/${filtered[0].id}?source=${filtered[0].adminSource}&mode=rapid`}
            className="flex min-h-11 shrink-0 items-center rounded-xl bg-[rgb(var(--color-brand))] px-4 text-xs font-bold text-white"
          >
            Hızlı onay
          </Link>
        ) : null}
      </div>

      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[rgb(var(--color-muted))]" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Başlık, kategori, yazar…"
          className="h-11 w-full min-w-0 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] pl-10 pr-3 text-[15px] text-[rgb(var(--color-text))] outline-none focus:ring-2 focus:ring-[rgb(var(--color-brand))]/30"
          enterKeyHint="search"
        />
      </div>

      <div className="mb-4 flex gap-2 overflow-x-auto pb-1 hide-scrollbar">
        {CHIPS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setFilter(c.id)}
            className={cn(
              'shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold',
              filter === c.id
                ? 'bg-[rgb(var(--color-brand))] text-white'
                : 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))]'
            )}
          >
            {c.label}
            {c.id === 'pending' && pendingBadge > 0 ? (
              <span
                className={cn(
                  'ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                  filter === c.id ? 'bg-white/25 text-white' : 'bg-[rgb(var(--color-brand))] text-white'
                )}
              >
                {pendingBadge > 99 ? '99+' : pendingBadge}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {posts.some(needsFix) || fixOnly ? (
        <button
          type="button"
          onClick={() => setFixOnly((v) => !v)}
          className={cn('mb-2 rounded-full border px-3 py-1.5 text-xs font-bold', fixOnly ? 'border-amber-500 bg-amber-500 text-white' : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-text))]')}
        >
          ⚠️ Düzeltilmesi gerekenler ({posts.filter(needsFix).length})
        </button>
      ) : null}
      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-[rgb(var(--color-border))]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[rgb(var(--color-border))] px-4 py-14 text-center">
          <Newspaper className="mx-auto h-8 w-8 text-[rgb(var(--color-muted))]" />
          <p className="mt-2 text-sm font-semibold text-[rgb(var(--color-text))]">Haber bulunamadı.</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
          {filtered.map((post) => {
            const badge = post.needsReview
              ? STATUS.review
              : (STATUS[post.status ?? 'draft'] ?? STATUS.draft)
            const when = post.publishedAt ?? post.createdAt
            const busy = actionId === post.id
            const isPending = post.status === 'pending'
            const needsReview = post.needsReview === true
            const editHref = isPending
              ? `/admin/approvals/${post.id}?source=${post.adminSource === 'newsDrafts' ? 'newsDrafts' : 'news'}`
              : `/admin/news/${post.id}/edit`

            return (
              <div key={post.id} className="border-b border-[rgb(var(--color-border))] px-3 py-2.5 last:border-b-0">
                {/* UI-OS-1 kompakt kart satırı: görsel · durum + başlık + meta · ana eylem + ⋯ */}
                <div className="flex min-w-0 gap-3">
                  <Link
                    href={editHref}
                    aria-hidden
                    tabIndex={-1}
                    className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))]"
                  >
                    {post.coverImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={post.coverImageUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <ImageOff className="h-5 w-5 opacity-60" />
                    )}
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                    <Link href={editHref} className="block min-w-0 flex-1 active:opacity-70">
                      <span className={cn('text-[10px] font-bold uppercase tracking-wide', badge.cls)}>
                        {badge.label}
                        {post.isBreaking ? ' · SON DAKİKA' : ''}
                      </span>
                      <p className="line-clamp-2 text-[14px] font-semibold leading-snug text-[rgb(var(--color-text))]">
                        {post.title}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-[rgb(var(--color-muted))]">
                        {getMobileCategoryLabel(post.categoryId ?? '')}
                        {when
                          ? ` · ${formatDistanceToNow(new Date(when), { locale: tr, addSuffix: true })}`
                          : ''}
                        {post.authorDisplayName ? ` · ${post.authorDisplayName}` : ''}
                      </p>
                    </Link>
                    <div className="flex min-w-0 shrink-0 items-center gap-1.5">
                      {isPending || needsReview ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleApprove(post)}
                          className="flex h-10 min-w-0 items-center justify-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white disabled:opacity-50"
                        >
                          <Check className="h-4 w-4 shrink-0" />
                          {needsReview ? 'İnceledim' : 'Onayla'}
                        </button>
                      ) : (
                        <Link
                          href={`/admin/news/${post.id}/edit`}
                          className="flex h-10 min-w-0 items-center justify-center gap-1 rounded-lg border border-[rgb(var(--color-border))] px-3 text-xs font-semibold text-[rgb(var(--color-text))]"
                        >
                          <Pencil className="h-3.5 w-3.5 shrink-0" />
                          Düzenle
                        </Link>
                      )}
                      {isPending && !needsReview ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => openReject(post)}
                          className="flex h-10 min-w-0 items-center justify-center gap-1 rounded-lg border border-red-300 px-3 text-xs font-bold text-red-700 disabled:opacity-50 dark:border-red-500/40 dark:text-red-300"
                        >
                          <X className="h-3.5 w-3.5 shrink-0" />
                          Reddet
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={busy}
                        aria-label="Daha fazla işlem"
                        onClick={() => setActionsPost(post)}
                        className="ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))] disabled:opacity-50 sm:ml-0"
                      >
                        <MoreHorizontal className="h-5 w-5" />
                      </button>
                    </div>
                  </div>
                </div>

                {needsFix(post) ? (
                  <div className="-mx-2 mt-2">
                    <SuggestionBox problems={problemsOf(post)} suggestion={ignored.has(post.id) ? null : suggestions[post.id] ?? null} onApply={(sg) => applySuggestion(post, sg)} onIgnore={() => { const sg = suggestions[post.id]; setIgnored((cur) => new Set(cur).add(post.id)); void auth.currentUser?.getIdToken().then((t) => sendGeoFeedback(sg, 'reject', t)).catch(() => undefined) }} />
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      )}

      {hasMore && !q.trim() ? (
        <button
          type="button"
          disabled={loadingMore}
          onClick={() => void load(false)}
          className="mt-4 flex h-12 w-full items-center justify-center rounded-xl border border-[rgb(var(--color-border))] text-sm font-semibold text-[rgb(var(--color-text))]"
        >
          {loadingMore ? 'Yükleniyor…' : 'Daha fazla'}
        </button>
      ) : null}

      {actionsPost ? (
        <ContentActionsSheet
          post={actionsPost}
          busy={actionId === actionsPost.id}
          canShare={newsHasShareImage(actionsPost)}
          onClose={() => setActionsPost(null)}
          onCategory={() => openCategory(actionsPost)}
          onApprove={() => void handleApprove(actionsPost)}
          onReject={() => openReject(actionsPost)}
          onShareStory={() => openShare(actionsPost, 'story')}
          onSharePost={() => openShare(actionsPost, 'post')}
          onShareReel={() => openShare(actionsPost, 'reel')}
          onShareVideoStory={() => openShare(actionsPost, 'video_story')}
          onToggleBreaking={() => void handleToggleBreaking(actionsPost)}
          onRemove={() => void handleRemove(actionsPost)}
        />
      ) : null}

      <MobileCategorySheet
        open={!!categoryPost}
        onClose={() => setCategoryPost(null)}
        categoryId={categoryPost?.categoryId ?? ''}
        onSelect={handleCategorySelect}
        saving={categorySaving}
      />

      {shareTarget ? (
        <MobileSocialShareSheet
          open
          mode={shareTarget.mode}
          postId={shareTarget.post.id}
          newsTitle={shareTarget.post.title ?? ""}
          isAlreadyPublished={
            shareTarget.mode === 'story'
              ? !!shareTarget.post.storyPublished
              : !!shareTarget.post.socialPublished
          }
          onClose={() => setShareTarget(null)}
          onDone={handleShareDone}
        />
      ) : null}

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

function ContentActionsSheet({
  post,
  busy,
  canShare,
  onClose,
  onCategory,
  onApprove,
  onReject,
  onShareStory,
  onSharePost,
  onShareReel,
  onShareVideoStory,
  onToggleBreaking,
  onRemove,
}: {
  post: AdminNewsItem
  busy: boolean
  canShare: boolean
  onClose: () => void
  onCategory: () => void
  onApprove: () => void
  onReject: () => void
  onShareStory: () => void
  onSharePost: () => void
  onShareReel: () => void
  onShareVideoStory: () => void
  onToggleBreaking: () => void
  onRemove: () => void
}) {
  const isPending = post.status === 'pending'
  const needsReview = post.needsReview === true
  const isPublished = post.status === 'published'
  const reviewHref = `/admin/approvals/${post.id}?source=${post.adminSource === 'newsDrafts' ? 'newsDrafts' : 'news'}`

  return (
    <div className="fixed inset-0 z-[70] lg:hidden">
      <button type="button" className="absolute inset-0 bg-black/45" aria-label="Kapat" onClick={onClose} />
      <div
        className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-[rgb(var(--color-card))] p-2"
        style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        role="dialog"
        aria-label="Haber işlemleri"
      >
        <div className="flex justify-center pt-2">
          <span className="h-1 w-10 rounded-full bg-[rgb(var(--color-border))]" />
        </div>
        <p className="truncate px-3 py-2 text-sm font-bold text-[rgb(var(--color-text))]">{post.title}</p>

        <button
          type="button"
          disabled={busy}
          onClick={onCategory}
          className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-[rgb(var(--color-text))] disabled:opacity-50"
        >
          <Tag className="h-4 w-4" />
          Kategori
        </button>

        {isPending || needsReview ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={onApprove}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-emerald-600 disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              {needsReview ? 'İnceledim' : 'Onayla'}
            </button>
            {isPending ? (
              <>
                <Link
                  href={reviewHref}
                  onClick={onClose}
                  className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-[rgb(var(--color-brand))]"
                >
                  <ExternalLink className="h-4 w-4" />
                  İncele
                </Link>
                <button
                  type="button"
                  disabled={busy}
                  onClick={onReject}
                  className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-red-600 disabled:opacity-50"
                >
                  <X className="h-4 w-4" />
                  Reddet
                </button>
              </>
            ) : null}
          </>
        ) : null}

        {isPublished ? (
          <>
            <button
              type="button"
              disabled={!canShare || busy}
              onClick={onShareStory}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-[rgb(var(--color-text))] disabled:opacity-40"
            >
              <Smartphone className="h-4 w-4" />
              Hikâye paylaş
            </button>
            <button
              type="button"
              disabled={!canShare || busy}
              onClick={onSharePost}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-[rgb(var(--color-text))] disabled:opacity-40"
            >
              <Share2 className="h-4 w-4" />
              Post paylaş
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onShareReel}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-[rgb(var(--color-text))] disabled:opacity-40"
            >
              <Clapperboard className="h-4 w-4" />
              Reels paylaş
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onShareVideoStory}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-[rgb(var(--color-text))] disabled:opacity-40"
            >
              <Film className="h-4 w-4" />
              Video hikâye paylaş
            </button>
            {post.adminSource === 'news' ? (
              <button
                type="button"
                disabled={busy}
                onClick={onToggleBreaking}
                className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-[rgb(var(--color-text))] disabled:opacity-40"
              >
                <Zap className="h-4 w-4" />
                {post.isBreaking ? 'Son dakikayı kapat' : 'Son dakika yap'}
              </button>
            ) : null}
            {post.slug ? (
              <a
                href={`/haber/${post.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onClose}
                className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-[rgb(var(--color-text))]"
              >
                <ExternalLink className="h-4 w-4" />
                Önizle
              </a>
            ) : null}
          </>
        ) : null}

        <Link
          href={`/admin/news/${post.id}/edit`}
          onClick={onClose}
          className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-[rgb(var(--color-text))]"
        >
          <Pencil className="h-4 w-4" />
          Düzenle
        </Link>

        <button
          type="button"
          disabled={busy}
          onClick={onRemove}
          className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-red-600 disabled:opacity-50"
        >
          <Trash2 className="h-4 w-4" />
          Sil
        </button>
      </div>
    </div>
  )
}
