'use client'

import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { ExternalLink, Loader2, MessageSquare, MessagesSquare, AlertTriangle, RefreshCw, Instagram, Facebook, Webhook } from 'lucide-react'
import toast from 'react-hot-toast'
import { auth } from '@/lib/firebase/auth'
import { cn } from '@/lib/utils'
import type { SocialAccountStat } from '@/app/api/admin/social-platform-stats/route'

const API = '/api/admin/social-platform-stats'
const WEBHOOK_REGISTER_API = '/api/admin/meta-webhook-register'
const ASSIGN_CITY_API = '/api/admin/social-platform-assign-city'

async function fetchStats(): Promise<{ accounts: SocialAccountStat[]; webhookConfigured: boolean }> {
  const token = (await auth.currentUser?.getIdToken()) ?? ''
  const res = await fetch(API, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
  if (!res.ok) {
    const d = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(d.error ?? 'İstek başarısız')
  }
  return res.json() as Promise<{ accounts: SocialAccountStat[]; webhookConfigured: boolean }>
}

const PLATFORM_ICON: Record<string, ReactNode> = {
  instagram: <Instagram className="h-4 w-4 text-pink-600" aria-hidden />,
  facebook: <Facebook className="h-4 w-4 text-blue-600" aria-hidden />,
}
const PLATFORM_LABEL: Record<string, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  threads: 'Threads',
  youtube: 'YouTube',
  tiktok: 'TikTok',
}
const STATUS_TR: Record<string, string> = {
  active: 'Aktif',
  paused: 'Duraklatıldı',
  needs_reauth: 'Yeniden bağlan',
}

function PlatformIcon({ platform }: { platform: string }) {
  return PLATFORM_ICON[platform] ?? <span className="text-xs text-[rgb(var(--color-muted))]">{platform}</span>
}

function Badge({ count, variant }: { count: number; variant: 'red' | 'blue' | 'slate' }) {
  if (!count) return null
  const cls = variant === 'red' ? 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300' : variant === 'blue' ? 'bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300' : 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text))]'
  return <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold', cls)}>{count}</span>
}

async function registerWebhook(): Promise<void> {
  const token = (await auth.currentUser?.getIdToken()) ?? ''
  const res = await fetch(WEBHOOK_REGISTER_API, { method: 'POST', headers: { Authorization: `Bearer ${token}` } })
  const data = await res.json() as { ok?: boolean; results?: Array<{ object: string; ok: boolean; error?: string }>; error?: string }
  if (data.error) throw new Error(data.error)
  const results = data.results ?? []
  const failed = results.filter((r) => !r.ok)
  if (failed.length === 0) return
  throw new Error(failed.map((r) => `${r.object}: ${r.error}`).join(' | '))
}

type AssignRow = { id: string; username: string; platform: string; citySlug: string }
type AssignPreview = { dryRun: boolean; matched: AssignRow[]; unmatched: { id: string; username: string | null; platform: string }[] }

async function runAssignCity(dryRun: boolean): Promise<AssignPreview> {
  const token = (await auth.currentUser?.getIdToken()) ?? ''
  const res = await fetch(ASSIGN_CITY_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ dryRun }),
  })
  const d = (await res.json().catch(() => ({}))) as Partial<AssignPreview> & { error?: string }
  if (!res.ok || !d.matched) throw new Error(d.error ?? 'İl eşleme başarısız')
  return d as AssignPreview
}

