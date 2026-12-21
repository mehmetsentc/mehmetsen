'use client'

import { useProvinceReach } from '@/components/admin/social/useSocialNetwork'
import Link from 'next/link'
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Bot,
  Clock,
  HelpCircle,
  ListTodo,
  Mail,
  Map,
  Newspaper,
  Plus,
  Settings,
  Share2,
  Shield,
  Users,
} from 'lucide-react'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { TurkeySmmMap } from '@/components/admin/os/TurkeySmmMap'
import { ProvinceNetworkMap } from '@/components/admin/social/ProvinceNetworkMap'
import { WeatherMini } from '@/components/widgets/WeatherMini'
import { FootballWidget } from '@/components/football/FootballWidget'
import { MarketTicker } from '@/components/home/MarketTicker'
import { getCategoryLabel } from '@/lib/newsMapper'
import { cn } from '@/lib/utils'
import { format, formatDistanceToNow } from 'date-fns'
import { tr } from 'date-fns/locale'

export type OsDashStats = {
  /** null = sayım okunamadı (yetki/dizin/ağ) — 0 gösterilmez (UI-OS-1) */
  totalPublished: number | null
  /** UI-OS-1: null = sayılamadı */
  pendingReview: number | null
  /** null = sayım okunamadı — 0 gösterilmez (UI-OS-1) */
  publishedToday: number | null
  totalUsers: number
  totalReads: number | null
  smmActive: number
  smmTotal: number
  draftCount: number
  scheduledCount: number
  archiveCount: number
  aiTaskOpen: number
  factCheckOpen: number
  seoOpen: number
  smmQueue: number
}

export type OsLiveEvent = {
  id: string
  title: string
  source: string
  categoryId: string
  cityLabel?: string
  createdAt: number
  kind: 'pending' | 'published' | 'breaking'
  href: string
}

