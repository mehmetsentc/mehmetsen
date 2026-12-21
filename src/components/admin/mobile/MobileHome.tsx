'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import {
  AlertTriangle, Clock, Zap, Plus, Bot, ChevronRight,
  CheckCircle2, Clapperboard,
} from 'lucide-react'
import { auth } from '@/lib/firebase/auth'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { useMobileAdmin } from './MobileAdminContext'
import { db, Collections } from '@/lib/firebase/firestore'
import {
  collection, query, where, orderBy, limit, onSnapshot, getCountFromServer, Timestamp,
} from 'firebase/firestore'
import { formatDistanceToNow } from 'date-fns'
import { tr } from 'date-fns/locale'
import { getCategoryLabel } from '@/lib/newsMapper'
import { cn } from '@/lib/utils'
import { countVisiblePendingApprovals, isDuplicateNewsData } from '@/services/adminNewsService'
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
  const { user, roleLabel, can } = useCmsAuth()
  const { setPendingBadge } = useMobileAdmin()
  const [pendingCount, setPendingCount] = useState<number | null>(null)
  const [breakingCount, setBreakingCount] = useState<number | null>(null)
  const [todayCount, setTodayCount] = useState<number | null>(null)
  const [uncertainCount, setUncertainCount] = useState<number | null>(null)
  const [incoming, setIncoming] = useState<FeedItem[]>([])
  const [published, setPublished] = useState<FeedItem[]>([])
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
      setBreakingCount(uiOsFixtureLiveEvents().filter((e) => e.kind === 'breaking').length)
      setTodayCount(fx.publishedToday)
      return
    }
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    // orderBy desc so the count uses the existing (status ↑, createdAt ↓) index.
    const [pending, breakingSnap, todaySnap] = await Promise.all([
      countVisiblePendingApprovals().catch(() => null),
      getCountFromServer(
        query(collection(db, Collections.NEWS), where('isBreaking', '==', true), where('status', '==', 'published'))
      ).catch(() => null),
      getCountFromServer(
        query(collection(db, Collections.NEWS), where('status', '==', 'published'), where('createdAt', '>=', Timestamp.fromDate(start)), orderBy('createdAt', 'desc'))
      ).catch(() => null),
    ])
    if (pending != null) {
      setPendingCount(pending)
      setPendingBadge(pending)
    }
    setCountsFailed(pending == null)
    setBreakingCount(breakingSnap ? breakingSnap.data().count : null)
    setTodayCount(todaySnap ? todaySnap.data().count : null)
  }, [setPendingBadge])

  useEffect(() => {
    void refreshCounts()
    const id = window.setInterval(() => void refreshCounts(), 120_000)
    return () => window.clearInterval(id)
  }, [refreshCounts])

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
        if (!res.ok) return
        const data = (await res.json().catch(() => null)) as { records?: unknown[]; total?: number } | null
        // K43: same count as the desk/overview (`total`), not the capped page length.
        if (alive && typeof data?.total === 'number') setUncertainCount(data.total)
        else if (alive && Array.isArray(data?.records)) setUncertainCount(data!.records!.length)
      } catch {
        // not a manager / offline
      }
    })()
    return () => {
      alive = false
    }
  }, [isManager])

  useEffect(() => {
    if (process.env.NODE_ENV === 'development' && UI_OS_FIXTURE) {
      setIncoming(fixtureFeed('pending', 3))
      return
    }
    const q = query(
      collection(db, 'newsDrafts'),
      where('draftStatus', '==', 'pending_review'),
      orderBy('createdAt', 'desc'),
      limit(3)
    )
    return onSnapshot(
      q,
      (snap) => {
        setIncoming(
          snap.docs
            .filter((d) => !isDuplicateNewsData(d.data()))
            .map((d) => {
              const data = d.data()
              return {
                id: d.id,
                title: (data.title as string) ?? '',
                source: (data.source as string) ?? '',
                categoryId: (data.categoryId as string) ?? '',
                createdAt: tsToMs(data.createdAt),
                image: (data.imageUrl as string) || (data.thumbnail as string) || '',
                href: `/admin/approvals/${d.id}?source=newsDrafts`,
                kind: 'pending' as const,
              }
            })
        )
      },
      () => setIncoming([])
    )
  }, [])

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

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Günaydın' : hour < 18 ? 'İyi günler' : 'İyi akşamlar'
  const firstName = user?.displayName?.split(' ')[0] ?? 'Editör'
  const today = new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })
  const pending = pendingCount ?? 0
  const uncertain = uncertainCount ?? 0
  const breaking = breakingCount ?? 0
  const allClear = pendingCount != null && pending === 0 && uncertain === 0

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 px-4 py-4">
      <section>
        <p className="text-xl font-bold tracking-tight text-[rgb(var(--color-text))]">
          {greeting}, {firstName}
        </p>
        <p className="mt-0.5 text-sm capitalize text-[rgb(var(--color-muted))]">
          {roleLabel} · {today}
        </p>
      </section>

      <section aria-labelledby="m-priority" className="overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
        <div className="flex items-center justify-between gap-2 border-b border-[rgb(var(--color-border))] px-4 py-3">
          <h2 id="m-priority" className="flex min-w-0 items-center gap-2 text-[14px] font-bold text-[rgb(var(--color-text))]">
            <span className={cn('h-2 w-2 shrink-0 rounded-full', pending + uncertain > 0 ? 'bg-[rgb(var(--color-brand))]' : pendingCount == null ? 'bg-[rgb(var(--color-border))]' : 'bg-emerald-500')} />
            <span className="truncate">Şimdi ilgilenilmesi gerekenler</span>
          </h2>
          {pendingCount != null && pending + uncertain > 0 ? (
            <span className="shrink-0 rounded-full bg-[rgb(var(--color-brand))]/10 px-2 py-0.5 text-[11px] font-bold tabular-nums text-[rgb(var(--color-brand))]">
              {pending + uncertain}
            </span>
          ) : null}
        </div>
        <div className="divide-y divide-[rgb(var(--color-border))]">
          {uncertain > 0 ? (
            <AttentionRow href="/admin/social/shares" icon={<AlertTriangle className="h-4 w-4" />} tone="danger" count={uncertain} title="paylaşımın sonucu belirsiz" />
          ) : null}
          {pending > 0 ? (
            <AttentionRow href="/admin/news?filter=pending" icon={<Clock className="h-4 w-4" />} tone="warning" count={pending} title="haber onay bekliyor" />
          ) : null}
          {allClear ? (
            <div className="flex items-center gap-2 px-4 py-4 text-sm text-[rgb(var(--color-muted))]">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              Bekleyen iş yok.
            </div>
          ) : null}
          {pendingCount == null && countsFailed ? (
            <div role="status" className="flex items-center gap-2 px-4 py-4 text-sm text-[rgb(var(--color-muted))]">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Sayılar okunamadı — bekleyen iş olup olmadığı bilinmiyor.
            </div>
          ) : pendingCount == null ? <div className="h-12 animate-pulse bg-[rgb(var(--color-surface))]" /> : null}
        </div>
      </section>

      <section className="grid grid-cols-3 gap-2">
        <StatTile href="/admin/news?filter=published" label="Bugün yayınlanan" value={todayCount} />
        <StatTile href="/admin/news?filter=breaking" label="Son dakika" value={breakingCount} accent={breaking > 0} />
        <StatTile href="/admin/news?filter=pending" label="Onay bekleyen" value={pendingCount} />
      </section>

      <section>
        <h2 className="mb-2 px-0.5 text-[13px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">Kısayollar</h2>
        <div className="grid grid-cols-2 gap-2">
          {can('news:create') ? (
            <QuickBtn href="/admin/news/create" icon={<Plus className="h-4 w-4" />} label="Hızlı haber" />
          ) : null}
          {can('news:create') ? (
            <QuickBtn href="/admin/news/create?mode=breaking" icon={<Zap className="h-4 w-4" />} label="Son dakika" accent />
          ) : null}
          {can('ai:use') ? <QuickBtn href="/admin/ai/news" icon={<Bot className="h-4 w-4" />} label="AI ile taslak" /> : null}
          {can('video:read') ? (
            <QuickBtn href="/admin/media-studio/reels" icon={<Clapperboard className="h-4 w-4" />} label="Reels" />
          ) : null}
        </div>
      </section>

      {pending > 0 && incoming.length > 0 ? (
        <FeedSection title="Onay bekleyenler" items={incoming} more={{ href: '/admin/news?filter=pending', label: 'Tümü' }} />
      ) : null}
      <FeedSection title="Son yayınlananlar" items={published} empty={publishedIssue ? 'Sunucuya ulaşılamadı — liste doğrulanamadı.' : 'Yayınlanmış haber yok.'} more={{ href: '/admin/news?filter=published', label: 'Tümü' }} />
    </div>
  )
}

