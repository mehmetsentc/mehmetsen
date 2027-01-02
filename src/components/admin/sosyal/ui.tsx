'use client'

/** Sosyal Stüdyo ortak görsel parçaları: platform kimliği, avatar, durum rozetleri, boş/hata/yetki durumları. */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AlertTriangle, Loader2, Lock, RefreshCw, Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Platform, StudioAccount } from './data'
import { useStudioData } from './data'

export const PLATFORM: Record<Platform, { label: string; color: string }> = {
  instagram: { label: 'Instagram', color: '#E1306C' },
  facebook: { label: 'Facebook', color: '#1877F2' },
  threads: { label: 'Threads', color: '#101010' },
  tiktok: { label: 'TikTok', color: '#111111' },
  youtube: { label: 'YouTube', color: '#FF0000' },
}
export const PLATFORMS: Platform[] = ['instagram', 'facebook', 'threads', 'tiktok', 'youtube']

export function PlatformGlyph({ p, className }: { p: string; className?: string }) {
  const c = cn('h-4 w-4 shrink-0', className)
  switch (p) {
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" className={c} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      )
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" className={c} fill="currentColor" aria-hidden>
          <path d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.6-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H7.9v3h2.6V21h3z" />
        </svg>
      )
    case 'threads':
      return (
        <svg viewBox="0 0 24 24" className={c} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M16.5 11.2c-.4-2.4-2-3.6-4.3-3.6-2.6 0-4.2 1.8-4.2 4.4 0 2.8 1.7 4.5 4.3 4.5 2.4 0 4.1-1.4 4.1-3.4 0-2.6-3.6-3-5.3-2.1" />
          <path d="M19.5 8.5C18.3 5.2 15.6 3.5 12 3.5c-5 0-8 3.4-8 8.5s3 8.5 8 8.5c3.8 0 6.6-2 7.4-5.4" />
        </svg>
      )
    case 'tiktok':
      return (
        <svg viewBox="0 0 24 24" className={c} fill="currentColor" aria-hidden>
          <path d="M16.6 3c.3 2.1 1.6 3.6 3.9 3.8v3c-1.4 0-2.7-.4-3.9-1.1v5.8c0 3.2-2.5 5.5-5.6 5.5S5.4 17.7 5.4 14.6c0-3.2 2.7-5.6 6-5.3v3.1c-1.4-.3-2.9.6-2.9 2.2 0 1.3 1 2.3 2.4 2.3 1.5 0 2.6-1 2.6-2.9V3h3.1z" />
        </svg>
      )
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" className={c} fill="currentColor" aria-hidden>
          <path d="M21.6 7.2c-.2-.9-.9-1.6-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4c-.9.2-1.6.9-1.8 1.8C2 8.8 2 12 2 12s0 3.2.4 4.8c.2.9.9 1.6 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4c.9-.2 1.6-.9 1.8-1.8.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8zM10 15V9l5.2 3L10 15z" />
        </svg>
      )
    default:
      return <span className={c} />
  }
}

export function PlatformBadge({ p, className }: { p: string; className?: string }) {
  const meta = PLATFORM[p as Platform]
  return (
    <span className={cn('inline-flex h-5 w-5 items-center justify-center rounded-full text-white ring-2 ring-[rgb(var(--color-card))]', className)} style={{ background: meta?.color ?? '#555' }} title={meta?.label} aria-label={meta?.label}>
      <PlatformGlyph p={p} className="h-3 w-3" />
    </span>
  )
}

const initials = (s: string) =>
  s
    .replace(/^@/, '')
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toLocaleUpperCase('tr-TR'))
    .join('') || '?'

