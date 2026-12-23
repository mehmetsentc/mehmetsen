'use client'

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { format } from 'date-fns'
import { Activity, AlertTriangle, Clock, Zap } from 'lucide-react'
import { AdminOsEmptyState, AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { cn } from '@/lib/utils'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { auth } from '@/lib/firebase/auth'
import { Collections, db } from '@/lib/firebase/firestore'
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore'
import { getCategoryLabel } from '@/lib/newsMapper'
import { UI_OS_FIXTURE } from '@/lib/dev/uiOsFixture'
import { uiOsFixtureLiveEvents } from '@/lib/dev/uiOsFixtureDashboard'

function tsToMs(val: unknown): number {
  if (typeof val === 'number') return val
  if (val && typeof val === 'object' && 'toMillis' in val) return (val as { toMillis(): number }).toMillis()
  if (val && typeof val === 'object' && 'seconds' in val) return (val as { seconds: number }).seconds * 1000
  return 0
}

type LiveRow = {
  id: string
  title: string
  categoryId: string
  source: string
  city?: string
  kind: 'pending' | 'published' | 'breaking'
  createdAt: number
  href: string
}

type KindFilter = 'all' | LiveRow['kind']

/** Süzgeç adreste `?tur=` ile durur; «all» (varsayılan) adrese yazılmaz. */
const KIND_PARAM = 'tur'
function parseKind(v: string | null): KindFilter {
  return v === 'pending' || v === 'published' || v === 'breaking' ? v : 'all'
}

/** Her dinleyici yalnız en yeni N kaydı okur; sayaç bu sınıra dayanınca «N+» yazılır (toplam değildir). */
const LIMITS: Record<LiveRow['kind'], number> = { published: 15, pending: 15, breaking: 10 }
type ListenerState = 'wait' | 'ok' | 'err'
const WAITING: Record<LiveRow['kind'], ListenerState> = { published: 'wait', pending: 'wait', breaking: 'wait' }
const READY: Record<LiveRow['kind'], ListenerState> = { published: 'ok', pending: 'ok', breaking: 'ok' }

const KIND_BAR: Record<LiveRow['kind'], string> = {
  breaking: 'border-l-[rgb(var(--color-brand))]',
  pending: 'border-l-amber-500',
  published: 'border-l-emerald-500/70',
}

function StatCard({
  label,
  value,
  icon: Icon,
  tone,
  active,
  onClick,
  small,
}: {
  label: string
  value: string
  icon: React.ComponentType<{ className?: string }>
  tone: 'neutral' | 'warning' | 'brand' | 'success'
  small?: boolean
  active?: boolean
  onClick?: () => void
}) {
  const body = (
    <>
      <span
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg max-sm:hidden',
          tone === 'warning' && 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
          tone === 'brand' && 'bg-[rgb(var(--color-brand))]/10 text-[rgb(var(--color-brand))]',
          tone === 'success' && 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
          tone === 'neutral' && 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))]'
        )}
      >
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">{label}</span>
        <span className={cn('block truncate font-extrabold tabular-nums text-[rgb(var(--color-text))]', small ? 'mt-0.5 text-sm' : 'text-xl')}>{value}</span>
      </span>
    </>
  )
  const cls = cn(
    'flex min-w-0 items-center gap-3 rounded-[14px] border bg-[rgb(var(--color-card))] px-4 py-3 text-left transition-colors max-sm:px-3',
    active ? 'border-[rgb(var(--color-brand))]/60 ring-1 ring-[rgb(var(--color-brand))]/30' : 'border-[rgb(var(--color-border))]',
    onClick && !active && 'hover:border-[rgb(var(--color-brand))]/40'
  )
  return onClick ? (
    <button type="button" aria-pressed={active} onClick={onClick} className={cls}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  )
}

export default function LiveCenterPage() {
  // useSearchParams bir Suspense sınırı ister
  return (
    <Suspense fallback={null}>
      <LiveCenter />
    </Suspense>
  )
}