function StatTile({ href, label, value, accent }: { href: string; label: string; value: number | null; accent?: boolean }) {
  return (
    <Link
      href={href}
      className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-3 active:bg-[rgb(var(--color-surface))]"
    >
      <p className={cn('text-2xl font-extrabold tabular-nums', accent ? 'text-[rgb(var(--color-brand))]' : 'text-[rgb(var(--color-text))]')}>
        {value == null ? '—' : value}
      </p>
      <p className="mt-0.5 text-[11px] font-semibold leading-tight text-[rgb(var(--color-muted))]">{label}</p>
    </Link>
  )
}

function AttentionRow({
  href,
  icon,
  title,
  count,
  tone,
}: {
  href: string
  icon: React.ReactNode
  title: string
  count: number
  tone: 'warning' | 'danger'
}) {
  return (
    <Link
      href={href}
      className={cn(
        'flex min-h-14 items-center gap-3 border-l-[3px] px-4 py-3 active:bg-[rgb(var(--color-surface))]',
        tone === 'danger' ? 'border-l-red-500' : 'border-l-amber-500'
      )}
    >
      <span
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
          tone === 'danger' ? 'bg-red-500/10 text-red-600 dark:text-red-400' : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1 text-sm text-[rgb(var(--color-text))]">
        <b className={cn('mr-1 text-lg font-extrabold tabular-nums', tone === 'danger' ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400')}>{count}</b>
        <span className="font-semibold">{title}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-[rgb(var(--color-muted))]" />
    </Link>
  )
}

function QuickBtn({
  href,
  onClick,
  icon,
  label,
  accent,
}: {
  href?: string
  onClick?: () => void
  icon: React.ReactNode
  label: string
  accent?: boolean
}) {
  const cls = cn(
    'flex min-h-12 items-center gap-2 rounded-2xl border px-3 py-3 text-sm font-semibold',
    accent
      ? 'border-[rgb(var(--color-brand))]/30 bg-[rgb(var(--color-brand))]/10 text-[rgb(var(--color-brand))]'
      : 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] text-[rgb(var(--color-text))]'
  )
  if (href) {
    return (
      <Link href={href} className={cls}>
        {icon}
        {label}
      </Link>
    )
  }
  return (
    <button type="button" onClick={onClick} className={cls}>
      {icon}
      {label}
    </button>
  )
}

function FeedSection({ title, items, empty, more }: { title: string; items: FeedItem[]; empty?: string; more?: { href: string; label: string } }) {
  return (
    <section>
      <div className="mb-2 flex items-center justify-between px-0.5">
        <h2 className="text-[13px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">{title}</h2>
        {more ? (
          <Link href={more.href} className="text-xs font-semibold text-[rgb(var(--color-brand))]">
            {more.label}
          </Link>
        ) : null}
      </div>
      <div className="overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
        {items.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-[rgb(var(--color-muted))]">{empty ?? 'Kayıt yok.'}</p>
        ) : (
          <div className="divide-y divide-[rgb(var(--color-border))]">
            {items.map((item) => (
              <Link key={item.id} href={item.href} className="flex gap-3 px-3 py-3 active:bg-[rgb(var(--color-surface))]">
                {item.image ? (
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[rgb(var(--color-surface))]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.image} alt="" className="h-full w-full object-cover" />
                  </div>
                ) : null}
                <div className="min-w-0 flex-1">
                  {item.kind === 'pending' ? (
                    <span className="text-[10px] font-bold uppercase text-amber-600 dark:text-amber-400">Onay bekliyor</span>
                  ) : (
                    <span className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400">Yayında</span>
                  )}
                  <p className="mt-0.5 line-clamp-2 text-sm font-semibold leading-snug text-[rgb(var(--color-text))]">
                    {item.title}
                  </p>
                  <p className="mt-1 text-[11px] text-[rgb(var(--color-muted))]">
                    {getCategoryLabel(item.categoryId)}
                    {item.source ? ` · ${item.source}` : ''}
                    {item.createdAt
                      ? ` · ${formatDistanceToNow(new Date(item.createdAt), { locale: tr, addSuffix: true })}`
                      : ''}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