/** Gerçek profil fotoğrafı; okunamazsa baş harfler. Görünür olunca toplu istek kuyruğuna girer. */
export function AccountAvatar({ account, size = 40, badge = true }: { account: Pick<StudioAccount, 'id' | 'platform' | 'displayName' | 'username'>; size?: number; badge?: boolean }) {
  const { avatar, wantAvatars } = useStudioData()
  const ref = useRef<HTMLSpanElement>(null)
  const url = avatar(account.id)
  const [broken, setBroken] = useState(false)
  useEffect(() => {
    if (url !== undefined || !ref.current) return
    const el = ref.current
    const io = new IntersectionObserver((e) => {
      if (e.some((x) => x.isIntersecting)) {
        wantAvatars([account.id])
        io.disconnect()
      }
    })
    io.observe(el)
    return () => io.disconnect()
  }, [url, account.id, wantAvatars])
  useEffect(() => setBroken(false), [url])
  return (
    <span ref={ref} className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
      {url && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- platform CDN adresi, Next görüntü vekili kullanılmaz
        <img src={url} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="h-full w-full rounded-full object-cover ring-1 ring-[rgb(var(--color-border))]" />
      ) : (
        <span className="flex h-full w-full items-center justify-center rounded-full bg-[rgb(var(--color-surface))] font-semibold max-lg:[--initials-min:12px] text-[rgb(var(--color-muted))] ring-1 ring-[rgb(var(--color-border))]" style={{ fontSize: `max(var(--initials-min, 11px), ${size * 0.34}px)` }}>
          {initials(account.username ?? account.displayName)}
        </span>
      )}
      {badge ? <PlatformBadge p={account.platform} className="absolute -bottom-0.5 -right-0.5 h-[18px] w-[18px]" /> : null}
    </span>
  )
}

export function Pill({ tone = 'neutral', children, className, title }: { tone?: 'neutral' | 'ok' | 'warn' | 'bad' | 'info' | 'brand'; children: ReactNode; className?: string; title?: string }) {
  const tones = {
    neutral: 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))] ring-[rgb(var(--color-border))]',
    ok: 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-300',
    warn: 'bg-amber-500/10 text-amber-800 ring-amber-500/30 dark:text-amber-300',
    bad: 'bg-red-500/10 text-red-700 ring-red-500/25 dark:text-red-300',
    info: 'bg-sky-500/10 text-sky-700 ring-sky-500/25 dark:text-sky-300',
    brand: 'bg-[rgb(var(--color-brand)/0.1)] text-[rgb(var(--color-brand))] ring-[rgb(var(--color-brand)/0.3)]',
  }
  return (
    <span title={title} className={cn('inline-flex h-6 max-w-full items-center gap-1 truncate rounded-full px-2 text-[12px] font-semibold ring-1 ring-inset', tones[tone], className)}>
      {children}
    </span>
  )
}

export function CountBadge({ n, tone = 'brand' }: { n: number | null | undefined; tone?: 'brand' | 'muted' }) {
  if (!n) return null
  return (
    <span className={cn('inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums', tone === 'brand' ? 'bg-[rgb(var(--color-brand))] text-white' : 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))]')}>
      {n > 999 ? '999+' : n}
    </span>
  )
}

export const card = 'rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]'
export const muted = 'text-[rgb(var(--color-muted))]'
export const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-brand)/0.6)] focus-visible:ring-offset-1 focus-visible:ring-offset-[rgb(var(--color-bg))]'
export const btn = cn('inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50', focus)
export const btnPrimary = cn(btn, 'bg-[rgb(var(--color-brand))] text-white hover:brightness-110')
export const btnSecondary = cn(btn, 'border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]')
export const btnGhost = cn(btn, 'text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]')

/** Ölçülemeyen değer: asla 0 gösterilmez. */
export function Num({ v, title }: { v: number | null | undefined; title?: string }) {
  if (v === null || v === undefined) return <span className={muted} title={title ?? 'Veri yok (izin yok, okunmadı ya da platform vermiyor)'}>—</span>
  return <span className="tabular-nums">{v.toLocaleString('tr-TR')}</span>
}

const dtf = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
const df = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: 'short', year: 'numeric' })
export const fmtDateTime = (ms: number | null | undefined) => (ms ? dtf.format(new Date(ms)) : '—')
export const fmtDate = (ms: number | null | undefined) => (ms ? df.format(new Date(ms)) : '—')
export function fmtAgo(ms: number | null | undefined, now = Date.now()): string {
  if (!ms) return '—'
  const s = Math.round((now - ms) / 1000)
  if (s < 60) return 'şimdi'
  if (s < 3600) return `${Math.floor(s / 60)} dk`
  if (s < 86_400) return `${Math.floor(s / 3600)} sa`
  if (s < 7 * 86_400) return `${Math.floor(s / 86_400)} g`
  return fmtDate(ms)
}

export function Loading({ label = 'Yükleniyor…', className }: { label?: string; className?: string }) {
  return (
    <div role="status" className={cn('flex items-center gap-2 px-4 py-6 text-[13px]', muted, className)}>
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> {label}
    </div>
  )
}

