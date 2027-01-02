'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { AlertTriangle, CheckCircle2, Clapperboard, Clock, Newspaper, PenLine, Send, type LucideIcon } from 'lucide-react'
import { auth } from '@/lib/firebase/auth'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { useMobileAdmin } from './MobileAdminContext'
import { db, Collections } from '@/lib/firebase/firestore'
import {
  collection, query, where, orderBy, limit, onSnapshot,
} from 'firebase/firestore'
import { formatDistanceToNow } from 'date-fns'
import { tr } from 'date-fns/locale'
import { getCategoryLabel } from '@/lib/newsMapper'
import { cn } from '@/lib/utils'
import { isScopedEditorSession } from '@/lib/cms/staffScopeClient'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { MobileJobCard } from './MobileJobCard'
import { M_CARD, MRow, MSection } from './mobileUi'
import { useMyJobs } from './useMyJobs'
import { countVisiblePendingApprovals } from '@/services/adminNewsService'
import { UI_OS_FIXTURE } from '@/lib/dev/uiOsFixture'
import { uiOsFixtureDashboardStats, uiOsFixtureLiveEvents } from '@/lib/dev/uiOsFixtureDashboard'

/** UI-OS-1 fikstür (yalnız dev): canlı akış → mobil kart satırları. Production'da çağrılmaz. */
function fixtureFeed(kind: 'pending' | 'published', n: number): FeedItem[] {
  return uiOsFixtureLiveEvents()
    .filter((e) => (kind === 'pending' ? e.kind === 'pending' : e.kind !== 'pending'))
    .slice(0, n)
    .map((e) => ({ id: e.id, title: e.title, source: e.source, categoryId: e.categoryId, createdAt: e.createdAt, image: '', href: e.href, kind }))
}

function tsToMs(val: unknown): number {
  if (typeof val === 'number') return val
  if (val && typeof val === 'object' && 'toMillis' in val) return (val as { toMillis(): number }).toMillis()
  if (val && typeof val === 'object' && 'seconds' in val) return (val as { seconds: number }).seconds * 1000
  return 0
}

interface FeedItem {
  id: string
  title: string
  source: string
  categoryId: string
  createdAt: number
  image?: string
  href: string
  kind: 'pending' | 'published'
}

