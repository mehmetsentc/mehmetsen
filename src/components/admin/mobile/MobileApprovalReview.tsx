'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, X, Pencil, MoreHorizontal } from 'lucide-react'
import { stripHtmlToNewsPlainText } from '@/lib/stripHtmlToNewsPlainText'
import { UI_OS_FIXTURE } from '@/lib/dev/uiOsFixture'
import { uiOsFixtureNewsDoc } from '@/lib/dev/uiOsFixtureNews'
import { doc, getDoc, collection, query, where, orderBy, limit, getDocs } from 'firebase/firestore'
import { db, Collections } from '@/lib/firebase/firestore'
import { AdminActionError, adminNewsService, type AdminNewsSource } from '@/services/adminNewsService'
import { getMobileCategoryLabel, updateNewsCategory } from '@/lib/mobileAdminCategory'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { cn } from '@/lib/utils'
import { MobileCategorySheet } from './MobileCategorySheet'
import { M_CARD, M_PRIMARY, M_SECONDARY, MSheet } from './mobileUi'
import { readReviewQueue, reviewHref, reviewProgress, type ReviewRef } from './reviewQueue'

interface ReviewDoc {
  id: string
  title: string
  summary: string
  content: string
  source: string
  categoryId: string
  image?: string
  isBreaking?: boolean
  confidenceScore?: number
  seoTitle?: string
  seoDescription?: string
  slug?: string
  /** Okunan sürüm: onay bu sürüme verilir */
  seenAt?: number | null
  /** Açıldığında zaten karara bağlanmış taslak */
  decided?: 'approved' | 'rejected' | null
}

const READ_TIMEOUT_MS = 15_000
/** Bağlantı yokken Firestore okuması bitmez; süre dolunca ekran «yeniden dene» der. */
const withTimeout = <T,>(p: Promise<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('read_timeout')), READ_TIMEOUT_MS)
    p.then(resolve, reject).finally(() => clearTimeout(t))
  })