export function Skeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-2 p-3" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="h-9 w-9 animate-pulse rounded-full bg-[rgb(var(--color-surface))]" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3 w-1/2 animate-pulse rounded bg-[rgb(var(--color-surface))]" />
            <div className="h-3 w-3/4 animate-pulse rounded bg-[rgb(var(--color-surface))]" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function Empty({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      {icon ? <div className={cn('mb-1 [&>svg]:h-8 [&>svg]:w-8', muted)}>{icon}</div> : null}
      <p className="text-[14px] font-semibold">{title}</p>
      {text ? <p className={cn('max-w-md text-[13px]', muted)}>{text}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  )
}

export function ErrorBox({ error, status, onRetry }: { error: string | null; status?: number; onRetry?: () => void }) {
  if (status === 401 || status === 403) return <NoAccess />
  return (
    <div role="alert" className="m-3 flex flex-wrap items-center gap-2 rounded-lg bg-red-500/10 px-3 py-2.5 text-[13px] text-red-800 dark:text-red-200">
      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
      <span className="flex-1">{status === 0 ? 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edin.' : error ?? 'Veri okunamadı.'}</span>
      {onRetry ? (
        <button type="button" onClick={onRetry} className={cn(btnGhost, 'h-7 px-2')}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Yeniden dene
        </button>
      ) : null}
    </div>
  )
}

export function NoAccess({ what = 'Bu bölüm' }: { what?: string }) {
  return <Empty icon={<Lock />} title={`${what} yetkinize kapalı`} text="Özel mesajlar, yorumlar ve hesap analizleri yalnız merkez sosyal medya yöneticilerine açıktır. Yetki için sistem yöneticisine başvurun." />
}

export function SearchBox({ value, onChange, placeholder, className, label }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string; label?: string }) {
  return (
    <label className={cn('relative flex min-w-0 items-center', className)}>
      <span className="sr-only">{label ?? placeholder}</span>
      <Search className={cn('pointer-events-none absolute left-2.5 h-4 w-4', muted)} aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={cn('h-9 w-full min-w-0 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] pl-8 pr-8 text-[13px] placeholder:text-[rgb(var(--color-muted))] [&::-webkit-search-cancel-button]:hidden', focus)}
      />
      {value ? (
        <button type="button" onClick={() => onChange('')} aria-label="Aramayı temizle" className={cn('absolute right-1.5 flex h-6 w-6 items-center justify-center rounded', muted)}>
          <X className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </label>
  )
}

/** Sekme benzeri seçim (filtreler). */
export function Segmented<T extends string>({ value, options, onChange, label, size = 'md', wrap = false }: { value: T; options: Array<{ id: T; label: string; count?: number | null }>; onChange: (v: T) => void; label: string; size?: 'sm' | 'md'; /** UI-OS-1: dar bölmede sekmeler gizli yatay kaydırmayla kesilmesin, alt satıra insin */ wrap?: boolean }) {
  return (
    <div role="tablist" aria-label={label} className={cn('flex min-w-0 gap-1', wrap ? 'flex-wrap' : 'overflow-x-auto [scrollbar-width:none]')}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={o.id === value}
          onClick={() => onChange(o.id)}
          className={cn(
            'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 font-semibold transition-colors',
            size === 'sm' ? 'h-7 text-[12px]' : 'h-8 text-[13px]',
            'max-lg:h-11 max-lg:rounded-xl',
            o.id === value ? 'bg-[rgb(var(--color-text))] text-[rgb(var(--color-bg))] max-lg:bg-[rgb(var(--color-brand))] max-lg:text-white' : 'max-lg:bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))] hover:text-[rgb(var(--color-text))]',
            focus,
          )}
        >
          {o.label}
          {o.count !== undefined && o.count !== null ? <span className={cn('tabular-nums', o.id === value ? 'opacity-80' : 'opacity-70')}>{o.count}</span> : null}
        </button>
      ))}
    </div>
  )
}

export function Section({ title, action, children, className, id }: { title: ReactNode; action?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section aria-labelledby={id} className={cn(card, 'min-w-0', className)}>
      <header className="flex min-h-11 items-center gap-2 rounded-t-xl border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface)/0.45)] px-4 py-2">
        <h2 id={id} className="min-w-0 flex-1 truncate text-[14px] font-bold">
          {title}
        </h2>
        {action}
      </header>
      {children}
    </section>
  )
}

/** Kaynak ve son güncelleme: analiz ve sayaçların altında. */
export function SourceNote({ source, at }: { source: string; at: number | null | undefined }) {
  return (
    <p className={cn('text-[12px]', muted)}>
      Kaynak: {source} · Son güncelleme: {at ? fmtDateTime(at) : 'okunmadı'}
    </p>
  )
}