export function SocialPlatformPanel() {
  const [data, setData] = useState<{ accounts: SocialAccountStat[]; webhookConfigured: boolean } | null>(null)
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<'all' | 'pending'>('all')
  const [query, setQuery] = useState('')
  const [registering, setRegistering] = useState(false)
  const [assignPreview, setAssignPreview] = useState<AssignPreview | null>(null)
  const [assigning, setAssigning] = useState(false)
  const [subscribing, setSubscribing] = useState(false)

  const load = () => {
    setLoading(true)
    fetchStats()
      .then(setData)
      .catch((e: Error) => toast.error(e.message))
      .finally(() => setLoading(false))
  }

  const previewAssign = () => {
    setAssigning(true)
    runAssignCity(true)
      .then(setAssignPreview)
      .catch((e: Error) => toast.error(e.message))
      .finally(() => setAssigning(false))
  }

  const applyAssign = () => {
    setAssigning(true)
    runAssignCity(false)
      .then((r) => {
        toast.success(`${r.matched.length} hesaba il atandı`)
        setAssignPreview(null)
        load()
      })
      .catch((e: Error) => toast.error(e.message))
      .finally(() => setAssigning(false))
  }

  const subscribeAllDMs = async () => {
    const targets = (data?.accounts ?? []).filter((a) => !a.messagesSubscribed && (a.platform === 'instagram' || a.platform === 'facebook'))
    if (!targets.length) return toast.success('DM aboneliği bekleyen hesap yok')
    setSubscribing(true)
    const token = (await auth.currentUser?.getIdToken()) ?? ''
    let ok = 0
    const failed: string[] = []
    for (const a of targets) {
      const res = await fetch('/api/admin/social/inbox/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'subscribe', accountId: a.id }),
      }).catch(() => null)
      if (res?.ok) ok++
      else failed.push(`${a.username ?? a.displayName}: ${res ? ((await res.json().catch(() => ({}))) as { code?: string }).code ?? res.status : 'ağ hatası'}`)
      await new Promise((r) => setTimeout(r, 300))
    }
    setSubscribing(false)
    if (failed.length) toast.error(`${ok} hesap açıldı, ${failed.length} hesap açılamadı (${failed.slice(0, 3).join(' · ')})`)
    else toast.success(`${ok} hesapta DM aboneliği açıldı`)
    load()
  }

  const handleRegisterWebhook = () => {
    setRegistering(true)
    registerWebhook()
      .then(() => toast.success('Meta webhook başarıyla kaydedildi (page + instagram)'))
      .catch((e: Error) => toast.error(`Webhook kaydı başarısız: ${e.message}`))
      .finally(() => setRegistering(false))
  }

  useEffect(load, [])

  const accounts = data?.accounts ?? []
  const totalPending = accounts.reduce((s, a) => s + a.pendingComments, 0)
  const totalDMs = accounts.reduce((s, a) => s + a.openDMs, 0)

  const visible = accounts.filter((a) => {
    if (filter === 'pending' && a.pendingComments === 0 && a.openDMs === 0) return false
    if (query) {
      const q = query.toLocaleLowerCase('tr-TR')
      return (a.username ?? '').toLocaleLowerCase('tr-TR').includes(q) || a.displayName.toLocaleLowerCase('tr-TR').includes(q) || (a.citySlug ?? '').includes(q)
    }
    return true
  })

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[rgb(var(--color-surface))] p-4 sm:p-6">

      {/* Webhook uyarısı */}
      {data && !data.webhookConfigured && (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm dark:border-amber-500/40 dark:bg-amber-500/10">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
          <div>
            <p className="font-semibold text-amber-800 dark:text-amber-200">Meta webhook yapılandırılmamış</p>
            <p className="mt-0.5 text-amber-700 dark:text-amber-300">
              <code className="rounded bg-amber-100 px-1 text-xs dark:bg-amber-500/20">SOCIAL_META_WEBHOOK_VERIFY_TOKEN</code> ortam değişkeni eksik veya kısa. Instagram ve Facebook özel mesajları (DM) gelmez.
            </p>
          </div>
        </div>
      )}

      {/* İstatistik çubuğu */}
      {data && (
        <div className="mb-4 flex flex-wrap gap-2 text-xs font-semibold">
          <span className="rounded-full bg-[rgb(var(--color-card))] px-3 py-1.5 text-[rgb(var(--color-text))] shadow-sm ring-1 ring-[rgb(var(--color-border))]">{accounts.length} hesap</span>
          {totalPending > 0 && <span className="rounded-full bg-red-100 px-3 py-1.5 text-red-800 dark:bg-red-500/15 dark:text-red-300">{totalPending} bekleyen yorum</span>}
          {totalDMs > 0 && <span className="rounded-full bg-blue-100 px-3 py-1.5 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300">{totalDMs} açık DM</span>}
          {totalPending === 0 && totalDMs === 0 && <span className="rounded-full bg-green-100 px-3 py-1.5 text-green-800 dark:bg-green-500/15 dark:text-green-300">Bekleyen yok</span>}
        </div>
      )}

      {/* Araçlar */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Hesap ara…"
          className="min-w-0 flex-1 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={() => setFilter(filter === 'pending' ? 'all' : 'pending')}
          className={cn('min-h-[40px] rounded-lg border px-3 text-sm font-semibold', filter === 'pending' ? 'border-red-300 bg-red-50 text-red-800 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/40' : 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]')}
        >
          {filter === 'pending' ? 'Tümünü göster' : 'Yalnız bekleyenler'}
        </button>
        <button type="button" onClick={load} disabled={loading} className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 text-sm text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))] disabled:opacity-50" aria-label="Yenile">
          <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} aria-hidden />
        </button>
        <button
          type="button"
          onClick={handleRegisterWebhook}
          disabled={registering}
          title="Meta Graph API üzerinden callback URL kaydeder (page + instagram)"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 text-sm font-semibold text-violet-800 hover:bg-violet-100 disabled:opacity-50 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/40 dark:hover:bg-violet-500/25"
        >
          {registering ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Webhook className="h-4 w-4" aria-hidden />}
          Webhook Kayıt
        </button>
        <button
          type="button"
          onClick={subscribeAllDMs}
          disabled={subscribing || !data}
          title="Mesaj aboneliği kapalı olan Instagram/Facebook hesaplarında DM aboneliğini açar"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-sm font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/40 dark:hover:bg-blue-500/25"
        >
          {subscribing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <MessagesSquare className="h-4 w-4" aria-hidden />}
          DM aboneliği aç ({(data?.accounts ?? []).filter((a) => !a.messagesSubscribed && (a.platform === 'instagram' || a.platform === 'facebook')).length})
        </button>
        <button
          type="button"
          onClick={previewAssign}
          disabled={assigning}
          title="Merkez hesaplara kullanıcı adından il ata (önce önizleme)"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/40 dark:hover:bg-emerald-500/25"
        >
          {assigning && !assignPreview ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
          İlleri eşle
        </button>
      </div>

      {assignPreview && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-[rgb(var(--color-card))] p-4 text-sm shadow-sm">
          <p className="font-semibold text-[rgb(var(--color-text))]">
            {assignPreview.matched.length} hesap ile eşleşti · {assignPreview.unmatched.length} hesap Merkez olarak kalacak
          </p>
          <p className="mt-1 text-xs text-[rgb(var(--color-muted))]">Yalnız önizleme — henüz hiçbir kayıt değişmedi.</p>
          <ul className="mt-3 max-h-64 space-y-1 overflow-y-auto text-xs text-[rgb(var(--color-text))]">
            {assignPreview.matched.map((r) => (
              <li key={r.id} className="flex justify-between gap-2 border-b border-[rgb(var(--color-border))] py-1">
                <span className="truncate">@{r.username}</span>
                <span className="shrink-0 font-semibold text-emerald-800">{r.citySlug}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={applyAssign}
              disabled={assigning || assignPreview.matched.length === 0}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {assigning ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
              {assignPreview.matched.length} hesaba uygula
            </button>
            <button
              type="button"
              onClick={() => setAssignPreview(null)}
              className="min-h-[40px] rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-4 text-sm text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]"
            >
              Vazgeç
            </button>
          </div>
        </div>
      )}

      {/* Yükleniyor */}
      {loading && !data && (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-[rgb(var(--color-muted))]" />
        </div>
      )}

      {/* Hesap kartları */}
      {!loading && visible.length === 0 && data && (
        <p className="py-10 text-center text-sm text-[rgb(var(--color-muted))]">
          {filter === 'pending' ? 'Bekleyen yorum veya DM yok.' : 'Hesap bulunamadı.'}
        </p>
      )}

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((a) => (
          <div
            key={a.id}
            className={cn(
              'flex flex-col rounded-xl border bg-[rgb(var(--color-card))] p-4 shadow-sm',
              a.pendingComments > 0 || a.openDMs > 0 ? 'border-[rgb(var(--color-border))]' : 'border-[rgb(var(--color-border))]',
            )}
          >
            {/* Başlık satırı */}
            <div className="flex items-start gap-2">
              <div className="mt-0.5 shrink-0">
                <PlatformIcon platform={a.platform} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[rgb(var(--color-text))]">
                  {a.username ? `@${a.username}` : a.displayName}
                </p>
                <p className="truncate text-xs text-[rgb(var(--color-muted))]">
                  {PLATFORM_LABEL[a.platform] ?? a.platform}
                  {a.citySlug ? ` · ${a.citySlug}` : a.central ? ' · Merkez' : ''}
                </p>
              </div>
              {a.status === 'needs_reauth' && (
                <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800 dark:bg-red-500/15 dark:text-red-300">
                  {STATUS_TR.needs_reauth}
                </span>
              )}
            </div>

            {/* Sayaçlar */}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className={cn('flex items-center gap-1 text-xs', a.pendingComments > 0 ? 'text-red-700' : 'text-[rgb(var(--color-muted))]')}>
                <MessageSquare className="h-3.5 w-3.5" aria-hidden />
                <Badge count={a.pendingComments} variant="red" />
                {a.pendingComments === 0 && <span>yorum yok</span>}
              </span>
              <span className={cn('flex items-center gap-1 text-xs', a.openDMs > 0 ? 'text-blue-700' : 'text-[rgb(var(--color-muted))]')}>
                <MessagesSquare className="h-3.5 w-3.5" aria-hidden />
                <Badge count={a.openDMs} variant="blue" />
                {a.unreadDMs > 0 && <Badge count={a.unreadDMs} variant="blue" />}
                {a.openDMs === 0 && <span>DM yok</span>}
              </span>
            </div>

            {/* Neden boş: izin / abonelik durumu */}
            {(a.engagementMissing > 0 || a.inboxMissing > 0 || !a.messagesSubscribed) && (
              <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                {a.engagementMissing > 0 && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">Yorum/beğeni izni eksik</span>
                )}
                {a.inboxMissing > 0 && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">Mesaj izni eksik</span>
                )}
                {!a.messagesSubscribed && (a.platform === 'instagram' || a.platform === 'facebook') && (
                  <span className="rounded-full bg-[rgb(var(--color-surface))] px-2 py-0.5 font-semibold text-[rgb(var(--color-text))]">DM aboneliği kapalı</span>
                )}
              </div>
            )}

            {/* Linkler — her zaman görünür */}
            <div className="mt-3 flex flex-wrap gap-2 border-t border-[rgb(var(--color-border))] pt-3">
              <a
                href={`/admin/social/comments?accountId=${encodeURIComponent(a.id)}`}
                target="_blank"
                rel="noreferrer"
                className={cn(
                  'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold',
                  a.pendingComments > 0
                    ? 'border-red-200 bg-red-50 text-red-800 hover:bg-red-100 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/40 dark:hover:bg-red-500/25'
                    : 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))]',
                )}
              >
                <MessageSquare className="h-3 w-3" aria-hidden />
                Yorumlar{a.pendingComments > 0 ? ` (${a.pendingComments})` : ''}
              </a>
              <a
                href="/admin/social/inbox"
                target="_blank"
                rel="noreferrer"
                className={cn(
                  'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold',
                  a.openDMs > 0
                    ? 'border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/40 dark:hover:bg-blue-500/25'
                    : 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))]',
                )}
              >
                <MessagesSquare className="h-3 w-3" aria-hidden />
                DM{a.openDMs > 0 ? ` (${a.openDMs})` : ''}
              </a>
              <a
                href={`/admin/social/accounts`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-2.5 py-1 text-xs font-semibold text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))]"
              >
                <ExternalLink className="h-3 w-3" aria-hidden />
                Hesap
              </a>
            </div>
          </div>
        ))}
      </div>

      {/* Veri kaynağı notu */}
      {data && (
        <p className="mt-6 text-center text-xs text-[rgb(var(--color-muted))]">
          Yorumlar: NaHaber üzerinden paylaşılan gönderilerin yorumları · Mesajlar: webhook ile gelen DM'ler
        </p>
      )}
    </div>
  )
}