export function MobileApprovalReview({ id }: { id: string }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const sourceParam = searchParams.get('source')
  const source: AdminNewsSource = sourceParam === 'news' ? 'news' : sourceParam === 'newsQueue' ? 'newsQueue' : 'newsDrafts'
  const rapid = searchParams.get('mode') === 'rapid'
  const { can } = useCmsAuth()

  const [docData, setDocData] = useState<ReviewDoc | null>(null)
  const [queue, setQueue] = useState<ReviewRef[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  /** Onay/red sonucu kesinleşmediyse haber ekranda kalır, neden burada yazar. */
  const [problem, setProblem] = useState<{ text: string; stale: boolean; done: boolean } | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [categoryOpen, setCategoryOpen] = useState(false)
  const [categorySaving, setCategorySaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setLoadError(false)
      setProblem(null)
      try {
        if (source === 'newsQueue') {
          const snap = await withTimeout(getDoc(doc(db, Collections.NEWS_QUEUE, id)))
          if (!snap.exists() || cancelled) {
            if (!cancelled) setDocData(null)
            return
          }
          const data = snap.data()
          const input = (data.input ?? {}) as Record<string, unknown>
          setDocData({
            id: snap.id,
            title: String(input.originalTitle ?? '').trim() || 'Başlıksız',
            summary: String(input.originalSummary ?? '').trim(),
            content: stripHtmlToNewsPlainText(String(input.originalContent ?? '')).trim(),
            source: String(input.sourceLabel ?? data.workerId ?? ''),
            categoryId: String(input.forcedCategoryId ?? ''),
            image: String(input.imageUrl ?? ''),
            isBreaking: Boolean(input.isBreaking),
            confidenceScore: undefined,
            seoTitle: '',
            seoDescription: '',
            slug: '',
          })
        } else {
          const col = source === 'newsDrafts' ? 'newsDrafts' : Collections.NEWS
          // UI-OS-1 görsel test fikstürü (yalnız next dev + demo projesi; production derlemesinde ölü kod)
          const fixture = process.env.NODE_ENV === 'development' && UI_OS_FIXTURE ? uiOsFixtureNewsDoc(id) : null
          const snap = fixture ? null : await withTimeout(getDoc(doc(db, col, id)))
          if (cancelled) return
          if (snap && !snap.exists()) return setDocData(null)
          const data = (fixture ?? snap!.data()) as Record<string, unknown>
          setDocData({
            id,
            title: (data.title as string) ?? '',
            summary: (data.summary as string) || (data.spot as string) || '',
            content: stripHtmlToNewsPlainText((data.content as string) || (data.description as string) || ''),
            source: (data.source as string) ?? '',
            categoryId: (data.categoryId as string) || (data.category as string) || '',
            image: (data.imageUrl as string) || (data.thumbnail as string) || (data.coverImageUrl as string) || '',
            isBreaking: Boolean(data.isBreaking),
            confidenceScore: data.confidenceScore as number | undefined,
            seoTitle: (data.seoTitle as string) || '',
            seoDescription: (data.seoDescription as string) || '',
            slug: (data.slug as string) || '',
            seenAt: source === 'newsDrafts' && typeof data.updatedAt === 'number' ? data.updatedAt : null,
            decided: source === 'newsDrafts' && (data.draftStatus === 'approved' || data.draftStatus === 'rejected') ? data.draftStatus : null,
          })
        }
      } catch {
        // Okuma hatası «haber yok» değildir: ayrı gösterilir.
        if (!cancelled) {
          setDocData(null)
          setLoadError(true)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [id, source, attempt])

  useEffect(() => {
    if (!rapid && source !== 'newsDrafts') return
    const listed = rapid ? readReviewQueue() : []
    if (reviewProgress(listed, id, source)) return setQueue(listed) // listeden başlatıldı: sıra listeyle aynı
    void getDocs(
      query(
        collection(db, 'newsDrafts'),
        where('draftStatus', '==', 'pending_review'),
        orderBy('createdAt', 'desc'),
        limit(80)
      )
    ).then((snap) =>
      setQueue(
        snap.docs
          .filter((d) => {
            const data = d.data()
            return data.isDuplicate !== true && data.categoryId !== 'tekrarlayan'
          })
          .map((d) => ({ id: d.id, source: 'newsDrafts' as const }))
      )
    ).catch((err) => console.warn('[onay] sıradaki haberler okunamadı; tek haber incelemesi sürer', err))
  }, [rapid, source, id])

  const progress = useMemo(() => reviewProgress(queue, id, source), [queue, id, source])

  function flash(msg: string) {
    setToast(msg)
    window.setTimeout(() => setToast(null), 1800)
  }

  /** Sunucu sonucu kesinleşmeden haber «onaylandı» sayılmaz ve sıradakine geçilmez. */
  function showProblem(e: unknown, fallback: string) {
    const code = e instanceof AdminActionError ? e.code : null
    const offline = !(e instanceof AdminActionError) && e instanceof TypeError
    setProblem({
      text: offline
        ? 'Bağlantı koptu, sonuç öğrenilemedi. Yeniden denemek güvenli: aynı haber ikinci kez yayımlanmaz.'
        : e instanceof Error && e.message ? e.message : fallback,
      stale: code === 'draft_changed' || code === 'approval_in_progress',
      done: code === 'already_approved',
    })
  }

  async function goNextOrList() {
    if (progress?.next) {
      router.replace(reviewHref(progress.next, rapid))
      return
    }
    router.replace('/admin/news?filter=pending')
  }

  async function onApprove() {
    if (!can('news:publish') && !can('news:edit')) {
      flash('Onay yetkiniz yok')
      return
    }
    if (busy) return
    setBusy(true)
    setProblem(null)
    try {
      await adminNewsService.approve(id, source, docData?.seenAt)
      flash('Haber yayımlandı')
      await goNextOrList()
    } catch (e) {
      showProblem(e, 'Onay başarısız')
    } finally {
      setBusy(false)
    }
  }

  async function onCategorySelect(categoryId: string) {
    if (!docData || categoryId === docData.categoryId) {
      setCategoryOpen(false)
      return
    }
    const prev = docData.categoryId
    setCategorySaving(true)
    setDocData({ ...docData, categoryId })
    try {
      await updateNewsCategory(id, categoryId)
      flash('Kategori güncellendi')
      setCategoryOpen(false)
    } catch (e) {
      setDocData((d) => (d ? { ...d, categoryId: prev } : d))
      flash(e instanceof Error ? e.message : 'Kategori güncellenemedi')
    } finally {
      setCategorySaving(false)
    }
  }

  async function onReject(reason?: string) {
    if (busy) return
    setBusy(true)
    setProblem(null)
    setRejectOpen(false)
    try {
      await adminNewsService.reject(id, source, reason, docData?.seenAt)
      flash('Haber reddedildi')
      await goNextOrList()
    } catch (e) {
      showProblem(e, 'Red başarısız')
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return <div className="p-4"><div className="h-64 animate-pulse rounded-2xl bg-[rgb(var(--color-border))]" /></div>
  }

  if (loadError) {
    return (
      <div role="alert" className="px-4 py-16 text-center">
        <p className="text-sm text-[rgb(var(--color-text))]">Haber okunamadı. Bağlantı ya da yetki sorunu olabilir.</p>
        <button type="button" onClick={() => setAttempt((n) => n + 1)} className="mt-3 text-sm font-semibold text-[rgb(var(--color-brand))]">
          Yeniden dene
        </button>
      </div>
    )
  }

  if (!docData) {
    return (
      <div className="px-4 py-16 text-center">
        <p className="text-sm text-[rgb(var(--color-muted))]">Haber bulunamadı.</p>
        <Link href="/admin/approvals" className="mt-3 inline-block text-sm font-semibold text-[rgb(var(--color-brand))]">
          Kuyruğa dön
        </Link>
      </div>
    )
  }

  const seoOk = Boolean(docData.seoTitle || docData.title)
  const descOk = Boolean(docData.seoDescription || docData.summary)
  const imageOk = Boolean(docData.image)

  return (
    <div className="flex min-h-full flex-col">
      <header
        className="sticky top-0 z-20 flex items-center gap-2 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]/95 px-2 py-2 backdrop-blur"
        style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}
      >
        <button
          type="button"
          onClick={() => router.push('/admin/news?filter=pending')}
          className="flex h-11 w-11 items-center justify-center rounded-xl"
          aria-label="Geri"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[18px] font-semibold text-[rgb(var(--color-text))]">Tam ekran haber onayı</h1>
        </div>
        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          className="flex h-11 w-11 items-center justify-center rounded-xl"
          aria-label="Diğer"
        >
          <MoreHorizontal className="h-5 w-5" />
        </button>
      </header>

      <div className="mx-auto w-full max-w-2xl flex-1 space-y-3 px-4 pb-40 pt-3">
        {progress ? (
          <div className="flex min-h-11 items-center justify-between text-[15px]">
            <span className="font-semibold">{progress.current} / {progress.total} haber</span>
            {progress.next ? <button type="button" className="-mr-2 px-2 font-medium text-[rgb(var(--text-link))]" onClick={() => router.replace(reviewHref(progress.next, rapid))}>Sonraki →</button> : null}
          </div>
        ) : null}
        {docData.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={docData.image} alt="Haber görseli" className="aspect-video w-full rounded-xl object-cover" />
        ) : null}
        <div>
          <button type="button" onClick={() => setCategoryOpen(true)} disabled={categorySaving} className="-mx-2 flex min-h-11 items-center px-2 text-[13px] font-medium text-[rgb(var(--color-muted))] disabled:opacity-60">
            {docData.isBreaking ? 'Son dakika · ' : ''}{getMobileCategoryLabel(docData.categoryId) || 'Kategori seç'} · <span className="ml-1 text-[rgb(var(--text-link))]">değiştir</span>
          </button>
          <h2 className="text-[20px] font-semibold leading-snug text-[rgb(var(--color-text))]">{docData.title}</h2>
        </div>
        {docData.summary ? (
          <section className={cn(M_CARD, 'p-3')}>
            <h3 className="text-[15px] font-semibold">Spot</h3>
            <p className="mt-1 text-[15px] leading-relaxed text-[rgb(var(--color-muted))]">{docData.summary}</p>
          </section>
        ) : null}
        <section className={cn(M_CARD, 'p-3')}>
          <h3 className="text-[15px] font-semibold">Haber metni</h3>
          {/* Metnin tamamı: editör sonunu görmeden onaylamasın. «##» satırları ara başlıktır. */}
          <div className="mt-1 space-y-3 text-[15px] leading-relaxed text-[rgb(var(--color-text))] [overflow-wrap:anywhere]">
            {(docData.content || '').split(/\n+/).map((line, i) => {
              const heading = /^#{1,6}\s+(.+)$/.exec(line.trim())
              if (heading) return <h4 key={i} className="pt-1 text-[16px] font-semibold">{heading[1]}</h4>
              return line.trim() ? <p key={i}>{line}</p> : null
            })}
          </div>
        </section>
        <section className="rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-3">
          <h3 className="text-[15px] font-semibold text-[rgb(var(--text-link))]">Editoryal kontrol</h3>
          <p className="mt-0.5 text-[14px]">Kaynak: {docData.source || 'belirtilmemiş'}</p>
          <div className="mt-2 flex flex-wrap gap-2 text-[13px] font-medium">
            <Flag ok={Boolean(docData.source)} label="Kaynak" />
            <Flag ok={seoOk} label="Başlık" />
            <Flag ok={descOk} label="Açıklama" />
            <Flag ok={imageOk} label="Görsel" />
          </div>
          <p className="mt-2 text-[13px] text-[rgb(var(--color-muted))]">Tarih, il, görsel hakkı ve tekrar kontrolünü sen yaparsın.</p>
        </section>
        {docData.decided !== 'approved' && !problem?.done ? <button type="button" disabled={busy} onClick={() => setMenuOpen(true)} className={cn(M_SECONDARY, 'w-full')}>Düzelt / reddet</button> : null}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-4 pt-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        {problem || docData.decided ? (
          <div role="alert" className="mx-auto mb-2 flex max-w-2xl flex-wrap items-center justify-between gap-2 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-3 text-[14px]">
            <p className={cn('min-w-0 flex-1', problem && !problem.done ? 'text-red-700 dark:text-red-300' : 'text-[rgb(var(--color-text))]')}>
              {problem?.text ?? (docData.decided === 'approved' ? 'Bu haber daha önce onaylanmış ve yayımlanmış.' : 'Bu haber daha önce reddedilmiş. Onaylarsanız yayımlanır.')}
            </p>
          </div>
        ) : null}
        {docData.decided === 'approved' || problem?.done ? (
          <button type="button" onClick={() => void goNextOrList()} className={cn(M_PRIMARY, 'mx-auto flex w-full max-w-2xl')}>{progress?.next ? 'Sıradaki habere geç' : 'Onay listesine dön'}</button>
        ) : problem?.stale ? (
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className={cn(M_PRIMARY, 'mx-auto flex w-full max-w-2xl')}>Son hâlini getir</button>
        ) : <>
        <p className="mx-auto mb-1.5 max-w-2xl text-[13px] text-[rgb(var(--color-muted))]">Onay haberi web sitesinde yayımlar; sosyal medyada paylaşmaz.</p>
        <button type="button" disabled={busy} onClick={() => void onApprove()} className={cn(M_PRIMARY, 'mx-auto flex w-full max-w-2xl')}>{busy ? 'Yayımlanıyor…' : problem ? 'Yeniden dene' : progress?.next ? 'Onayla ve sıradakine geç' : 'Onayla ve yayımla'}</button></>}
      </div>

      {menuOpen ? (
        <MSheet title="Düzelt / reddet" onClose={() => setMenuOpen(false)}>
          <div className="divide-y divide-[rgb(var(--color-border))]">
            <Link href={`/admin/news/${id}/edit?from=approvals&source=${source}${rapid ? '&mode=rapid' : ''}`} className="flex min-h-12 items-center gap-3 text-[15px] font-medium"><Pencil className="h-5 w-5" aria-hidden /> Haberi düzenle</Link>
            <button type="button" className="flex min-h-12 w-full items-center gap-3 text-left text-[15px] font-medium text-red-700 dark:text-red-300" onClick={() => { setMenuOpen(false); setRejectOpen(true) }}><X className="h-5 w-5" aria-hidden /> Reddet</button>
          </div>
        </MSheet>
      ) : null}

      {rejectOpen ? (
        <div className="fixed inset-0 z-50">
          <button type="button" className="absolute inset-0 bg-black/45" onClick={() => setRejectOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 space-y-2 rounded-t-2xl bg-[rgb(var(--color-card))] p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <p className="text-sm font-bold text-[rgb(var(--color-text))]">Reddetme nedeni</p>
            {['Kaynak yetersiz', 'Tekrar haber', 'İçerik hatalı', 'Görsel uygun değil', 'Diğer'].map((reason) => (
              <button
                key={reason}
                type="button"
                disabled={busy}
                onClick={() => void onReject(reason)}
                className="flex min-h-11 w-full items-center rounded-xl border border-[rgb(var(--color-border))] px-3 text-left text-sm font-medium text-[rgb(var(--color-text))]"
              >
                {reason}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <MobileCategorySheet
        open={categoryOpen}
        onClose={() => setCategoryOpen(false)}
        categoryId={docData.categoryId}
        onSelect={onCategorySelect}
        saving={categorySaving}
        title="Kategori değiştir"
      />

      {toast ? (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-50 flex justify-center px-4">
          <div className="rounded-full bg-[rgb(var(--color-text))] px-4 py-2 text-xs font-semibold text-[rgb(var(--color-card))] shadow-lg">
            {toast}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function Flag({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className={cn('rounded-md px-2 py-1', ok ? 'bg-emerald-500/10 text-emerald-800 dark:text-[#39B98A]' : 'bg-amber-500/10 text-amber-800 dark:text-[#EDB64F]')}>
      {label}: {ok ? 'var' : 'eksik'}
    </span>
  )
}
