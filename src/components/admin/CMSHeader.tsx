'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import { createPortal } from 'react-dom'
import { RefreshCw } from 'lucide-react'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { cn } from '@/lib/utils'
import { db } from '@/lib/firebase/firestore'
import { collection, query, where, orderBy, limit, onSnapshot } from 'firebase/firestore'
import type { CmsNotification } from '@/types/cms'
import { CMS_ROLE_COLORS } from '@/types/cms'
import { formatDistanceToNow } from 'date-fns'
import { tr } from 'date-fns/locale'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { countVisiblePendingApprovals, isDuplicateNewsData } from '@/services/adminNewsService'
import { onNewsCountsChanged } from '@/lib/admin/newsCountsEvents'
import { FEED_EVENT, clearFeed, markFeedSeen, readFeed, readFeedSeenAt, unseenCount, type FeedItem } from '@/lib/admin/notificationFeed'

/** Firestore createdAt can be a number, ISO string, Timestamp or missing; never throw. */
function toIsoTime(v: unknown): string {
  let d: Date | null = null
  if (typeof v === 'number' || typeof v === 'string') d = new Date(v)
  else if (v && typeof (v as { toDate?: () => Date }).toDate === 'function') d = (v as { toDate: () => Date }).toDate()
  else if (v && typeof (v as { seconds?: number }).seconds === 'number') d = new Date((v as { seconds: number }).seconds * 1000)
  if (!d || Number.isNaN(d.getTime())) d = new Date()
  return d.toISOString()
}

function safeDistance(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return formatDistanceToNow(d, { locale: tr, addSuffix: true })
}


const SEEN_KEY = 'cms_notif_seen_at'

const NOTIF_ICONS: Record<CmsNotification['type'], string> = {
  article_submitted: '📝',
  article_approved: '✅',
  article_rejected: '❌',
  cron_error: '🚨',
  user_reported: '🚩',
  breaking_news: '🔴',
  approval: '⏳',
  factCheck: '🔍',
  agentError: '🤖',
  socialFailure: '📣',
  tokenExpiry: '🔑',
  systemError: '⚠️',
  algorithmProposal: '📈',
  learningProposal: '🧠',
  assignment: '📌',
  mention: '@',
}