export function MobileHome() {
  const { can } = useCmsAuth()
  const { setPendingBadge, rawCount, setRawCount } = useMobileAdmin()
  const { jobs, failed: jobsFailed } = useMyJobs()
  const [pendingCount, setPendingCount] = useState<number | null>(null)
  const [refreshing, setRefreshing] = useState(true)
  const [rawFailed, setRawFailed] = useState(false)
  const [uncertainFailed, setUncertainFailed] = useState(false)
  const [uncertainCount, setUncertainCount] = useState<number | null>(null)
  const [published, setPublished] = useState<FeedItem[] | null>(null)
  // UI-OS-1: okunamayan veri «yok» ya da «0» diye gösterilmez
  const [countsFailed, setCountsFailed] = useState(false)
  const [publishedIssue, setPublishedIssue] = useState(false)

  const refreshCounts = useCallback(async () => {
    // UI-OS-1 fikstür (yalnız dev): Firestore yerine temsili sayılar — production build bu dalı siler
    if (process.env.NODE_ENV === 'development' && UI_OS_FIXTURE) {
      const fx = uiOsFixtureDashboardStats()
      setPendingCount(fx.pendingReview)
      setPendingBadge(fx.pendingReview ?? 0)
      setCountsFailed(false)
      setRefreshing(false)
      return
    }
    setRefreshing(true)
    const pending = await countVisiblePendingApprovals().catch(() => null)
    if (pending != null) {
      setPendingCount(pending)
      setPendingBadge(pending)
    }
    setCountsFailed(pending == null)
    setRefreshing(false)
  }, [setPendingBadge])

  useEffect(() => {
    void refreshCounts()
    const id = window.setInterval(() => { if (!document.hidden) void refreshCounts() }, 120_000)
    return () => window.clearInterval(id)
  }, [refreshCounts])

  // Ham haber sayısı: listeyle aynı uç nokta, tek satırlık okuma; yalnız ekran açılınca.
  const canRaw = can('news:read') && !isScopedEditorSession()
  useEffect(() => {
    if (!canRaw) return
    let alive = true
    void reelsCall<{ total?: number }>('GET', '/api/admin/crawler/articles?queue=active&page=1&pageSize=1').then((r) => {
      if (!alive) return
      if (r.ok && typeof r.data.total === 'number') setRawCount(r.data.total)
      setRawFailed(!r.ok)
    })
    return () => {
      alive = false
    }
  }, [canRaw, setRawCount])

  // Shares whose platform result is unknown (central managers only; read once, never polled).
  const isManager = can('system:settings')
  useEffect(() => {
    if (!isManager) return
    if (process.env.NODE_ENV === 'development' && UI_OS_FIXTURE) {
      setUncertainCount(2)
      return
    }
    let alive = true
    void (async () => {
      try {
        const token = (await auth.currentUser?.getIdToken()) ?? ''
        if (!token) return
        const res = await fetch('/api/admin/social/publish-records', { headers: { Authorization: `Bearer ${token}` } })
        if (!res.ok) {
          if (alive) setUncertainFailed(true)
          return
        }
        const data = (await res.json().catch(() => null)) as { records?: unknown[]; total?: number } | null
        // K43: same count as the desk/overview (`total`), not the capped page length.
        if (alive && typeof data?.total === 'number') setUncertainCount(data.total)
        else if (alive && Array.isArray(data?.records)) setUncertainCount(data!.records!.length)
      } catch {
        if (alive) setUncertainFailed(true)
      }
    })()
    return () => {
      alive = false
    }
  }, [isManager])

  useEffect(() => {
    if (process.env.NODE_ENV === 'development' && UI_OS_FIXTURE) {
      setPublished(fixtureFeed('published', 5))
      return
    }
    const q = query(
      collection(db, Collections.NEWS),
      where('status', '==', 'published'),
      orderBy('createdAt', 'desc'),
      limit(5)
    )
    return onSnapshot(
      q,
      (snap) => {
        setPublishedIssue(snap.empty && snap.metadata.fromCache)
        setPublished(
          snap.docs.map((d) => {
            const data = d.data()
            return {
              id: d.id,
              title: (data.title as string) ?? '',
              source: (data.source as string) ?? '',
              categoryId: (data.categoryId as string) ?? '',
              createdAt: tsToMs(data.createdAt),
              image: (data.imageUrl as string) || (data.coverImageUrl as string) || '',
              href: `/admin/news/${d.id}/edit`,
              kind: 'published' as const,
            }
          })
        )
      },
      () => {
        setPublished([])
        setPublishedIssue(true)
      }
    )
  }, [])

  const running = jobs ? jobs.filter((j) => j.status === 'running') : null
  const failedJobs = jobs ? jobs.filter((j) => j.status === 'failed') : []
  const uncertain = uncertainCount ?? 0
  const pending = pendingCount ?? 0
  const nothingToDo = pendingCount === 0 && !uncertain && !failedJobs.length
  // Sayılar gelene kadar iki satırlık yer ayrılır; veri gelince alttaki liste kaymaz.
  const todoLoading = (pendingCount === null && !countsFailed) || (isManager && uncertainCount === null && !uncertainFailed)
  const today = new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 p-4">
      <section aria-label="Durum">
        <p className="mb-2 flex justify-between gap-3 text-[13px] text-[rgb(var(--color-muted))]" role="status">
          <span>{today}</span>
          {refreshing ? <span>Güncelleniyor…</span> : null}
        </p>
        <div className="grid grid-cols-2 gap-2.5">
          {canRaw ? <StatTile href="/admin/news?filter=raw" label="Ham haber" value={rawCount} failed={rawFailed} tone="brand" /> : null}
          <StatTile href="/admin/news?filter=pending" label="Onay bekliyor" value={pendingCount} failed={countsFailed} tone={pending ? 'warn' : undefined} />
          <StatTile href="/admin/gorev-merkezi" label="Üretim sürüyor" value={running ? running.length : null} failed={jobsFailed} tone={running?.length ? 'info' : undefined} />
          {isManager ? <StatTile href="/admin/social/shares#belirsiz" label="Sonuç belirsiz" value={uncertainCount} failed={uncertainFailed} tone={uncertain ? 'warn' : undefined} /> : null}
        </div>
      </section>

      <MSection title="Hızlı işlemler">
        <div className="grid grid-cols-2 gap-2.5">
          {canRaw ? <QuickTile href="/admin/news?filter=raw" icon={Newspaper} title="Ham haber" desc="AI ile yaz" /> : null}
          {can('news:create') ? <QuickTile href="/admin/news/create" icon={PenLine} title="Yeni haber" desc="Kendin yaz" /> : null}
          {can('social:view') ? <QuickTile href="/admin/news?filter=published" icon={Send} title="Haber paylaş" desc="Haberi ve türü seç" /> : null}
          {can('social:view') || can('video:read') ? <QuickTile href="/admin/video" icon={Clapperboard} title="Stüdyo" desc="Video ve projeler" /> : null}
        </div>
      </MSection>

      <MSection title="İlgilenmen gerekenler" action={<Link href="/admin/gorev-merkezi" className="-my-2 flex min-h-11 items-center text-[14px] font-medium text-[rgb(var(--text-link))]">Bütün işler</Link>}>
        <div className={cn('space-y-2', todoLoading && 'min-h-[128px]')} aria-busy={todoLoading || undefined}>
          {uncertain ? <MRow href="/admin/social/shares#belirsiz" icon={AlertTriangle} tone="warn" title={`${uncertain} paylaşımın sonucu belirsiz`} desc="Platformda kontrol et, yeniden gönderme" /> : null}
          {pending ? <MRow href="/admin/news?filter=pending" icon={Clock} tone="warn" title={`${pending} haber onay bekliyor`} desc="İncele ve yayımla" /> : null}
          {failedJobs.slice(0, 3).map((j) => <MRow key={j.jobId} href={j.href} icon={AlertTriangle} tone="err" title={j.subtitle ?? j.label} desc={j.error ?? `${j.label} tamamlanamadı`} />)}
          {countsFailed ? <p role="alert" className="text-[14px] text-[rgb(var(--color-muted))]">Onay sayısı okunamadı. Bekleyen haber olabilir.</p> : null}
          {nothingToDo ? <p className="flex items-center gap-2 text-[15px] text-[rgb(var(--color-muted))]"><CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-[#39B98A]" aria-hidden /> Bekleyen iş yok.</p> : null}
        </div>
      </MSection>

      {running?.length ? (
        <MSection title="Süren işler">
          <div className="space-y-2">{running.slice(0, 3).map((j) => <MobileJobCard key={j.jobId} job={j} />)}</div>
        </MSection>
      ) : null}

      <FeedSection title="Son yayınlananlar" items={published} empty={publishedIssue ? 'Haberler okunamadı.' : 'Yayınlanmış haber yok.'} more={{ href: '/admin/news?filter=published', label: 'Tümü' }} canShare={can('social:view')} />
    </div>
  )
}

function StatTile({ href, label, value, failed, tone }: { href: string; label: string; value: number | null; failed?: boolean; tone?: 'warn' | 'info' | 'brand' }) {
  return (
    <Link href={href} className={cn(M_CARD, 'flex min-h-20 flex-col justify-center px-3 py-2.5 active:bg-[rgb(var(--color-surface))]')}>
      <span className={cn('text-[24px] font-semibold leading-tight tabular-nums', tone === 'warn' ? 'text-amber-700 dark:text-[#EDB64F]' : tone === 'info' ? 'text-[rgb(var(--text-link))]' : tone === 'brand' ? 'text-[rgb(var(--m-nav-active))]' : 'text-[rgb(var(--color-text))]')}>
        {value == null ? '—' : value.toLocaleString('tr-TR')}
      </span>
      <span className="text-[13px] text-[rgb(var(--color-muted))]">{label}{value == null && failed ? ' · okunamadı' : ''}</span>
    </Link>
  )
}

function QuickTile({ href, icon: Icon, title, desc }: { href: string; icon: LucideIcon; title: string; desc: string }) {
  return (
    <Link href={href} prefetch={href === '/admin/video' ? false : undefined} className={cn(M_CARD, 'flex min-h-24 flex-col justify-center gap-1.5 px-3 py-2.5 active:bg-[rgb(var(--color-surface))]')}>
      <Icon className="h-6 w-6 shrink-0 text-[rgb(var(--text-link))]" aria-hidden />
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold leading-snug text-[rgb(var(--color-text))]">{title}</span>
        <span className="block text-[13px] leading-snug text-[rgb(var(--color-muted))]">{desc}</span>
      </span>
    </Link>
  )
}

function FeedSection({ title, items, empty, more, canShare }: { title: string; items: FeedItem[] | null; empty: string; more: { href: string; label: string }; canShare: boolean }) {
  return (
    <MSection title={title} action={<Link href={more.href} className="-my-2 flex min-h-11 items-center text-[14px] font-medium text-[rgb(var(--text-link))]">{more.label}</Link>}>
      {items === null ? <p role="status" className="text-[15px] text-[rgb(var(--color-muted))]">Yükleniyor…</p> : null}
      {items?.length === 0 ? <p className="text-[15px] text-[rgb(var(--color-muted))]">{empty}</p> : null}
      <div className="space-y-2">
        {items?.map((item) => (
          <article key={item.id} className={cn(M_CARD, 'flex items-center gap-3 p-3')}>
            <Link href={item.href} className="flex min-h-11 min-w-0 flex-1 items-center gap-3">
              {item.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.image} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-lg bg-[rgb(var(--color-surface))] object-cover" />
              ) : null}
              <span className="min-w-0">
                <span className="line-clamp-2 text-[15px] font-medium leading-snug text-[rgb(var(--color-text))]">{item.title}</span>
                <span className="mt-0.5 block text-[13px] text-[rgb(var(--color-muted))]">
                  {[getCategoryLabel(item.categoryId), item.createdAt ? formatDistanceToNow(new Date(item.createdAt), { locale: tr, addSuffix: true }) : null].filter(Boolean).join(' · ')}
                </span>
              </span>
            </Link>
            {canShare ? (
              <Link href={`/admin/news/${item.id}/paylas`} aria-label={`Paylaş: ${item.title}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text))]">
                <Send className="h-5 w-5" aria-hidden />
              </Link>
            ) : null}
          </article>
        ))}
      </div>
    </MSection>
  )
}