export type OsAgentActivity = {
  id: string
  actor: string
  actorType: 'AI' | 'HUMAN' | 'SYSTEM'
  message: string
  at: number
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`
  return n.toLocaleString('tr-TR')
}

function Widget({
  title,
  icon: Icon,
  href,
  hrefLabel = 'Tümünü Görüntüle',
  children,
  className,
}: {
  title: string
  icon?: React.ComponentType<{ className?: string }>
  href?: string
  hrefLabel?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('admin-widget flex flex-col', className)}>
      <div className="admin-widget-header">
        <div className="flex min-w-0 items-center gap-2">
          {Icon ? <Icon className="h-4 w-4 shrink-0 text-[rgb(var(--color-brand))]" /> : null}
          <h2 className="admin-section-title truncate">{title}</h2>
        </div>
        {href ? (
          <Link
            href={href}
            className="shrink-0 text-[11px] font-semibold text-[rgb(var(--color-brand))] hover:underline"
          >
            {hrefLabel}
          </Link>
        ) : null}
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  )
}

function KpiCard({
  title,
  value,
  icon: Icon,
  href,
  hint,
  tone = 'neutral',
}: {
  title: string
  value: string | number
  icon: React.ComponentType<{ className?: string }>
  href?: string
  hint?: string
  tone?: 'neutral' | 'warning' | 'success' | 'ai'
}) {
  const tones = {
    neutral: 'text-[rgb(var(--color-text))]',
    warning: 'text-amber-600 dark:text-amber-600 dark:text-amber-400',
    success: 'text-emerald-600 dark:text-emerald-600 dark:text-emerald-400',
    ai: 'text-violet-600 dark:text-violet-700 dark:text-violet-300',
  }
  const iconBg = {
    neutral: 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))]',
    warning: 'bg-amber-500/15 text-amber-600 dark:text-amber-600 dark:text-amber-400',
    success: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-600 dark:text-emerald-400',
    ai: 'bg-violet-500/15 text-violet-600 dark:text-violet-700 dark:text-violet-300',
  }
  const inner = (
    <div
      className={cn(
        'group relative rounded-[14px] border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4 transition-colors',
        href && 'hover:border-[rgb(var(--color-brand))]/40'
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">{title}</p>
          <p className={cn('admin-kpi-value mt-1.5', tones[tone])}>
            {typeof value === 'number' ? formatCompact(value) : value}
          </p>
          {hint ? <p className="mt-1 text-xs text-[rgb(var(--color-muted))]">{hint}</p> : null}
        </div>
        <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', iconBg[tone])}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      {href ? (
        <ArrowUpRight className="absolute right-3 top-3 h-3.5 w-3.5 text-[rgb(var(--color-muted))] opacity-0 transition-opacity group-hover:opacity-100" />
      ) : null}
    </div>
  )
  return href ? <Link href={href}>{inner}</Link> : inner
}

function StatusDonut({
  published,
  draft,
  pending,
  scheduled,
  archive,
}: {
  published: number
  draft: number
  pending: number
  scheduled: number
  archive: number
}) {
  const parts = [
    { label: 'Yayında', value: published, color: '#10b981' },
    { label: 'Taslak', value: draft, color: '#94a3b8' },
    { label: 'Onay Bekleyen', value: pending, color: '#f59e0b' },
    { label: 'Planlanan', value: scheduled, color: '#3b82f6' },
    { label: 'Arşiv', value: archive, color: '#64748b' },
  ]
  const total = parts.reduce((a, p) => a + p.value, 0) || 1
  let acc = 0
  const r = 36
  const c = 2 * Math.PI * r
  return (
    <div className="flex items-center gap-5 px-5 py-5">
      <div className="relative h-32 w-32 shrink-0">
        <svg viewBox="0 0 100 100" className="-rotate-90 h-full w-full">
          {parts.map((p) => {
            const len = (p.value / total) * c
            const dash = `${len} ${c - len}`
            const offset = -acc
            acc += len
            return (
              <circle
                key={p.label}
                cx="50"
                cy="50"
                r={r}
                fill="none"
                stroke={p.color}
                strokeWidth="12"
                strokeDasharray={dash}
                strokeDashoffset={offset}
              />
            )
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-extrabold tabular-nums text-[rgb(var(--color-text))]">
            {formatCompact(parts.reduce((a, p) => a + p.value, 0))}
          </span>
          <span className="text-[10px] uppercase tracking-wide text-[rgb(var(--color-muted))]">Toplam</span>
        </div>
      </div>
      <ul className="min-w-0 flex-1 space-y-2">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-2 text-[rgb(var(--color-muted))]">
              <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
              {p.label}
            </span>
            <span className="font-semibold tabular-nums text-[rgb(var(--color-text))]">{p.value}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

const QUICK = [
  { href: '/admin/news/create', label: 'Yeni Haber', icon: Plus, color: 'bg-[rgb(var(--color-brand))] text-white' },
  { href: '/admin/inbox', label: 'Mail Kutusu', icon: Mail, color: 'bg-sky-500 text-white' },
  { href: '/admin/ai-editors', label: 'AI Editörler', icon: Bot, color: 'bg-violet-500 text-white' },
  { href: '/admin/smm', label: '81 İl SMM', icon: Map, color: 'bg-emerald-500 text-white' },
  { href: '/admin/smm/queue', label: 'Paylaşım Kuyruğu', icon: Share2, color: 'bg-amber-500 text-white' },
  { href: '/admin/settings', label: 'Global Ayarlar', icon: Settings, color: 'bg-slate-600 text-white' },
] as const

export function NewsroomOsDashboard({
  stats,
  loading,
  liveEvents,
  agentActivity,
  smmActiveSlugs,
  orgSummary,
  healthChecks,
}: {
  stats: OsDashStats
  loading: boolean
  liveEvents: OsLiveEvent[]
  agentActivity: OsAgentActivity[]
  smmActiveSlugs?: Set<string>
  orgSummary: {
    eic: string
    desks: Array<{ label: string; count: number }>
  }
  healthChecks?: Array<{ id: string; label: string; status: string; detail: string; href?: string }>
}) {
  const dash = (v: number | string | null) => (loading || v === null ? '–' : v)
  const reach = useProvinceReach()

  return (
    <div className="space-y-4 p-4 sm:p-5 lg:p-6">
      {/* Row 1 — KPI strip */}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Yayındaki Haberler"
          value={dash(stats.totalPublished)}
          icon={Newspaper}
          href="/admin/news?filter=published"
          hint={!loading && stats.totalPublished === null ? 'Sayılamadı — Yenile ile tekrar deneyin' : undefined}
        />
        <KpiCard
          title="Bugün Üretilen Haber"
          value={dash(stats.publishedToday)}
          icon={Bot}
          tone="ai"
          hint={
            !loading && stats.publishedToday === null
              ? 'Sayılamadı — Yenile ile tekrar deneyin'
              : 'Bugün oluşturulan ve şu an yayında olan'
          }
        />
        <KpiCard
          title="Onay Bekleyen"
          value={dash(stats.pendingReview)}
          icon={Clock}
          href="/admin/approvals"
          tone={(stats.pendingReview ?? 0) > 0 ? 'warning' : 'neutral'}
        />
        {/* ADMIN-UX-1: same definition as İl Ağı (real connected accounts), not the AI-agent seed count */}
        <KpiCard
          title="İl Ağı"
          value={reach.loading ? '–' : `${reach.ready}/81`}
          icon={Map}
          href="/admin/social/network"
          tone={reach.ready > 0 ? 'success' : 'neutral'}
          hint={reach.loading ? undefined : `il yayına hazır · ${reach.connected} ilde hesap bağlı`}
        />
      </section>

      {/* SADE DASHBOARD (3 Ara 2026): canlı İl Ağı haritası + canlı akış + hızlı işlemler; diğerleri katlanır */}
      <section className="grid gap-4 xl:grid-cols-12">
        <Widget title="İl Ağı — canlı harita" icon={Map} href="/admin/social/network" hrefLabel="İl Ağı →" className="xl:col-span-8">
          <div className="p-4">
            <ProvinceNetworkMap />
          </div>
        </Widget>
        <Widget
          title="Canlı Haber Akışı"
          icon={Activity}
          href="/admin/live-center"
          hrefLabel="Canlı Merkez →"
          className="xl:col-span-4"
        >
          <div className="divide-y divide-[rgb(var(--color-border))]">
            {liveEvents.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-[rgb(var(--color-muted))]">Şu an canlı sinyal yok.</p>
            ) : (
              liveEvents.slice(0, 6).map((ev) => (
                <Link
                  key={ev.id}
                  href={ev.href}
                  className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-[rgb(var(--color-surface))] sm:px-5"
                >
                  <span className="mt-0.5 w-11 shrink-0 text-[11px] font-semibold tabular-nums text-[rgb(var(--color-muted))]">
                    {ev.createdAt ? format(new Date(ev.createdAt), 'HH:mm') : '—'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      <AdminStatusBadge
                        status={
                          ev.kind === 'breaking'
                            ? 'breaking'
                            : ev.kind === 'pending'
                              ? 'pending_review'
                              : 'published'
                        }
                      />
                      <span className="admin-meta">{getCategoryLabel(ev.categoryId)}</span>
                      {ev.cityLabel ? (
                        <span className="text-[11px] font-medium text-sky-600 dark:text-sky-400">{ev.cityLabel}</span>
                      ) : null}
                    </div>
                    <p className="line-clamp-2 text-sm font-semibold leading-snug text-[rgb(var(--color-text))]">{ev.title}</p>
                  </div>
                </Link>
              ))
            )}
          </div>
        </Widget>
      </section>

        <Widget title="Hızlı İşlemler">
          <div className="grid grid-cols-3 gap-2 p-3 sm:grid-cols-4 xl:grid-cols-8">
            {QUICK.map((item) => {
              const Icon = item.icon
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex flex-col items-center gap-2 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-2 py-4 text-center transition-colors hover:border-[rgb(var(--color-brand))]/40 hover:bg-[rgb(var(--color-surface))]"
                >
                  <span className={cn('flex h-10 w-10 items-center justify-center rounded-xl', item.color)}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="text-[11px] font-semibold leading-tight text-[rgb(var(--color-text))]">{item.label}</span>
                </Link>
              )
            })}
          </div>
        </Widget>

      <details className="group rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-3">
        <summary className="cursor-pointer select-none text-sm font-semibold text-[rgb(var(--color-muted))]">Diğer paneller — okunma, kullanıcılar, AI ajanlar, sistem durumu, piyasalar</summary>
        <div className="space-y-4 pt-3">
          <section className="grid gap-3 sm:grid-cols-2">
        <KpiCard
          title="Toplam Okunma"
          value={stats.totalReads == null ? '—' : dash(stats.totalReads)}
          icon={BarChart3}
          href="/admin/analytics"
          hint={stats.totalReads == null ? 'Analitik bağlanınca' : undefined}
        />
        <KpiCard title="Toplam Kullanıcı" value={dash(stats.totalUsers)} icon={Users} href="/admin/users" />
          </section>


      {/* Row 2 — Live feed | Donut | AI activity */}
      <section className="grid gap-4 xl:grid-cols-12">


        <Widget title="Haber Durum Dağılımı" className="xl:col-span-3">
          <StatusDonut
            published={stats.totalPublished ?? 0}
            draft={stats.draftCount}
            pending={stats.pendingReview ?? 0}
            scheduled={stats.scheduledCount}
            archive={stats.archiveCount}
          />
        </Widget>

        <Widget
          title="AI Ajan Aktivite Akışı"
          icon={Bot}
          href="/admin/ai-tasks"
          className="xl:col-span-4"
        >
          <div className="divide-y divide-[rgb(var(--color-border))]">
            {agentActivity.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-[rgb(var(--color-muted))]">
                Henüz ajan aktivitesi yok. Task bus bağlandıkça burada görünür.
              </p>
            ) : (
              agentActivity.slice(0, 7).map((a) => (
                <div key={a.id} className="flex items-start gap-3 px-5 py-3">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-700 dark:text-violet-300">
                    <Bot className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[rgb(var(--color-text))]">{a.actor}</p>
                    <p className="text-xs text-[rgb(var(--color-muted))]">{a.message}</p>
                  </div>
                  <span className="shrink-0 text-[10px] tabular-nums text-[rgb(var(--color-muted))]">
                    {a.at
                      ? formatDistanceToNow(new Date(a.at), { locale: tr, addSuffix: true })
                      : ''}
                  </span>
                </div>
              ))
            )}
          </div>
        </Widget>
      </section>

      {/* Row 3 — Map | Top cities */}
      <section className="grid gap-4 xl:grid-cols-12">
        <Widget
          title="81 İl Sosyal Medya Ağı"
          icon={Map}
          href="/admin/smm"
          hrefLabel="SMM paneli →"
          className="xl:col-span-8"
        >
          <div className="grid gap-4 p-4 lg:grid-cols-[1.65fr_1fr]">
            <TurkeySmmMap activeSlugs={smmActiveSlugs} className="min-h-[220px]" />
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {['Tümü', 'IG', 'FB', 'X', 'TT', 'YT'].map((p, i) => (
                  <span
                    key={p}
                    className={cn(
                      'rounded-md border px-2 py-1 text-[10px] font-bold tracking-wide',
                      i === 0
                        ? 'border-[rgb(var(--color-brand))]/40 bg-[rgb(var(--color-brand))]/10 text-[rgb(var(--color-brand))]'
                        : 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))]'
                    )}
                  >
                    {p}
                  </span>
                ))}
              </div>
              <div className="rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-3">
                <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">
                  Genel Durum
                </p>
                <div className="space-y-2 text-xs">
                  {[
                    { label: 'Toplam SMM', value: String(stats.smmTotal || 81) },
                    { label: 'Aktif SMM', value: String(stats.smmActive) },
                    { label: 'Aktif Hesap', value: '—' },
                    { label: 'Bugün Paylaşım', value: '—' },
                    { label: 'Kuyruk', value: String(stats.smmQueue) },
                    { label: 'Toplam Erişim', value: '—' },
                    { label: 'Başarısız Yayın', value: '—' },
                  ].map((row) => (
                    <div key={row.label} className="flex items-center justify-between gap-2">
                      <span className="text-[rgb(var(--color-muted))]">{row.label}</span>
                      <span className="font-bold tabular-nums text-[rgb(var(--color-text))]">{row.value}</span>
                    </div>
                  ))}
                </div>
              </div>
              <p className="text-[10px] leading-relaxed text-[rgb(var(--color-muted))]">
                Erişim / etkileşim platform API bağlanınca dolar. Sahte metrik üretilmez.
              </p>
            </div>
          </div>
        </Widget>

        <Widget title="En İyi Performans Gösteren İller" href="/admin/analytics" className="xl:col-span-4">
          <div className="px-5 py-8 text-center">
            <HelpCircle className="mx-auto mb-3 h-8 w-8 text-[rgb(var(--color-muted))]" />
            <p className="text-sm text-[rgb(var(--color-muted))]">
              İl bazlı erişim / etkileşim metrikleri hesap API’leri bağlanınca burada listelenir.
            </p>
            <Link
              href="/admin/smm"
              className="mt-4 inline-block text-xs font-semibold text-[rgb(var(--color-brand))] hover:underline"
            >
              81 İl SMM durumuna git →
            </Link>
          </div>
        </Widget>
      </section>

      {/* Row 4 — Süper Lig */}
      <section className="grid gap-4 xl:grid-cols-12">
        <div className="xl:col-span-6">
          <FootballWidget />
        </div>
      </section>

      {/* Row 5 — Org | Tasks | Health | Quick */}
      <section className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
        <Widget title="AI Organizasyon Şeması" href="/admin/ai-org" hrefLabel="Tam şema →">
          <div className="space-y-3 p-4">
            <div className="rounded-xl border border-violet-500/25 bg-violet-500/10 px-4 py-3 text-center">
              <p className="text-sm font-bold text-violet-700 dark:text-violet-200">{orgSummary.eic}</p>
              <p className="text-[10px] uppercase tracking-wide text-violet-400">Genel Yayın Yönetmeni AI</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {orgSummary.desks.map((d) => (
                <div
                  key={d.label}
                  className="rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 py-2.5 text-center"
                >
                  <p className="text-xs font-semibold text-[rgb(var(--color-text))]">{d.label}</p>
                  <p className="mt-0.5 text-[11px] tabular-nums text-[rgb(var(--color-muted))]">{d.count} ajan</p>
                </div>
              ))}
            </div>
          </div>
        </Widget>

        <Widget title="Görev & Onay Merkezi" icon={ListTodo} href="/admin/ai-tasks">
          <div className="divide-y divide-[rgb(var(--color-border))]">
            {[
              { label: 'Onay bekleyen haber', value: stats.pendingReview ?? '–', href: '/admin/approvals', tone: 'amber' },
              { label: 'AI görev kuyruğu', value: stats.aiTaskOpen, href: '/admin/ai-tasks', tone: 'violet' },
              { label: 'Fact check', value: stats.factCheckOpen, href: '/admin/ai-tasks', tone: 'sky' },
              { label: 'SEO', value: stats.seoOpen, href: '/admin/seo', tone: 'emerald' },
              { label: 'SMM paylaşım kuyruğu', value: stats.smmQueue, href: '/admin/smm/queue', tone: 'brand' },
            ].map((row) => (
              <Link
                key={row.label}
                href={row.href}
                className="flex items-center justify-between px-5 py-3 text-sm hover:bg-[rgb(var(--color-surface))]"
              >
                <span className="font-medium text-[rgb(var(--color-text))]">{row.label}</span>
                <span
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums',
                    row.tone === 'amber' && 'bg-amber-500/20 text-amber-700 dark:text-amber-300',
                    row.tone === 'violet' && 'bg-violet-500/20 text-violet-700 dark:text-violet-300',
                    row.tone === 'sky' && 'bg-sky-500/20 text-sky-700 dark:text-sky-300',
                    row.tone === 'emerald' && 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300',
                    row.tone === 'brand' && 'bg-[rgb(var(--color-brand))]/20 text-red-700 dark:text-red-300'
                  )}
                >
                  {row.value}
                </span>
              </Link>
            ))}
          </div>
        </Widget>

        <Widget title="Sistem Durumu" icon={Shield} href="/admin/system-health">
          <ul className="divide-y divide-[rgb(var(--color-border))]">
            {(healthChecks && healthChecks.length > 0
              ? healthChecks
              : [
                  {
                    id: 'news',
                    label: 'Haber Servisleri',
                    status: 'UNKNOWN',
                    detail: 'Probe bekleniyor',
                    href: '/admin/system-health',
                  },
                  {
                    id: 'ai',
                    label: 'AI Servisleri',
                    status: 'UNKNOWN',
                    detail: 'Probe bekleniyor',
                    href: '/admin/ai-models',
                  },
                  {
                    id: 'social',
                    label: 'Sosyal Medya',
                    status: 'UNKNOWN',
                    detail: 'Probe bekleniyor',
                    href: '/admin/social',
                  },
                  {
                    id: 'db',
                    label: 'Veritabanı',
                    status: 'UNKNOWN',
                    detail: 'Probe bekleniyor',
                    href: '/admin/system-health',
                  },
                  {
                    id: 'cron',
                    label: 'Cron İzleme',
                    status: 'UNKNOWN',
                    detail: 'Kuyruk ve zamanlanmış görevler',
                    href: '/admin/cron',
                  },
                ]
            ).map((row) => {
              const ok = row.status === 'HEALTHY'
              const body = (
                <div className="flex items-center gap-3 px-5 py-3">
                  <span
                    className={cn(
                      'h-2 w-2 rounded-full',
                      ok ? 'bg-emerald-500' : row.status === 'DOWN' ? 'bg-red-500' : 'bg-amber-500'
                    )}
                  />
                  <span className="flex-1 text-sm font-medium text-[rgb(var(--color-text))]">{row.label}</span>
                  <span
                    className={cn(
                      'text-xs font-semibold',
                      ok ? 'text-emerald-600 dark:text-emerald-400' : row.status === 'DOWN' ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'
                    )}
                  >
                    {ok ? 'Çalışıyor' : row.status}
                  </span>
                </div>
              )
              return row.href ? (
                <li key={row.id}>
                  <Link href={row.href} className="block hover:bg-[rgb(var(--color-surface))]">
                    {body}
                  </Link>
                </li>
              ) : (
                <li key={row.id}>{body}</li>
              )
            })}
          </ul>
        </Widget>

        <Widget title="Piyasalar" href="/admin/analytics">
          <MarketTicker />
        </Widget>

        <Widget title="Hava Durumu">
          <div className="min-h-[120px] p-3">
            <WeatherMini />
          </div>
        </Widget>


      </section>

        </div>
      </details>
    </div>
  )
}