/** Tarayıcıdaki bildirim geçmişi (üretim / AI yazımı sonuçları); başka sekmede değişince de güncellenir. */
function useAdminFeed(): FeedItem[] {
  const [feed, setFeed] = useState<FeedItem[]>([])
  useEffect(() => {
    const sync = () => setFeed(readFeed())
    sync()
    window.addEventListener(FEED_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(FEED_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])
  return feed
}

const FEED_DOT: Record<FeedItem['kind'], string> = {
  success: 'bg-emerald-500',
  error: 'bg-red-500',
  info: 'bg-sky-500',
}

export function NotificationDropdown({ onClose, feed }: { onClose: () => void; feed: FeedItem[] }) {
  const [notifs, setNotifs] = useState<CmsNotification[]>([])
  const boxRef = useRef<HTMLDivElement>(null)

  // dışarı tıklayınca ya da Esc ile kapanır (üst çubuktaki örtü katmanı her yerde tıklamayı yakalamıyordu)
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node | null
      if (boxRef.current && t && !boxRef.current.contains(t) && !(t instanceof Element && t.closest('[aria-label="Bildirimler"]'))) onClose()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  useEffect(() => {
    const q = query(
      collection(db, 'newsDrafts'),
      where('draftStatus', '==', 'pending_review'),
      orderBy('createdAt', 'desc'),
      limit(8)
    )
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items: CmsNotification[] = snap.docs
          .filter((doc) => {
            const d = doc.data()
            return !isDuplicateNewsData(d)
          })
          .map((doc) => {
          const d = doc.data()
          const createdAt = toIsoTime(d.createdAt)
          return {
            id: doc.id,
            type: 'article_submitted' as const,
            title: 'Yeni haber onay bekliyor',
            message: (d.title as string) ?? 'Başlık yok',
            href: '/admin/news?filter=pending',
            isRead: false,
            createdAt,
          }
        })
        setNotifs(items)
      },
      () => setNotifs([])
    )
    return unsub
  }, [])

  return (
    <div ref={boxRef} className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] shadow-2xl">
      <div className="flex items-center justify-between border-b border-[rgb(var(--color-border))] px-4 py-3">
        <span className="text-sm font-bold text-[rgb(var(--color-text))]">Bildirimler</span>
        {notifs.length > 0 ? (
          <span className="rounded-full bg-[rgb(var(--color-brand))] px-2 py-0.5 text-[10px] font-bold text-white">
            {notifs.length}
          </span>
        ) : null}
      </div>
      {feed.length ? (
        <div className="border-b border-[rgb(var(--color-border))]">
          <div className="flex items-center justify-between px-4 pb-1 pt-2.5">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">Son işlemler</span>
            <button type="button" onClick={clearFeed} className="text-[10px] font-medium text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]">
              Temizle
            </button>
          </div>
          <div className="max-h-60 overflow-y-auto pb-1">
            {feed.slice(0, 20).map((f) => {
              const body = (
                <>
                  <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', FEED_DOT[f.kind])} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[rgb(var(--color-text))]">{f.title}</p>
                    {f.message ? <p className="mt-0.5 line-clamp-2 text-xs text-[rgb(var(--color-muted))]">{f.message}</p> : null}
                    <p className="mt-0.5 text-[10px] text-[rgb(var(--color-muted))]">{safeDistance(new Date(f.at).toISOString())}</p>
                  </div>
                </>
              )
              return f.href ? (
                <Link key={f.id} href={f.href} onClick={onClose} className="flex gap-2.5 px-4 py-2 transition-colors hover:bg-[rgb(var(--color-surface))]">
                  {body}
                </Link>
              ) : (
                <div key={f.id} className="flex gap-2.5 px-4 py-2">
                  {body}
                </div>
              )
            })}
          </div>
        </div>
      ) : null}
      {notifs.length ? (
        <div className="px-4 pb-1 pt-2.5 text-[10px] font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">Onay bekleyenler</div>
      ) : null}
      {notifs.length === 0 && !feed.length ? (
        <div className="px-4 py-8 text-center text-sm text-[rgb(var(--color-muted))]">Yeni bildirim yok</div>
      ) : notifs.length === 0 ? null : (
        <div className="max-h-72 overflow-y-auto">
          {notifs.map((notif) => (
            <Link
              key={notif.id}
              href={notif.href ?? '#'}
              onClick={onClose}
              className="flex gap-3 px-4 py-3 transition-colors hover:bg-[rgb(var(--color-surface))]"
            >
              <span className="mt-0.5 text-lg">{NOTIF_ICONS[notif.type]}</span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[rgb(var(--color-text))]">{notif.title}</p>
                <p className="mt-0.5 line-clamp-1 text-xs text-[rgb(var(--color-muted))]">{notif.message}</p>
                <p className="mt-1 text-[10px] text-[rgb(var(--color-muted))]">
                  {safeDistance(notif.createdAt)}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
      <div className="border-t border-[rgb(var(--color-border))] px-4 py-2">
        <Link
          href="/admin/news?filter=pending"
          onClick={onClose}
          className="text-xs font-semibold text-[rgb(var(--color-brand))] hover:underline"
        >
          Onay kuyruğunu aç →
        </Link>
      </div>
    </div>
  )
}

interface CMSHeaderProps {
  title: string
  subtitle?: string
  actions?: React.ReactNode
}

/** Stüdyo kabuğunda başlığı kabuk çizer; sayfanın yalnız kendi işlemleri bağlam satırına taşınır. */
export function CMSHeader(props: CMSHeaderProps) {
  const { active, actionsEl } = useStudioShell()
  if (active) return props.actions && actionsEl ? createPortal(props.actions, actionsEl) : null
  return <CMSHeaderBar {...props} />
}

/** Üst çubuğun ortak durumu: bekleyen onaylar + tarayıcıdaki bildirim geçmişi. */
export function useHeaderNotifications() {
  const [notifOpen, setNotifOpen] = useState(false)
  const [pendingCount, setPendingCount] = useState(0)
  const [, setSeenAt] = useState(0)
  const feed = useAdminFeed()
  const [feedSeenAt, setFeedSeenAt] = useState(0)
  useEffect(() => setFeedSeenAt(readFeedSeenAt()), [feed])
  const feedUnseen = unseenCount(feed, feedSeenAt)

  useEffect(() => {
    try {
      const stored = localStorage.getItem(SEEN_KEY)
      if (stored) setSeenAt(Number(stored))
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const fetchCount = async () => {
      try {
        const n = await countVisiblePendingApprovals()
        if (!cancelled) setPendingCount(n)
      } catch {
        /* ignore */
      }
    }
    void fetchCount()
    const interval = setInterval(() => { if (!document.hidden) void fetchCount() }, 2 * 60 * 1000)
    // UI-OS-1: onay/red sonrası zil rozeti 2 dk beklemeden tazelenir (ek okuma yalnız mutasyonda)
    const off = onNewsCountsChanged(() => void fetchCount())
    return () => {
      cancelled = true
      clearInterval(interval)
      off()
    }
  }, [])

  function openNotifications() {
    const now = Date.now()
    try {
      localStorage.setItem(SEEN_KEY, String(now))
    } catch {
      /* ignore */
    }
    setSeenAt(now)
    setPendingCount(0)
    markFeedSeen(now)
    setNotifOpen((o) => !o)
  }
  return { feed, badge: pendingCount + feedUnseen, notifOpen, setNotifOpen, openNotifications }
}

/**
 * ADMIN-SHELL: sayfa başlığı. Arama, tema, bildirim, profil ve «Yeni haber» artık TEK üst çubuktadır
 * (components/admin/shell/AdminShell.tsx); burada yalnız sayfanın adı, açıklaması ve kendi işlemleri durur.
 * Alan sekmeleri de kabuğun tek sekme satırındadır; ikinci bir sekme satırı çizilmez.
 */
export function CMSHeaderBar({ title, subtitle, actions }: CMSHeaderProps) {
  // Yapışkan başlığın gerçek yüksekliği --cms-header-h olarak yayınlanır; sayfa araç çubukları
  // (sekmeler / filtreler) `sticky top-[var(--cms-header-h)]` ile başlığın hemen altına yapışır.
  const headerRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = headerRef.current
    const root = typeof document === 'undefined' ? null : document.documentElement
    if (!el || !root || typeof ResizeObserver === 'undefined') return
    const apply = () => root.style.setProperty('--cms-header-h', `${Math.round(el.getBoundingClientRect().height)}px`)
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(el)
    return () => {
      ro.disconnect()
      root.style.setProperty('--cms-header-h', '0px')
    }
  }, [])

  return (
    // Telefon + tablet (< lg): sayfa adı mobil başlıkta zaten var; bu satır yalnız sayfanın kendi işlemleri varsa çıkar.
    <header ref={headerRef} data-admin-pagehead="" className={cn('sticky top-0 z-20 flex-wrap items-center gap-x-4 gap-y-2 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))]/95 px-4 py-2 backdrop-blur-md sm:px-6 lg:flex lg:min-h-[60px] lg:py-2.5', actions ? 'flex' : 'hidden')}>
      <div className="min-w-0 shrink max-lg:hidden">
        <h1 className="truncate text-xl font-bold tracking-tight text-[rgb(var(--color-text))]">{title}</h1>
        {subtitle ? <p className="truncate text-[13px] text-[rgb(var(--color-muted))]">{subtitle}</p> : null}
      </div>
      {actions ? <div className="ml-auto flex min-w-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  )
}

export function CMSRefreshButton({
  loading,
  onClick,
}: {
  loading?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1.5 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-2 text-sm text-[rgb(var(--color-muted))] transition-colors hover:text-[rgb(var(--color-text))]"
    >
      <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
      <span className="hidden sm:inline">Yenile</span>
    </button>
  )
}