function LiveCenter() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [rows, setRows] = useState<LiveRow[]>([])
  const [live, setLive] = useState<Record<LiveRow['kind'], ListenerState>>(WAITING)
  const [attempt, setAttempt] = useState(0)
  const urlKind = parseKind(searchParams.get(KIND_PARAM))
  const [kind, setKindState] = useState<KindFilter>(urlKind)
  // adres dışarıdan değişirse (menüden yeniden açma, geri / ileri) süzgeç ona uyar
  useEffect(() => setKindState(urlKind), [urlKind])
  const setKind = useCallback(
    (next: KindFilter) => {
      setKindState(next)
      const p = new URLSearchParams(searchParams.toString())
      if (next === 'all') p.delete(KIND_PARAM)
      else p.set(KIND_PARAM, next)
      const q = p.toString()
      router.replace(`${pathname}${q ? `?${q}` : ''}`, { scroll: false })
    },
    [router, pathname, searchParams]
  )

  const shown = useMemo(() => (kind === 'all' ? rows : rows.filter((r) => r.kind === kind)), [rows, kind])
  const pendingCount = rows.filter((r) => r.kind === 'pending').length
  const breakingCount = rows.filter((r) => r.kind === 'breaking').length
  /** Dinleyici yanıt vermediyse ya da okunamadıysa «—»; sınıra dayandıysa «N+». */
  const countOf = (k: 'pending' | 'breaking', n: number) => (live[k] !== 'ok' ? '—' : n >= LIMITS[k] ? `${LIMITS[k]}+` : String(n))
  const states = Object.values(live)
  const anyFailed = states.includes('err')
  // seçili süzgecin beslendiği dinleyiciler
  const relevant = kind === 'all' ? states : [live[kind]]
  const waiting = relevant.includes('wait')
  const failed = relevant.includes('err')

  useEffect(() => {
    // UI-OS-1 fikstür (yalnız dev): Firestore yerine temsili akış
    if (process.env.NODE_ENV === 'development' && UI_OS_FIXTURE) {
      const fx = uiOsFixtureLiveEvents().map(({ cityLabel, ...e }) => ({ ...e, city: cityLabel }))
      setRows(fx)
      setLive(READY)
      return
    }
    let published: LiveRow[] = []
    let pending: LiveRow[] = []
    let breaking: LiveRow[] = []
    setLive(WAITING)
    const mark = (key: LiveRow['kind'], state: 'ok' | 'err', error?: unknown) => {
      if (state === 'err') console.error('[live-center]', key, error)
      setLive((prev) => (prev[key] === state ? prev : { ...prev, [key]: state }))
    }
    const merge = () => {
      setRows([...pending, ...breaking, ...published].sort((a, b) => b.createdAt - a.createdAt).slice(0, 40))
    }

    const u1 = onSnapshot(
      query(collection(db, Collections.NEWS), orderBy('createdAt', 'desc'), limit(LIMITS.published)),
      (snap) => {
        published = snap.docs.map((d) => {
          const data = d.data()
          return {
            id: `p-${d.id}`,
            title: (data.title as string) ?? '',
            categoryId: (data.categoryId as string) ?? '',
            source: (data.source as string) ?? '',
            city: (data.citySlug as string) || (data.city as string) || undefined,
            kind: 'published' as const,
            createdAt: tsToMs(data.createdAt),
            href: `/admin/news/${d.id}/edit`,
          }
        })
        merge()
        mark('published', 'ok')
      },
      (e) => mark('published', 'err', e)
    )
    const u2 = onSnapshot(
      query(
        collection(db, 'newsDrafts'),
        where('draftStatus', '==', 'pending_review'),
        orderBy('createdAt', 'desc'),
        limit(LIMITS.pending)
      ),
      (snap) => {
        pending = snap.docs.map((d) => {
          const data = d.data()
          return {
            id: `d-${d.id}`,
            title: (data.title as string) ?? '',
            categoryId: (data.categoryId as string) ?? '',
            source: (data.source as string) ?? '',
            kind: 'pending' as const,
            createdAt: tsToMs(data.createdAt),
            // onay bekleyen haberin açılabildiği liste
            href: '/admin/news?filter=pending',
          }
        })
        merge()
        mark('pending', 'ok')
      },
      (e) => mark('pending', 'err', e)
    )
    const u3 = onSnapshot(
      query(
        collection(db, Collections.NEWS),
        where('isBreaking', '==', true),
        where('status', '==', 'published'),
        orderBy('createdAt', 'desc'),
        limit(LIMITS.breaking)
      ),
      (snap) => {
        breaking = snap.docs.map((d) => {
          const data = d.data()
          return {
            id: `b-${d.id}`,
            title: (data.title as string) ?? '',
            categoryId: (data.categoryId as string) ?? '',
            source: (data.source as string) ?? '',
            city: (data.citySlug as string) || undefined,
            kind: 'breaking' as const,
            createdAt: tsToMs(data.createdAt),
            href: `/admin/news/${d.id}/edit`,
          }
        })
        merge()
        mark('breaking', 'ok')
      },
      (e) => mark('breaking', 'err', e)
    )
    return () => {
      u1()
      u2()
      u3()
    }
    // attempt: «Yeniden dene» dinleyicileri kapatıp yeniden açar
  }, [attempt])

  const retry = () => setAttempt((n) => n + 1)

  return (
    <AdminOsPageShell
      title="Canlı Haber Merkezi"
      subtitle="Son yayınlar, onay bekleyenler ve son dakika haberleri — anlık akış"
      actions={
        <Link href="/admin/approvals" className="rounded-lg bg-[rgb(var(--color-brand))] px-3 py-2 text-xs font-bold text-white">
          Onay kuyruğu
        </Link>
      }
    >
      {/* Sayaçlar aynı zamanda akış süzgeci (yalnız ekranda; veri okuma değişmez) */}
      <section className="grid grid-cols-3 gap-3" aria-label="Akış özeti">
        <StatCard label="Canlı satır" value={states.includes('ok') ? String(rows.length) : '—'} icon={Activity} tone="success" active={kind === 'all'} onClick={() => setKind('all')} />
        <StatCard label="Onay bekleyen" value={countOf('pending', pendingCount)} icon={Clock} tone={pendingCount ? 'warning' : 'neutral'} active={kind === 'pending'} onClick={() => setKind(kind === 'pending' ? 'all' : 'pending')} />
        <StatCard label="Son dakika" value={countOf('breaking', breakingCount)} icon={Zap} tone={breakingCount ? 'brand' : 'neutral'} active={kind === 'breaking'} onClick={() => setKind(kind === 'breaking' ? 'all' : 'breaking')} />
      </section>
      <p className="text-[11.5px] text-[rgb(var(--color-muted))]">
        Her türden yalnız en yeni kayıtlar okunur (yayın {LIMITS.published}, onay bekleyen {LIMITS.pending}, son dakika {LIMITS.breaking}); sayılar toplam değildir. Liste kendiliğinden güncellenir.
      </p>

      <div className="admin-widget">
        <div className="admin-widget-header">
          <div className="flex min-w-0 items-center gap-2">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              {!anyFailed && !states.includes('wait') ? <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-50 motion-reduce:hidden" /> : null}
              <span className={cn('relative inline-flex h-2.5 w-2.5 rounded-full', anyFailed ? 'bg-red-500' : states.includes('wait') ? 'bg-[rgb(var(--color-border))]' : 'bg-emerald-500')} />
            </span>
            <h2 className="admin-section-title truncate">
              {kind === 'all' ? 'Canlı akış' : kind === 'pending' ? 'Onay bekleyenler' : kind === 'breaking' ? 'Son dakika' : 'Yayında'}
            </h2>
          </div>
          <span className="shrink-0 text-[11px] font-semibold text-[rgb(var(--color-muted))]">
            {shown.length} / {rows.length}
          </span>
        </div>
        {shown.length > 0 && failed ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[rgb(var(--color-border))] px-4 py-2 text-[12px] font-medium text-amber-700 dark:text-amber-300" role="alert">
            <span>Canlı verinin bir bölümü okunamadı; liste eksik olabilir.</span>
            <button type="button" onClick={retry} className="font-bold underline">
              Yeniden dene
            </button>
          </div>
        ) : null}
        {shown.length === 0 && waiting ? (
          <div className="divide-y divide-[rgb(var(--color-border))]" role="status" aria-live="polite">
            <p className="px-4 py-3 text-sm text-[rgb(var(--color-muted))]">Okunuyor…</p>
            {[0, 1, 2].map((i) => (
              <div key={i} className="px-4 py-3" aria-hidden>
                <div className="h-4 w-2/3 animate-pulse rounded bg-[rgb(var(--color-surface))] motion-reduce:animate-none" />
              </div>
            ))}
          </div>
        ) : shown.length === 0 && failed ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center" role="alert">
            <AlertTriangle className="mb-3 h-6 w-6 text-red-600 dark:text-red-400" aria-hidden />
            <h2 className="text-base font-semibold text-[rgb(var(--color-text))]">Canlı veri okunamadı</h2>
            <p className="mt-2 max-w-md text-sm text-[rgb(var(--color-muted))]">Bağlantı ya da yetki sorunu olabilir. Liste boş demek değildir.</p>
            <button type="button" onClick={retry} className="mt-5 rounded-lg bg-[rgb(var(--color-brand))] px-4 py-2 text-sm font-semibold text-white hover:opacity-90">
              Yeniden dene
            </button>
          </div>
        ) : shown.length === 0 ? (
          <AdminOsEmptyState
            title={rows.length === 0 ? 'Şu an canlı sinyal yok' : 'Bu süzgeçte satır yok'}
            description={rows.length === 0 ? 'Yeni yayın veya onay bekleyen haber geldiğinde burada anlık görünür.' : 'Tüm akışı görmek için «Canlı satır» kartına dokunun.'}
            href="/admin/news"
            hrefLabel="Haberlere git"
          />
        ) : (
          <div className="divide-y divide-[rgb(var(--color-border))]">
            {shown.map((r) => (
              <Link
                key={r.id}
                href={r.href}
                className={cn('flex items-start gap-3 border-l-[3px] px-4 py-3 transition-colors hover:bg-[rgb(var(--color-surface))]', KIND_BAR[r.kind])}
              >
                <span className="mt-0.5 w-11 shrink-0 text-[11px] font-semibold tabular-nums text-[rgb(var(--color-muted))]">
                  {r.createdAt ? format(new Date(r.createdAt), 'HH:mm') : '—'}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-1.5">
                    <AdminStatusBadge
                      status={
                        r.kind === 'breaking' ? 'breaking' : r.kind === 'pending' ? 'pending_review' : 'published'
                      }
                    />
                    <span className="admin-meta">{getCategoryLabel(r.categoryId)}</span>
                    {r.city ? <span className="text-[11px] font-medium text-sky-600 dark:text-sky-400">{r.city}</span> : null}
                    {r.source ? <span className="admin-meta">· {r.source}</span> : null}
                  </div>
                  <p className="line-clamp-2 text-sm font-semibold leading-snug text-[rgb(var(--color-text))]">{r.title}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AdminOsPageShell>
  )
}
